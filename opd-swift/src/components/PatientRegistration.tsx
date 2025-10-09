import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import type {
  RoomQueueSummary,
  PatientHistoryResponse,
  VisitRead,
  VisitRegistrationResponse,
  VisitStatus,
} from "@/types";
import { UserPlus, Hash, Calendar, Phone, MapPin, Loader2, History, Edit3, Trash2, DoorOpen, CheckCircle, XCircle, User, Clock } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type PatientFormState = {
  name: string;
  phone: string;
  age: string;
  address: string;
  roomId: string;
};

type VisitEditPayload = {
  name?: string;
  phone?: string;
  age?: number | null;
  address?: string | null;
  room_id?: number;
};

type ActiveVisit = {
  visit: VisitRead;
  room: RoomQueueSummary;
};

const visitStatusLabels: Record<VisitStatus, string> = {
  waiting: "Waiting",
  current: "Current",
  done: "Done",
  no_show: "No Show",
};

const formatVisitTime = (isoString: string) =>
  new Date(isoString).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export const PatientRegistration = () => {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState<PatientFormState>({
    name: "",
    phone: "",
    age: "",
    address: "",
    roomId: "",
  });
  const [patientHistory, setPatientHistory] = useState<PatientHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ActiveVisit | null>(null);
  const [editForm, setEditForm] = useState<PatientFormState>({
    name: "",
    phone: "",
    age: "",
    address: "",
    roomId: "",
  });

  const roomsQuery = useQuery<RoomQueueSummary[]>({
    queryKey: ["reception", "rooms", token],
    queryFn: () => apiRequest<RoomQueueSummary[]>("/reception/rooms", { token }),
    enabled: Boolean(token),
    refetchInterval: 5000,
  });

  // Patient registration mutation
  const registerMutation = useMutation({
    mutationFn: async (data: PatientFormState) => {
      const payload = {
        name: data.name.trim(),
        phone: data.phone.trim(),
        age: parseInt(data.age),
        address: data.address.trim() || null,
        room_id: parseInt(data.roomId),
      };
      return apiRequest<VisitRegistrationResponse>("/reception/patients", {
        method: "POST",
        body: JSON.stringify(payload),
        token,
      });
    },
    onSuccess: (response) => {
      toast({
        title: "Patient registered successfully",
        description: `Token number: ${response.visit.token_number.toString().padStart(3, "0")}`,
      });
      setFormData({ name: "", phone: "", age: "", address: "", roomId: "" });
      setPatientHistory(null);
      queryClient.invalidateQueries({ queryKey: ["reception", "rooms", token] });
    },
    onError: (error) => {
      toast({
        title: "Registration failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update visit mutation
  const updateVisitMutation = useMutation({
    mutationFn: async ({ visitId, payload }: { visitId: number; payload: VisitEditPayload }) => {
      return apiRequest(`/reception/visits/${visitId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
        token,
      });
    },
    onSuccess: () => {
      toast({
        title: "Registration updated",
        description: "Patient details have been updated successfully.",
      });
      closeEditDialog();
      queryClient.invalidateQueries({ queryKey: ["reception", "rooms", token] });
    },
    onError: (error) => {
      toast({
        title: "Unable to update registration",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Cancel visit mutation
  const cancelVisitMutation = useMutation({
    mutationFn: async (visitId: number) => {
      return apiRequest(`/reception/visits/${visitId}`, {
        method: "DELETE",
        token,
      });
    },
    onSuccess: () => {
      toast({
        title: "Registration cancelled",
        description: "Patient has been removed from the queue.",
      });
      queryClient.invalidateQueries({ queryKey: ["reception", "rooms", token] });
    },
    onError: (error) => {
      toast({
        title: "Unable to cancel registration",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Room availability toggle mutation
  const roomAvailabilityMutation = useMutation({
    mutationFn: async ({ roomId, isAvailable }: { roomId: number; isAvailable: boolean }) => {
      return apiRequest(`/room/${roomId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_available: isAvailable }),
        token,
      });
    },
    onSuccess: (_, variables) => {
      toast({
        title: "Room status updated",
        description: `Room is now ${variables.isAvailable ? "available" : "unavailable"}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["reception", "rooms", token] });
    },
    onError: (error) => {
      toast({
        title: "Unable to update room status",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update patient visit status mutation (mark as done or no show)
  const updateVisitStatusMutation = useMutation({
    mutationFn: async ({ roomId, visitId, status }: { roomId: number; visitId: number; status: VisitStatus }) => {
      return apiRequest(`/room/${roomId}/queue/${visitId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
        token,
      });
    },
    onSuccess: (_, variables) => {
      const statusLabel = variables.status === "done" ? "completed" : "marked as no-show";
      toast({
        title: "Patient status updated",
        description: `Patient has been ${statusLabel}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["reception", "rooms", token] });
    },
    onError: (error) => {
      toast({
        title: "Unable to update patient status",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (!token) {
      setPatientHistory(null);
      setHistoryError(null);
      setHistoryLoading(false);
      return;
    }

    const phone = formData.phone.trim();
    if (phone.length < 4) {
      setPatientHistory(null);
      setHistoryError(null);
      setHistoryLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError(null);

    const timer = setTimeout(() => {
      apiRequest<PatientHistoryResponse>(
        `/reception/patients/history?phone=${encodeURIComponent(phone)}`,
        {
          token,
          signal: controller.signal,
        },
      )
        .then((data) => {
          if (cancelled) return;
          setPatientHistory(data);
          setHistoryLoading(false);
        })
        .catch((error) => {
          if (cancelled) return;
          if ((error as DOMException).name === "AbortError") {
            return;
          }
          const message = error instanceof Error ? error.message : "Unable to load patient history";
          setHistoryError(message);
          setHistoryLoading(false);
        });
    }, 400);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [formData.phone, token]);

  // Compute derived values
  const roomOptions = roomsQuery.data ?? [];
  const formDisabled = !token || roomsQuery.isLoading;
  const recentHistory = patientHistory?.recent_visits ?? [];
  const duplicateFound = Boolean(patientHistory?.patient);
  const isSubmitting = registerMutation.isPending;
  const isUpdatingVisit = updateVisitMutation.isPending;
  const isCancellingVisit = cancelVisitMutation.isPending;
  
  // Create a map of rooms for lookup
  const registeredRoomMap = useMemo(() => {
    const map = new Map();
    roomOptions.forEach((room) => {
      map.set(room.room_id, room);
    });
    return map;
  }, [roomOptions]);

  // Get all active visits from today
  const activeVisits = useMemo(() => {
    const visits: ActiveVisit[] = [];
    roomOptions.forEach((room) => {
      // Add current patient if exists
      if (room.current_patient) {
        visits.push({
          visit: room.current_patient,
          room,
        });
      }
      // Add waiting patients
      room.waiting_patients.forEach((visit) => {
        visits.push({
          visit,
          room,
        });
      });
    });
    // Sort by registration time (newest first)
    return visits.sort((a, b) => 
      new Date(b.visit.registered_at).getTime() - new Date(a.visit.registered_at).getTime()
    );
  }, [roomOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      toast({
        title: "Authorization required",
        description: "You must be logged in as reception staff to register patients.",
        variant: "destructive",
      });
      return;
    }

    if (!formData.name || !formData.phone || !formData.age) {
      toast({
        title: "Missing Required Fields",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    registerMutation.mutate(formData);
  };

  const openEditDialog = (activeVisit: ActiveVisit) => {
    setEditTarget(activeVisit);
    setEditForm({
      name: activeVisit.visit.patient.name,
      phone: activeVisit.visit.patient.phone,
      age: activeVisit.visit.patient.age ? String(activeVisit.visit.patient.age) : "",
      address: activeVisit.visit.patient.address ?? "",
      roomId: String(activeVisit.room.room_id),
    });
    setEditDialogOpen(true);
  };

  const closeEditDialog = () => {
    setEditDialogOpen(false);
    setEditTarget(null);
    setEditForm({ name: "", phone: "", age: "", address: "", roomId: "" });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      toast({
        title: "Authorization required",
        description: "You must be logged in as reception staff to edit registrations.",
        variant: "destructive",
      });
      return;
    }
    if (!editTarget) {
      return;
    }

    const payload: VisitEditPayload = {};
    const trimmedName = editForm.name.trim();
    if (trimmedName && trimmedName !== editTarget.visit.patient.name) {
      payload.name = trimmedName;
    }

    const trimmedPhone = editForm.phone.trim();
    if (trimmedPhone && trimmedPhone !== editTarget.visit.patient.phone) {
      payload.phone = trimmedPhone;
    }

    const trimmedAge = editForm.age.trim();
    const originalAge = editTarget.visit.patient.age !== null ? String(editTarget.visit.patient.age) : "";
    if (trimmedAge !== originalAge) {
      payload.age = trimmedAge ? Number(trimmedAge) : null;
    }

    const trimmedAddress = editForm.address.trim();
    const originalAddress = editTarget.visit.patient.address ?? "";
    if (trimmedAddress !== originalAddress) {
      payload.address = trimmedAddress || null;
    }

    if (editForm.roomId) {
      const newRoomId = Number(editForm.roomId);
      if (!Number.isNaN(newRoomId) && newRoomId !== editTarget.visit.room_id) {
        payload.room_id = newRoomId;
      }
    }

    if (Object.keys(payload).length === 0) {
      toast({
        title: "No changes detected",
        description: "Update details or select a different room before saving.",
      });
      return;
    }

    updateVisitMutation.mutate({ visitId: editTarget.visit.id, payload });
  };

  const findLeastBusyRoom = () => {
    const rooms = roomsQuery.data ?? [];
    const availableRooms = rooms.filter((room) => room.is_available);
    if (availableRooms.length === 0) {
      return null;
    }
    return availableRooms.reduce((prev, current) => {
      const prevQueue = prev.waiting_patients.length + (prev.current_patient ? 1 : 0);
      const currentQueue = current.waiting_patients.length + (current.current_patient ? 1 : 0);
      return currentQueue < prevQueue ? current : prev;
    });
  };

  const autoAssignRoom = () => {
    const roomWithLeastQueue = findLeastBusyRoom();
    if (!roomWithLeastQueue) {
      toast({
        title: "No rooms available",
        description: "All rooms are currently unavailable. Please assign manually when one becomes free.",
        variant: "destructive",
      });
      return;
    }

    setFormData((prev) => ({ ...prev, roomId: String(roomWithLeastQueue.room_id) }));
    toast({
      title: "Auto-assigned Room",
      description: `Patient assigned to Room ${roomWithLeastQueue.room_number} (${roomWithLeastQueue.waiting_patients.length} waiting)`,
    });
  };

  const autoAssignEditRoom = () => {
    const roomWithLeastQueue = findLeastBusyRoom();
    if (!roomWithLeastQueue) {
      toast({
        title: "No rooms available",
        description: "All rooms are currently unavailable. Please try again later.",
        variant: "destructive",
      });
      return;
    }

    setEditForm((prev) => ({ ...prev, roomId: String(roomWithLeastQueue.room_id) }));
    toast({
      title: "Reassigned room",
      description: `Suggested Room ${roomWithLeastQueue.room_number} based on the lightest queue.`,
    });
  };

  return (
    <div className="space-y-6">
      <Card className="max-w-2xl mx-auto shadow-card">
        <CardHeader className="bg-gradient-to-r from-primary/10 to-accent/10 rounded-t-lg">
          <CardTitle className="flex items-center gap-2 text-2xl">
            <UserPlus className="h-6 w-6 text-primary" />
            Register New Patient
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4" />
                  Full Name *
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Enter patient's full name"
                  required
                  disabled={formDisabled}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone" className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  Phone Number *
                </Label>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="Enter phone number"
                  required
                  disabled={formDisabled}
                />
              </div>
            </div>

            {historyLoading ? (
              <Skeleton className="h-20 w-full" />
            ) : duplicateFound ? (
              <Alert className="bg-warning/10 border-warning/40">
                <History className="h-4 w-4" />
                <div className="space-y-2">
                  <AlertTitle>Existing patient detected</AlertTitle>
                  <AlertDescription>
                    <p className="text-sm">
                      Matched {patientHistory?.patient?.name ?? "patient"}. Showing recent visits to provide context.
                    </p>
                    <ul className="mt-2 space-y-1">
                      {recentHistory.slice(0, 3).map((visit) => {
                        const roomNumber = registeredRoomMap.get(visit.room_id)?.room_number ?? "N/A";
                        const tokenNumber = visit.token_number.toString().padStart(3, "0");
                        return (
                          <li key={visit.id} className="flex items-center justify-between text-xs">
                            <span className="font-medium">
                              #{tokenNumber} • Room {roomNumber}
                            </span>
                            <span className="text-muted-foreground">
                              {visitStatusLabels[visit.status]} • {formatVisitTime(visit.registered_at)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </AlertDescription>
                </div>
              </Alert>
            ) : historyError ? (
              <Alert variant="destructive">
                <AlertTitle>Unable to check duplicates</AlertTitle>
                <AlertDescription>{historyError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="age" className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Age *
                </Label>
                <Input
                  id="age"
                  type="number"
                  value={formData.age}
                  onChange={(e) => setFormData((prev) => ({ ...prev, age: e.target.value }))}
                  placeholder="Age"
                  min="0"
                  max="120"
                  required
                  disabled={formDisabled}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address" className="flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  Address
                </Label>
                <Input
                  id="address"
                  value={formData.address}
                  onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
                  placeholder="Patient's address"
                  disabled={formDisabled}
                />
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-base font-semibold">Room Assignment</Label>
              {roomsQuery.isLoading ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <div className="flex flex-col gap-2 md:flex-row">
                  <Select
                    value={formData.roomId}
                    onValueChange={(value) => setFormData((prev) => ({ ...prev, roomId: value }))}
                    disabled={formDisabled || roomOptions.length === 0}
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select a room" />
                    </SelectTrigger>
                    <SelectContent>
                      {roomOptions.map((room) => {
                        const queueCount = room.waiting_patients.length + (room.current_patient ? 1 : 0);
                        return (
                          <SelectItem
                            key={room.room_id}
                            value={String(room.room_id)}
                            disabled={!room.is_available}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span>Room {room.room_number}</span>
                              <div className="flex items-center gap-2 ml-4">
                                <div className={`w-2 h-2 rounded-full ${room.is_available ? "bg-green-500" : "bg-red-500"}`} />
                                <span className="text-xs">{queueCount} in queue</span>
                              </div>
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" onClick={autoAssignRoom} disabled={formDisabled}>
                    Auto-Assign
                  </Button>
                </div>
              )}
              {roomsQuery.isError ? (
                <p className="text-sm text-destructive">Unable to load room availability. Please try again shortly.</p>
              ) : null}
            </div>

            <div className="flex gap-3 pt-4">
              <Button type="submit" disabled={isSubmitting || formDisabled} className="flex-1">
                {isSubmitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Registering...
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    Register Patient
                    <Hash className="h-4 w-4" />
                  </span>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Room Management - Full Control */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DoorOpen className="h-5 w-5 text-primary" />
            Room Management & Control
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Manage all rooms, toggle availability, and update patient status
          </p>
        </CardHeader>
        <CardContent>
          {roomsQuery.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : roomOptions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No rooms available</div>
          ) : (
            <div className="space-y-6">
              {roomOptions.map((room) => {
                const queueCount = room.waiting_patients.length + (room.current_patient ? 1 : 0);
                const isAvailable = room.is_available;
                const currentPatient = room.current_patient;
                const waitingPatients = room.waiting_patients;
                
                return (
                  <Card 
                    key={room.room_id} 
                    className={`transition-all ${
                      isAvailable 
                        ? 'border-available bg-available/5' 
                        : 'border-unavailable bg-unavailable/5'
                    }`}
                  >
                    <CardHeader>
                      <div className="flex items-center justify-between flex-wrap gap-4">
                        <div className="flex items-center gap-3">
                          <DoorOpen className={`h-6 w-6 ${isAvailable ? 'text-available' : 'text-unavailable'}`} />
                          <div>
                            <div className="font-bold text-xl">Room {room.room_number}</div>
                            <div className="text-sm text-muted-foreground">
                              {queueCount} in queue • {room.completed_today} completed today
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm text-muted-foreground">
                            {isAvailable ? "Available" : "Unavailable"}
                          </span>
                          <Switch
                            checked={isAvailable}
                            onCheckedChange={(checked) => 
                              roomAvailabilityMutation.mutate({ roomId: room.room_id, isAvailable: checked })
                            }
                            disabled={roomAvailabilityMutation.isPending}
                          />
                          <div className={`w-3 h-3 rounded-full ${isAvailable ? 'bg-available' : 'bg-unavailable'}`} />
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Current Patient */}
                      {currentPatient ? (
                        <div className="border border-primary/30 rounded-lg p-4 bg-primary/5">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-primary" />
                              <span className="font-semibold text-sm">Currently Attending</span>
                            </div>
                            <Badge variant="current">Current</Badge>
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center gap-3">
                              <span className="text-xl font-bold">#{currentPatient.token_number.toString().padStart(3, "0")}</span>
                              <span className="text-lg font-semibold">{currentPatient.patient.name}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
                              <div className="flex items-center gap-2">
                                <Phone className="h-3 w-3" />
                                {currentPatient.patient.phone}
                              </div>
                              <div className="flex items-center gap-2">
                                <Calendar className="h-3 w-3" />
                                Age: {currentPatient.patient.age ?? "N/A"}
                              </div>
                              <div className="flex items-center gap-2">
                                <Clock className="h-3 w-3" />
                                {formatVisitTime(currentPatient.registered_at)}
                              </div>
                            </div>
                          </div>
                          <Separator className="my-3" />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => 
                                updateVisitStatusMutation.mutate({ 
                                  roomId: room.room_id, 
                                  visitId: currentPatient.id, 
                                  status: "done" 
                                })
                              }
                              className="flex-1 bg-success hover:bg-success/90 text-success-foreground"
                              disabled={updateVisitStatusMutation.isPending}
                            >
                              <CheckCircle className="h-4 w-4 mr-2" />
                              Mark as Done
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => 
                                updateVisitStatusMutation.mutate({ 
                                  roomId: room.room_id, 
                                  visitId: currentPatient.id, 
                                  status: "no_show" 
                                })
                              }
                              className="flex-1"
                              disabled={updateVisitStatusMutation.isPending}
                            >
                              <XCircle className="h-4 w-4 mr-2" />
                              No Show
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-6 text-muted-foreground border border-dashed rounded-lg">
                          No patient currently being attended
                        </div>
                      )}

                      {/* Waiting Queue */}
                      {waitingPatients.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-3">
                            <Clock className="h-4 w-4 text-waiting" />
                            <span className="font-semibold text-sm">Waiting Queue ({waitingPatients.length})</span>
                          </div>
                          <div className="space-y-2">
                            {waitingPatients.map((visit, index) => (
                              <div key={visit.id} className="border rounded-lg p-3 bg-background">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="text-center min-w-[40px]">
                                      <div className="text-xs text-muted-foreground">Pos</div>
                                      <div className="font-bold text-primary">{index + 1}</div>
                                    </div>
                                    <Separator orientation="vertical" className="h-10" />
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold">#{visit.token_number.toString().padStart(3, "0")}</span>
                                        <span className="font-medium">{visit.patient.name}</span>
                                      </div>
                                      <div className="flex gap-3 text-xs text-muted-foreground">
                                        <span>{visit.patient.phone}</span>
                                        <span>Age: {visit.patient.age ?? "N/A"}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex gap-2">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => 
                                        updateVisitStatusMutation.mutate({ 
                                          roomId: room.room_id, 
                                          visitId: visit.id, 
                                          status: "done" 
                                        })
                                      }
                                      disabled={updateVisitStatusMutation.isPending}
                                      className="h-8"
                                    >
                                      <CheckCircle className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => 
                                        updateVisitStatusMutation.mutate({ 
                                          roomId: room.room_id, 
                                          visitId: visit.id, 
                                          status: "no_show" 
                                        })
                                      }
                                      disabled={updateVisitStatusMutation.isPending}
                                      className="h-8 text-destructive hover:text-destructive"
                                    >
                                      <XCircle className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {!currentPatient && waitingPatients.length === 0 && (
                        <div className="text-center py-6 text-muted-foreground">
                          No patients in queue for this room
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            Today's Registrations ({activeVisits.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {roomsQuery.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : activeVisits.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No active registrations right now.</div>
          ) : (
            <div className="space-y-3">
              {activeVisits.map((item) => {
                const { visit, room } = item;
                const tokenNumber = visit.token_number.toString().padStart(3, "0");
                const isEditingThisVisit = editTarget?.visit.id === visit.id;
                const isCancellingThisVisit = isCancellingVisit && cancelVisitMutation.variables === visit.id;
                return (
                  <Card key={visit.id} className="p-4 border-muted bg-muted/40">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">#{tokenNumber}</Badge>
                          <span className="font-semibold">{visit.patient.name}</span>
                          <Badge variant="secondary" className="capitalize">
                            {visitStatusLabels[visit.status]}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                          <span>Room {room.room_number}</span>
                          <span>{visit.patient.phone}</span>
                          <span>{visit.patient.age ? `${visit.patient.age} yrs` : "Age N/A"}</span>
                          <span>{formatVisitTime(visit.registered_at)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditDialog(item)}
                          disabled={isUpdatingVisit && isEditingThisVisit}
                        >
                          <Edit3 className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={isCancellingThisVisit}
                            >
                              <Trash2 className="h-4 w-4 mr-1" />
                              Cancel
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Cancel registration?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Removing token #{tokenNumber} will take the patient out of Room {room.room_number}'s queue.
                                The next waiting patient will be promoted automatically.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel disabled={isCancellingThisVisit}>Keep registration</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => cancelVisitMutation.mutate(visit.id)}
                                disabled={isCancellingThisVisit}
                              >
                                Confirm cancel
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeEditDialog();
          } else {
            setEditDialogOpen(true);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit registration</DialogTitle>
            <DialogDescription>Update patient details or reassign them to another doctor.</DialogDescription>
          </DialogHeader>
          <form id="edit-visit-form" onSubmit={handleEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Full Name *</Label>
                <Input
                  id="edit-name"
                  value={editForm.name}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                  required
                  disabled={isUpdatingVisit}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone *</Label>
                <Input
                  id="edit-phone"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, phone: e.target.value }))}
                  required
                  disabled={isUpdatingVisit}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-age">Age *</Label>
                <Input
                  id="edit-age"
                  type="number"
                  value={editForm.age}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, age: e.target.value }))}
                  min="0"
                  max="120"
                  required
                  disabled={isUpdatingVisit}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-address">Address</Label>
                <Input
                  id="edit-address"
                  value={editForm.address}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, address: e.target.value }))}
                  disabled={isUpdatingVisit}
                />
              </div>
            </div>
            <div className="space-y-3">
              <Label>Assigned room</Label>
              <div className="flex flex-col gap-2 md:flex-row">
                <Select
                  value={editForm.roomId}
                  onValueChange={(value) => setEditForm((prev) => ({ ...prev, roomId: value }))}
                  disabled={isUpdatingVisit || roomOptions.length === 0}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Select a room" />
                  </SelectTrigger>
                  <SelectContent>
                    {roomOptions.map((room) => {
                      const queueCount = room.waiting_patients.length + (room.current_patient ? 1 : 0);
                      return (
                        <SelectItem key={room.room_id} value={String(room.room_id)} disabled={!room.is_available}>
                          <div className="flex items-center justify-between w-full">
                            <span>Room {room.room_number}</span>
                            <span className="text-xs text-muted-foreground">{queueCount} in queue</span>
                          </div>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <Button type="button" variant="outline" onClick={autoAssignEditRoom} disabled={isUpdatingVisit}>
                  Suggest room
                </Button>
              </div>
            </div>
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeEditDialog} disabled={isUpdatingVisit}>
              Cancel
            </Button>
            <Button type="submit" form="edit-visit-form" disabled={isUpdatingVisit}>
              {isUpdatingVisit ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </span>
              ) : (
                "Save changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
