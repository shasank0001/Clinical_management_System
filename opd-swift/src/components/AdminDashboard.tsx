import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { BadgeProps } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { Download, RefreshCcw, UserCheck, Users, Settings } from "lucide-react";

const REPORT_RANGE_OPTIONS = [
  { label: "Daily", value: "daily" },
  { label: "Weekly", value: "weekly" },
  { label: "Monthly", value: "monthly" },
] as const;

type ReportRange = (typeof REPORT_RANGE_OPTIONS)[number]["value"];

type ApprovalUser = {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "room_staff" | "reception";
  is_approved: boolean;
  is_active: boolean;
};

type Patient = {
  id: number;
  name: string;
  phone: string;
  age: number | null;
  address: string | null;
};

type VisitRead = {
  id: number;
  room_id: number;
  patient: Patient;
  status: "waiting" | "current" | "done" | "no_show";
  token_number: number;
  token_date: string;
  registered_at: string;
  updated_at: string;
};

type RoomReportSummary = {
  room_id: number;
  room_number: number;
  period_start: string;
  period_end: string;
  total_visits: number;
  patients_seen: number;
  no_shows: number;
  waiting: number;
  current: number;
};

type RoomReportDetail = {
  room_id: number;
  room_number: number;
  period_start: string;
  period_end: string;
  visits: VisitRead[];
  summary: RoomReportSummary;
};

