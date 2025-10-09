import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Clock, User, Phone, MapPin, Calendar, CheckCircle, XCircle, DoorOpen } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { API_BASE_URL, apiRequest } from "@/lib/api";
import type { RoomQueueSummary, VisitRead, VisitStatus } from "@/types";

const statusLabels: Record<VisitStatus, string> = {
  waiting: "Waiting",
  current: "Current",
  done: "Done",
  no_show: "No Show",
};

const badgeVariant: Record<VisitStatus, "waiting" | "current" | "done" | "no-show" | "secondary"> = {
  waiting: "waiting",
  current: "current",
  done: "done",
  no_show: "no-show",
};

const formatTime = (isoString: string) =>
  new Date(isoString).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const RoomDashboard = () => {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [socketState, setSocketState] = useState<"connecting" | "open" | "closed">("connecting");

  // Fetch list of all rooms
  const roomsListQuery = useQuery<RoomQueueSummary[]>({
    queryKey: ["room", "list", token],
    queryFn: () => apiRequest<RoomQueueSummary[]>("/room/list", { token }),
    enabled: Boolean(token),
  });

  // Set default room when rooms are loaded
  useEffect(() => {
    if (roomsListQuery.data && roomsListQuery.data.length > 0 && !selectedRoomId) {
      setSelectedRoomId(roomsListQuery.data[0].room_id);
    }
  }, [roomsListQuery.data, selectedRoomId]);

  // Fetch queue for selected room
  const queueQuery = useQuery<RoomQueueSummary>({
    queryKey: ["room", "queue", selectedRoomId, token],
    queryFn: () => apiRequest<RoomQueueSummary>(`/room/${selectedRoomId}/queue`, { token }),
    enabled: Boolean(token && selectedRoomId),
    refetchOnWindowFocus: false,
    refetchInterval: false,
    staleTime: Infinity,
  });

  // WebSocket connection for real-time updates
  useEffect(() => {
    if (!token || !selectedRoomId) {
      setSocketState("closed");
      return;
    }

    let websocket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const base = API_BASE_URL.endsWith("/") ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    const wsUrl = `${base.replace(/^http/, "ws")}/room/ws?token=${encodeURIComponent(token)}&room_id=${selectedRoomId}`;

    const connect = () => {
      if (!active) return;
      setSocketState("connecting");
      websocket = new WebSocket(wsUrl);

      websocket.onopen = () => {
        if (!active) return;
        setSocketState("open");
      };

      websocket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { type?: string; summary?: RoomQueueSummary };
          if (message?.type === "room.queue" && message.summary) {
            queryClient.setQueryData(["room", "queue", selectedRoomId, token], message.summary);
          }
        } catch (error) {
          console.error("Invalid room queue message", error);
        }
      };

      const scheduleReconnect = () => {
        if (!active) return;
        if (reconnectTimer) return;
        setSocketState("closed");
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connect();
        }, 4000);
      };

      websocket.onerror = scheduleReconnect;
      websocket.onclose = scheduleReconnect;
    };

    connect();

    return () => {
      active = false;
      setSocketState("closed");
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (websocket && (websocket.readyState === WebSocket.OPEN || websocket.readyState === WebSocket.CONNECTING)) {
        websocket.close();
      }
    };
  }, [token, selectedRoomId, queryClient]);

  const availabilityMutation = useMutation<RoomQueueSummary, Error, boolean>({
    mutationFn: (isAvailable) =>
      apiRequest<RoomQueueSummary>(`/room/${selectedRoomId}/status`, {
        method: "PATCH",
        token,
        body: JSON.stringify({ is_available: isAvailable }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["room", "queue", selectedRoomId, token], data);
      toast({
        title: data.is_available ? "Status: Available" : "Status: Unavailable",
        description: data.is_available
          ? "Room is now active and accepting patients."
          : "Room intake paused until marked available again.",
      });
    },
    onError: (error) => {
      toast({ title: "Unable to update availability", description: error.message, variant: "destructive" });
    },
  });

  const visitMutation = useMutation<RoomQueueSummary, Error, { visitId: number; status: VisitStatus }>({
    mutationFn: ({ visitId, status }) =>
      apiRequest<RoomQueueSummary>(`/room/${selectedRoomId}/queue/${visitId}`, {
        method: "PATCH",
        token,
        body: JSON.stringify({ status }),
      }),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(["room", "queue", selectedRoomId, token], data);
      const label = statusLabels[variables.status];
      toast({ title: `Patient ${label}`, description: `Visit status updated successfully.` });
    },
    onError: (error) => {
      toast({ title: "Unable to update patient", description: error.message, variant: "destructive" });
    },
  });

  const data = queueQuery.data;
  const isLoading = queueQuery.isLoading && !data;
  const isUnavailable = !token || (queueQuery.isError && !data);

  const waitingPatients = data?.waiting_patients ?? [];
  const currentPatient = data?.current_patient ?? null;
  const completedToday = data?.completed_today ?? 0;

  const handleStatusChange = (visit: VisitRead, status: VisitStatus) => {
    if (!token) {
      toast({ title: "Session expired", description: "Please sign in again.", variant: "destructive" });
      return;
    }
    visitMutation.mutate({ visitId: visit.id, status });
  };

  const renderStatusBadge = (status: VisitStatus) => (
    <Badge variant={badgeVariant[status]}>{statusLabels[status]}</Badge>
  );

  const selectedRoom = roomsListQuery.data?.find((r) => r.room_id === selectedRoomId);

  if (isUnavailable) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Room dashboard unavailable</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            {token ? "We couldn't fetch the room queue. Please refresh or try again later." : "Sign in as room staff to view room queues."}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (isLoading || !data || roomsListQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Room Selection and Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-3">
              <DoorOpen className="h-6 w-6 text-primary" />
              <div>
                <div className="text-xl font-bold">Room Management</div>
                <div className="text-sm text-muted-foreground font-normal">Select and manage your room</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Select
                value={selectedRoomId?.toString() || ""}
                onValueChange={(value) => setSelectedRoomId(Number(value))}
              >
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Select Room" />
                </SelectTrigger>
                <SelectContent>
                  {roomsListQuery.data?.map((room) => (
                    <SelectItem key={room.room_id} value={room.room_id.toString()}>
                      Room {room.room_number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">
                {data.is_available ? "Available" : "Unavailable"}
              </span>
              <Switch
                checked={data.is_available}
                onCheckedChange={(checked) => availabilityMutation.mutate(checked)}
                disabled={availabilityMutation.isPending}
              />
              <div className={`w-3 h-3 rounded-full ${data.is_available ? "bg-available" : "bg-unavailable"}`} />
            </div>
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-2">
            Queue feed: {socketState === "open" ? "Live" : socketState === "connecting" ? "Connecting…" : "Reconnecting"}
          </p>
        </CardHeader>
      </Card>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-primary">{waitingPatients.length}</div>
            <div className="text-sm text-muted-foreground">Patients in Queue</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-success">{completedToday}</div>
            <div className="text-sm text-muted-foreground">Completed Today</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-accent">{currentPatient ? 1 : 0}</div>
            <div className="text-sm text-muted-foreground">Currently Attending</div>
          </CardContent>
        </Card>
      </div>

      {/* Current Patient */}
      {currentPatient ? (
        <Card className="border-primary shadow-medical">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-primary">
              <User className="h-5 w-5" />
              Currently Attending
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-bold">#{currentPatient.token_number.toString().padStart(3, "0")}</span>
                  <span className="text-xl font-semibold">{currentPatient.patient.name}</span>
                  {renderStatusBadge(currentPatient.status)}
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4" />
                    {currentPatient.patient.phone}
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Age: {currentPatient.patient.age ?? "N/A"}
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    {currentPatient.patient.address ?? "Not provided"}
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Registered: {formatTime(currentPatient.registered_at)}
                  </div>
                </div>
              </div>
            </div>
            <Separator />
            <div className="flex gap-3">
              <Button
                onClick={() => handleStatusChange(currentPatient, "done")}
                className="flex-1 bg-success hover:bg-success/90 text-success-foreground"
                disabled={visitMutation.isPending}
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Mark as Done
              </Button>
              <Button
                variant="destructive"
                onClick={() => handleStatusChange(currentPatient, "no_show")}
                className="flex-1"
                disabled={visitMutation.isPending}
              >
                <XCircle className="h-4 w-4 mr-2" />
                No Show
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Patient Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-waiting" />
            Patient Queue ({waitingPatients.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {waitingPatients.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No patients in queue</div>
          ) : (
            <div className="space-y-3">
              {waitingPatients.map((visit, index) => (
                <Card key={visit.id} className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="text-center">
                        <div className="text-sm text-muted-foreground">Position</div>
                        <div className="text-lg font-bold text-primary">{index + 1}</div>
                      </div>
                      <Separator orientation="vertical" className="h-12" />
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <span className="text-lg font-semibold">#{visit.token_number.toString().padStart(3, "0")}</span>
                          <span className="font-medium">{visit.patient.name}</span>
                          {renderStatusBadge(visit.status)}
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Phone className="h-3 w-3" />
                            {visit.patient.phone}
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-3 w-3" />
                            Age: {visit.patient.age ?? "N/A"}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleStatusChange(visit, "done")}
                        className="bg-success hover:bg-success/90 text-success-foreground"
                        disabled={visitMutation.isPending}
                      >
                        <CheckCircle className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleStatusChange(visit, "no_show")}
                        disabled={visitMutation.isPending}
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
