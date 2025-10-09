import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { User, Clock, Activity, DoorOpen } from "lucide-react";
import { apiRequest, API_BASE_URL } from "@/lib/api";
import type { RoomQueueSummary } from "@/types";

type QueueMessage = {
  type: "queue.update";
  summaries: RoomQueueSummary[];
};

export const ClinicDisplay = () => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [roomStatuses, setRoomStatuses] = useState<RoomQueueSummary[]>([]);
  const [socketState, setSocketState] = useState<"connecting" | "open" | "closed">("connecting");

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let websocket: WebSocket | null = null;

    const loadInitial = async () => {
      try {
        const snapshot = await apiRequest<RoomQueueSummary[]>("/queue/status");
        if (isMounted) {
          setRoomStatuses(snapshot);
        }
      } catch (error) {
        console.error("Failed to fetch queue snapshot", error);
      }
    };

    loadInitial();

    const base = API_BASE_URL.endsWith("/") ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    const wsUrl = base.replace(/^http/, "ws") + "/queue/ws";

    const connect = () => {
      if (!isMounted) return;
      setSocketState("connecting");
      websocket = new WebSocket(wsUrl);

      websocket.onopen = () => {
        if (isMounted) setSocketState("open");
      };

      websocket.onmessage = (event) => {
        try {
          const message: QueueMessage = JSON.parse(event.data);
          if (message.type === "queue.update" && Array.isArray(message.summaries) && isMounted) {
            setRoomStatuses(message.summaries);
          }
        } catch (error) {
          console.error("Invalid queue message", error);
        }
      };

      const scheduleReconnect = () => {
        if (!isMounted) return;
        setSocketState("closed");
        if (reconnectTimeout) return;
        reconnectTimeout = setTimeout(() => {
          reconnectTimeout = null;
          connect();
        }, 5000);
      };

      websocket.onerror = scheduleReconnect;
      websocket.onclose = scheduleReconnect;
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (websocket && websocket.readyState === WebSocket.OPEN) {
        websocket.close();
      }
    };
  }, []);

  const formatTime = (date: Date) =>
    date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });

  const formatDate = (date: Date) =>
    date.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

  const enrichedStatuses = useMemo(() =>
    roomStatuses.map((summary) => {
      const queueCount = summary.waiting_patients.length + (summary.current_patient ? 1 : 0);
      const nextPatient = summary.waiting_patients[0] ?? null;
      return {
        id: summary.room_id,
        roomNumber: summary.room_number,
        isAvailable: summary.is_available,
        queueCount,
        currentPatient: summary.current_patient
          ? {
              token: summary.current_patient.token_number.toString().padStart(3, "0"),
              name: summary.current_patient.patient.name,
            }
          : null,
        nextPatient: nextPatient
          ? {
              token: nextPatient.token_number.toString().padStart(3, "0"),
              name: nextPatient.patient.name,
            }
          : null,
      };
    }),
    [roomStatuses],
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted p-6">
      <div className="mb-8 text-center">
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="p-3 bg-primary rounded-xl">
            <Activity className="h-8 w-8 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-foreground">MediFlow Clinic</h1>
            <p className="text-lg text-muted-foreground">Real-time Patient Queue Status</p>
          </div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold text-primary">{formatTime(currentTime)}</div>
          <div className="text-lg text-muted-foreground">{formatDate(currentTime)}</div>
          <div className="text-xs text-muted-foreground mt-1">
            Queue feed: {socketState === "open" ? "Live" : socketState === "connecting" ? "Connecting" : "Reconnecting"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-6 max-w-7xl mx-auto">
        {enrichedStatuses.map((room) => (
          <Card
            key={room.id}
            className={`shadow-elevated transition-all duration-300 ${
              room.isAvailable
                ? "border-success/50 bg-gradient-to-br from-card to-success/5"
                : "border-destructive/50 bg-gradient-to-br from-card to-destructive/5"
            }`}
          >
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${room.isAvailable ? "bg-success" : "bg-destructive"}`}>
                    <DoorOpen className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <div className="font-bold text-2xl">Room {room.roomNumber}</div>
                  </div>
                </div>
                <Badge className={room.isAvailable ? "bg-available text-white" : "bg-unavailable text-white"}>
                  {room.isAvailable ? "Available" : "Unavailable"}
                </Badge>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              {room.isAvailable ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <User className="h-4 w-4" />
                      Currently Attending
                    </div>
                    {room.currentPatient ? (
                      <div className="bg-primary/10 p-3 rounded-lg">
                        <div className="text-xl font-bold text-primary">Token #{room.currentPatient.token}</div>
                      </div>
                    ) : (
                      <div className="bg-muted p-3 rounded-lg text-center text-muted-foreground">No current patient</div>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      Next in Queue
                    </div>
                    {room.nextPatient ? (
                      <div className="bg-accent/10 p-3 rounded-lg">
                        <div className="text-lg font-bold text-accent">Token #{room.nextPatient.token}</div>
                      </div>
                    ) : (
                      <div className="bg-muted p-3 rounded-lg text-center text-muted-foreground">No patients waiting</div>
                    )}
                  </div>

                  <div className="text-center pt-2">
                    <div className="text-2xl font-bold text-waiting">{room.queueCount}</div>
                    <div className="text-sm text-muted-foreground">Patients in Queue</div>
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <div className="text-destructive font-semibold text-lg mb-2">Room Unavailable</div>
                  <div className="text-muted-foreground">Please check with reception for updates</div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-8 max-w-4xl mx-auto">
        <Card className="border-warning/50 bg-gradient-to-r from-warning/5 to-warning/10">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-warning rounded-lg">
                <Activity className="h-5 w-5 text-warning-foreground" />
              </div>
              <div>
                <div className="font-semibold text-warning-foreground">Clinic Announcements</div>
                <div className="text-sm text-muted-foreground">
                  Please maintain social distancing • Have your insurance cards ready • Follow clinic protocols
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};