export const AdminDashboard = () => {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [reportRange, setReportRange] = useState<ReportRange>("daily");
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"approvals" | "reports" | "users">("approvals");

  const pendingUsersQuery = useQuery<ApprovalUser[]>({
    queryKey: ["admin", "pending-users", token],
    queryFn: () => apiRequest<ApprovalUser[]>("/admin/users/pending", { token }),
    enabled: Boolean(token),
  });

  const summariesQuery = useQuery<RoomReportSummary[]>({
    queryKey: ["admin", "report-summary", reportRange, token],
    queryFn: () => apiRequest<RoomReportSummary[]>(`/admin/reports/summary?range=${reportRange}`, { token }),
    enabled: Boolean(token),
  });

  useEffect(() => {
    const summaries = summariesQuery.data ?? [];
    if (summaries.length === 0) {
      setSelectedRoomId(null);
      return;
    }
    if (!selectedRoomId || !summaries.some((summary) => summary.room_id === selectedRoomId)) {
      setSelectedRoomId(summaries[0].room_id);
    }
  }, [summariesQuery.data, selectedRoomId]);

  const roomDetailQuery = useQuery<RoomReportDetail>({
    queryKey: ["admin", "report-detail", selectedRoomId, reportRange, token],
    queryFn: () =>
      apiRequest<RoomReportDetail>(`/admin/reports/rooms/${selectedRoomId}?range=${reportRange}`, { token }),
    enabled: Boolean(token && selectedRoomId),
  });

  useEffect(() => {
    if (pendingUsersQuery.isError && pendingUsersQuery.error instanceof Error) {
      toast({
        title: "Unable to fetch pending approvals",
        description: pendingUsersQuery.error.message,
        variant: "destructive",
      });
    }
  }, [pendingUsersQuery.isError, pendingUsersQuery.error]);

  useEffect(() => {
    if (summariesQuery.isError && summariesQuery.error instanceof Error) {
      toast({
        title: "Failed to load doctor summary",
        description: summariesQuery.error.message,
        variant: "destructive",
      });
    }
  }, [summariesQuery.isError, summariesQuery.error]);

  useEffect(() => {
    if (roomDetailQuery.isError && roomDetailQuery.error instanceof Error) {
      toast({
        title: "Failed to load room details",
        description: roomDetailQuery.error.message,
        variant: "destructive",
      });
    }
  }, [roomDetailQuery.isError, roomDetailQuery.error]);

  const approveMutation = useMutation({
    mutationFn: (userId: number) =>
      apiRequest<ApprovalUser>(`/admin/users/${userId}/approve`, { method: "POST", token }),
    onSuccess: () => {
      toast({ title: "User approved", description: "Account is now active." });
      queryClient.invalidateQueries({ queryKey: ["admin", "pending-users", token] });
      queryClient.invalidateQueries({ queryKey: ["admin", "report-summary"] });
    },
    onError: (error: Error) => {
      toast({ title: "Approval failed", description: error.message, variant: "destructive" });
    },
  });

  const exportMutation = useMutation({
    mutationFn: ({ format, roomId }: { format: "csv" | "excel"; roomId?: number }) => {
      const params = new URLSearchParams({
        range: reportRange,
        format,
        ...(roomId && { room_id: roomId.toString() }),
      });
      return fetch(`${import.meta.env.VITE_API_URL || "http://localhost:8000"}/admin/reports/export?${params}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).then(async (response) => {
        if (!response.ok) throw new Error("Export failed");
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = response.headers.get("Content-Disposition")?.split("filename=")[1] || `report.${format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      });
    },
    onSuccess: () => {
      toast({ title: "Export successful", description: "Report downloaded successfully." });
    },
    onError: (error: Error) => {
      toast({ title: "Export failed", description: error.message, variant: "destructive" });
    },
  });

  const selectedSummary = useMemo(() => {
    return summariesQuery.data?.find((summary) => summary.room_id === selectedRoomId) ?? null;
  }, [summariesQuery.data, selectedRoomId]);

  const rangeLabel = REPORT_RANGE_OPTIONS.find((option) => option.value === reportRange)?.label ?? "";

  if (!token) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Authentication required</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Please sign in again to view admin reports.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex space-x-4">
            <Button
              variant={activeTab === "approvals" ? "default" : "outline"}
              onClick={() => setActiveTab("approvals")}
              className="flex items-center gap-2"
            >
              <UserCheck className="h-4 w-4" />
              Approvals
              {pendingUsersQuery.data && pendingUsersQuery.data.length > 0 && (
                <Badge variant="destructive" className="ml-1">
                  {pendingUsersQuery.data.length}
                </Badge>
              )}
            </Button>
            <Button
              variant={activeTab === "reports" ? "default" : "outline"}
              onClick={() => setActiveTab("reports")}
              className="flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Reports & Analytics
            </Button>
            <Button
              variant={activeTab === "users" ? "default" : "outline"}
              onClick={() => setActiveTab("users")}
              className="flex items-center gap-2"
            >
              <Users className="h-4 w-4" />
              User Management
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tab Content */}
      {activeTab === "approvals" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-primary" /> Pending Approvals
              {pendingUsersQuery.data && pendingUsersQuery.data.length > 0 ? (
                <Badge variant="pending" className="text-xs font-medium">
                  {pendingUsersQuery.data.length} waiting
                </Badge>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {pendingUsersQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : pendingUsersQuery.data && pendingUsersQuery.data.length > 0 ? (
              pendingUsersQuery.data.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center justify-between border rounded-lg px-4 py-3 bg-muted/50"
                >
                  <div>
                    <div className="font-semibold">{user.full_name}</div>
                    <div className="text-sm text-muted-foreground">{user.email}</div>
                    <Badge variant="secondary" className="mt-1 capitalize">
                      {user.role === "room_staff" ? "Room Staff" : user.role}
                    </Badge>
                    <Badge variant="pending" className="mt-1">Pending Approval</Badge>
                  </div>
                  <Button
                    onClick={() => approveMutation.mutate(user.id)}
                    disabled={approveMutation.isPending}
                  >
                    Approve
                  </Button>
                </div>
              ))
            ) : (
              <div className="text-sm text-muted-foreground">No users awaiting approval.</div>
            )}

            <Button
              variant="outline"
              className="w-full"
              onClick={() => queryClient.invalidateQueries({ queryKey: ["admin", "pending-users", token] })}
            >
              <RefreshCcw className="h-4 w-4 mr-2" /> Refresh
            </Button>
          </CardContent>
        </Card>
      )}

      {activeTab === "reports" && (
        <Card>
          <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle>Room Performance ({rangeLabel})</CardTitle>
              <p className="text-sm text-muted-foreground">
                Review patient flow and visit outcomes for the selected period.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Select value={reportRange} onValueChange={(value: ReportRange) => setReportRange(value)}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Select range" />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_RANGE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                onClick={() => queryClient.invalidateQueries({ queryKey: ["admin", "report-summary", reportRange, token] })}
              >
                <RefreshCcw className="h-4 w-4 mr-2" /> Refresh
              </Button>
              <Button
                variant="outline"
                onClick={() => exportMutation.mutate({ format: "csv", roomId: selectedRoomId || undefined })}
                disabled={exportMutation.isPending}
              >
                <Download className="h-4 w-4 mr-2" /> Export CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => exportMutation.mutate({ format: "excel", roomId: selectedRoomId || undefined })}
                disabled={exportMutation.isPending}
              >
                <Download className="h-4 w-4 mr-2" /> Export Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Room</TableHead>
                    <TableHead className="text-right">Seen</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Waiting</TableHead>
                    <TableHead className="text-right">Current</TableHead>
                    <TableHead className="text-right">No Show</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summariesQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={6}>
                        <Skeleton className="h-8 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : summariesQuery.data && summariesQuery.data.length > 0 ? (
                    summariesQuery.data.map((summary) => (
                      <TableRow
                        key={summary.room_id}
                        onClick={() => setSelectedRoomId(summary.room_id)}
                        className={`cursor-pointer transition-colors ${
                          selectedRoomId === summary.room_id ? "bg-muted" : "hover:bg-muted/60"
                        }`}
                      >
                        <TableCell className="font-medium">Room {summary.room_number}</TableCell>
                        <TableCell className="text-right font-semibold text-primary">
                          {summary.patients_seen}
                        </TableCell>
                        <TableCell className="text-right">{summary.total_visits}</TableCell>
                        <TableCell className="text-right">{summary.waiting}</TableCell>
                        <TableCell className="text-right">{summary.current}</TableCell>
                        <TableCell className="text-right text-destructive">{summary.no_shows}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">
                        No report data available for the selected period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <Separator />

            {roomDetailQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : roomDetailQuery.data ? (
              <RoomDetailCard detail={roomDetailQuery.data} summary={selectedSummary} />
            ) : (
              <div className="text-sm text-muted-foreground">
                Select a room to view patient details for the chosen period.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "users" && (
        <UserManagementTab token={token} />
      )}
    </div>
  );
};

interface RoomDetailCardProps {
  detail: RoomReportDetail;
  summary: RoomReportSummary | null;
}

const RoomDetailCard = ({ detail, summary }: RoomDetailCardProps) => {
  const periodText = `${formatDate(detail.period_start)} → ${formatDate(detail.period_end)}`;
  const totals = summary ?? detail.summary;
  const visits = useMemo(
    () => [...detail.visits].sort((a, b) => a.token_number - b.token_number),
    [detail.visits],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold">Room {detail.room_number}</h3>
          <p className="text-sm text-muted-foreground">Reporting window: {periodText}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="approved">Seen: {totals.patients_seen}</Badge>
            <Badge variant="outline">Total: {totals.total_visits}</Badge>
            <Badge variant="waiting">Waiting: {totals.waiting}</Badge>
            <Badge variant="no-show">No Show: {totals.no_shows}</Badge>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Token</TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Registered</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visits.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-sm text-muted-foreground">
                  No visits recorded during this period.
                </TableCell>
              </TableRow>
            ) : (
              visits.map((visit) => (
                <TableRow key={visit.id}>
                  <TableCell className="font-medium">#{visit.token_number.toString().padStart(3, "0")}</TableCell>
                  <TableCell>
                    <div className="font-semibold">{visit.patient.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {visit.patient.address ?? "No address provided"}
                    </div>
                  </TableCell>
                  <TableCell>{visit.patient.phone}</TableCell>
                  <TableCell>
                    <StatusBadge status={visit.status} />
                  </TableCell>
                  <TableCell>
                    {new Date(visit.registered_at).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

const StatusBadge = ({ status }: { status: VisitRead["status"] }) => {
  const labels: Record<VisitRead["status"], string> = {
    waiting: "Waiting",
    current: "Current",
    done: "Done",
    no_show: "No Show",
  };

  const variants: Record<VisitRead["status"], BadgeProps["variant"]> = {
    waiting: "waiting",
    current: "current",
    done: "done",
    no_show: "no-show",
  };

  return <Badge variant={variants[status]}>{labels[status]}</Badge>;
};

const formatDate = (input: string) => {
  const date = new Date(`${input}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return input;
  }
  return date.toLocaleDateString();
};

interface UserManagementTabProps {
  token: string;
}

const UserManagementTab = ({ token }: UserManagementTabProps) => {
  const queryClient = useQueryClient();
  const [userFilter, setUserFilter] = useState<{ role?: string; isActive?: boolean; isApproved?: boolean }>({});
  
  const usersQuery = useQuery<ApprovalUser[]>({
    queryKey: ["admin", "all-users", userFilter, token],
    queryFn: () => {
      const params = new URLSearchParams();
      if (userFilter.role) params.append("role", userFilter.role);
      if (userFilter.isActive !== undefined) params.append("is_active", userFilter.isActive.toString());
      if (userFilter.isApproved !== undefined) params.append("is_approved", userFilter.isApproved.toString());
      
      return apiRequest<ApprovalUser[]>(`/admin/users?${params}`, { token });
    },
    enabled: Boolean(token),
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ userId, updates }: { userId: number; updates: any }) =>
      apiRequest<ApprovalUser>(`/admin/users/${userId}`, { method: "PUT", token, body: updates }),
    onSuccess: () => {
      toast({ title: "User updated", description: "User details have been updated successfully." });
      queryClient.invalidateQueries({ queryKey: ["admin", "all-users"] });
    },
    onError: (error: Error) => {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
    },
  });

  const deactivateUserMutation = useMutation({
    mutationFn: (userId: number) =>
      apiRequest(`/admin/users/${userId}`, { method: "DELETE", token }),
    onSuccess: () => {
      toast({ title: "User deactivated", description: "User has been deactivated." });
      queryClient.invalidateQueries({ queryKey: ["admin", "all-users"] });
    },
    onError: (error: Error) => {
      toast({ title: "Deactivation failed", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          User Management
        </CardTitle>
        <div className="flex gap-2 mt-4">
          <Select
            value={userFilter.role || "all"}
            onValueChange={(value) => setUserFilter({ ...userFilter, role: value === "all" ? undefined : value })}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All Roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="room_staff">Room Staff</SelectItem>
              <SelectItem value="reception">Reception</SelectItem>
            </SelectContent>
          </Select>
          
          <Select
            value={userFilter.isActive === undefined ? "all" : userFilter.isActive ? "active" : "inactive"}
            onValueChange={(value) => setUserFilter({ 
              ...userFilter, 
              isActive: value === "all" ? undefined : value === "active" 
            })}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Approved</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-8 w-full" />
                  </TableCell>
                </TableRow>
              ) : usersQuery.data && usersQuery.data.length > 0 ? (
                usersQuery.data.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.full_name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {user.role === "room_staff" ? "Room Staff" : user.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.is_active ? "default" : "destructive"}>
                        {user.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.is_approved ? "approved" : "pending"}>
                        {user.is_approved ? "Approved" : "Pending"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {!user.is_approved && (
                          <Button
                            size="sm"
                            onClick={() => updateUserMutation.mutate({
                              userId: user.id,
                              updates: { is_approved: true }
                            })}
                            disabled={updateUserMutation.isPending}
                          >
                            Approve
                          </Button>
                        )}
                        {user.role !== "admin" && user.is_active && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => deactivateUserMutation.mutate(user.id)}
                            disabled={deactivateUserMutation.isPending}
                          >
                            Deactivate
                          </Button>
                        )}
                        {user.role !== "admin" && !user.is_active && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateUserMutation.mutate({
                              userId: user.id,
                              updates: { is_active: true }
                            })}
                            disabled={updateUserMutation.isPending}
                          >
                            Reactivate
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">
                    No users found with the selected filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        
        <Button
          variant="outline"
          className="w-full mt-4"
          onClick={() => queryClient.invalidateQueries({ queryKey: ["admin", "all-users"] })}
        >
          <RefreshCcw className="h-4 w-4 mr-2" /> Refresh
        </Button>
      </CardContent>
    </Card>
  );
};
