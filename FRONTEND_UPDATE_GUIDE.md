# Frontend Component Update Guide

## Remaining Work: Update React Components for Room-Based System

This guide provides specific instructions for updating each frontend component.

---

## 1. ClinicDisplay.tsx

### Current Issues
- Uses `DoctorQueueSummary` type
- Displays doctor name and specialty  
- Shows doctor cards

### Required Changes

```typescript
// Update imports
import type { RoomQueueSummary } from "@/types";

// Update state type
const [roomStatuses, setRoomStatuses] = useState<RoomQueueSummary[]>([]);

// Update API call
const snapshot = await apiRequest<RoomQueueSummary[]>("/queue/status");

// Update WebSocket message type
type QueueMessage = {
  type: "queue.update";
  summaries: RoomQueueSummary[];
};

// Update enrichedStatuses mapping
const enrichedStatuses = useMemo(() =>
  roomStatuses.map((summary) => {
    const queueCount = summary.waiting_patients.length + (summary.current_patient ? 1 : 0);
    const nextPatient = summary.waiting_patients[0] ?? null;
    return {
      id: summary.room_id,
      roomNumber: summary.room_number,  // NEW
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

// Update card rendering - replace doctor.name and doctor.specialty with:
<div className="font-bold text-lg">Room {room.roomNumber}</div>
```

---

## 2. PatientRegistration.tsx

### Required Changes

```typescript
// Update imports
import type { RoomQueueSummary } from "@/types";

// Update state and queries
const [formData, setFormData] = useState<PatientFormState>({
  name: "",
  phone: "",
  age: "",
  address: "",
  roomId: "",  // Changed from doctorId
});

// Update API endpoint
const roomsQuery = useQuery<RoomQueueSummary[]>({
  queryKey: ["reception", "rooms", token],  // Changed from "doctors"
  queryFn: () => apiRequest<RoomQueueSummary[]>("/reception/rooms", { token }),
  enabled: Boolean(token),
  refetchInterval: 5000,
});

// Update room options rendering
const roomOptions = roomsQuery.data ?? [];

// In the mutation payload
const payload = {
  name: data.name.trim(),
  phone: data.phone.trim(),
  age: parseInt(data.age),
  address: data.address.trim() || null,
  room_id: parseInt(data.roomId),  // Changed from doctor_id
};

// Update room selector dropdown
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
            <span>Room {room.room_number}</span>  {/* Changed from room.doctor_name */}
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

// Update auto-assign function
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

// Update registeredRoomMap (replace registeredDoctorMap)
const registeredRoomMap = useMemo(() => {
  const map = new Map();
  roomOptions.forEach((room) => {
    map.set(room.room_id, room);
  });
  return map;
}, [roomOptions]);

// Update activeVisits mapping
const activeVisits = useMemo(() => {
  const visits: ActiveVisit[] = [];
  roomOptions.forEach((room) => {
    if (room.current_patient) {
      visits.push({
        visit: room.current_patient,
        room,  // Changed from doctor
      });
    }
    room.waiting_patients.forEach((visit) => {
      visits.push({
        visit,
        room,  // Changed from doctor
      });
    });
  });
  return visits.sort((a, b) => 
    new Date(b.visit.registered_at).getTime() - new Date(a.visit.registered_at).getTime()
  );
}, [roomOptions]);

// Update edit form references from doctor_id to room_id
if (payload.room_id is not None and payload.room_id != visit.room_id) {
  payload.room_id = newRoomId;
}

// Add room availability toggle for OPD staff (NEW FEATURE)
<Button
  variant="outline"
  onClick={() => updateRoomAvailability(room.room_id, !room.is_available)}
>
  {room.is_available ? "Mark Unavailable" : "Mark Available"}
</Button>

// Add mutation for room availability
const updateRoomAvailability = useMutation({
  mutationFn: ({ roomId, available }: { roomId: number; available: boolean }) =>
    apiRequest(`/reception/rooms/${roomId}/status`, {
      method: "PATCH",
      token,
      body: JSON.stringify({ is_available: available }),
    }),
  onSuccess: () => {
    toast({ title: "Room availability updated" });
    queryClient.invalidateQueries({ queryKey: ["reception", "rooms", token] });
  },
});
```

---

## 3. DoctorDashboard.tsx → RoomDashboard.tsx

### Required Changes

```typescript
// Rename file: DoctorDashboard.tsx -> RoomDashboard.tsx
// Rename component: DoctorDashboard -> RoomDashboard

import type { RoomQueueSummary } from "@/types";

// Add state for room selection
const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);

// Add query to get all rooms
const roomsQuery = useQuery<RoomQueueSummary[]>({
  queryKey: ["room", "list", token],
  queryFn: () => apiRequest<RoomQueueSummary[]>("/room/list", { token }),
  enabled: Boolean(token),
});

// Update queue query to use selected room
const queueQuery = useQuery<RoomQueueSummary>({
  queryKey: ["room", "queue", selectedRoomId, token],
  queryFn: () => apiRequest<RoomQueueSummary>(`/room/${selectedRoomId}/queue`, { token }),
  enabled: Boolean(token && selectedRoomId),
  refetchOnWindowFocus: false,
  refetchInterval: false,
  staleTime: Infinity,
});

// Update WebSocket connection
const wsUrl = `${base.replace(/^http/, "ws")}/room/ws?room_id=${selectedRoomId}&token=${encodeURIComponent(token)}`;

// Update WebSocket message handling
const message = JSON.parse(event.data) as { type?: string; summary?: RoomQueueSummary };
if (message?.type === "room.queue" && message.summary) {
  queryClient.setQueryData(["room", "queue", selectedRoomId, token], message.summary);
}

// Update availability mutation endpoint
mutationFn: (isAvailable) =>
  apiRequest<RoomQueueSummary>(`/room/${selectedRoomId}/status`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ is_available: isAvailable }),
  })

// Update visit status mutation endpoint
mutationFn: ({ visitId, status }) =>
  apiRequest<RoomQueueSummary>(`/room/${selectedRoomId}/queue/${visitId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ status }),
  })

// Add room selector at top of component
<Card>
  <CardHeader>
    <CardTitle className="flex items-center justify-between">
      <span>Select Room</span>
      <Select
        value={selectedRoomId ? String(selectedRoomId) : ""}
        onValueChange={(value) => setSelectedRoomId(Number(value))}
      >
        <SelectTrigger className="w-40">
          <SelectValue placeholder="Choose room" />
        </SelectTrigger>
        <SelectContent>
          {roomsQuery.data?.map((room) => (
            <SelectItem key={room.room_id} value={String(room.room_id)}>
              Room {room.room_number}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </CardTitle>
  </CardHeader>
</Card>

// Update component title
<CardTitle>Room {queueQuery.data?.room_number} Status</CardTitle>
```

---

## 4. AdminDashboard.tsx

### Required Changes

```typescript
// Update all type references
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

// Update API endpoints
const summariesQuery = useQuery<RoomReportSummary[]>({
  queryKey: ["admin", "report-summary", reportRange, token],
  queryFn: () => apiRequest<RoomReportSummary[]>(`/admin/reports/summary?range=${reportRange}`, { token }),
  enabled: Boolean(token),
});

const roomDetailQuery = useQuery<RoomReportDetail>({
  queryKey: ["admin", "report-detail", selectedRoomId, reportRange, token],
  queryFn: () =>
    apiRequest<RoomReportDetail>(`/admin/reports/rooms/${selectedRoomId}?range=${reportRange}`, { token }),
  enabled: Boolean(token && selectedRoomId),
});

// Update table headers
<TableHead>Room</TableHead>
{/* Remove Specialty column */}

// Update table row rendering
<TableCell className="font-medium">Room {summary.room_number}</TableCell>
{/* Remove specialty cell */}

// Update room selection state
const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);

// Update detail card component
<h3 className="text-xl font-semibold">
  Room {detail.room_number}
</h3>

// Update export mutation
const params = new URLSearchParams({
  range: reportRange,
  format,
  ...(roomId && { room_id: roomId.toString() }),
});

// Update user management role display
role === "room_staff" ? "Room Staff" : role === "reception" ? "Reception" : "Admin"
```

---

## 5. Layout.tsx

### Required Changes

```typescript
// Update navigation items
{user.role === "room_staff" && (
  <SidebarLink to="/room" icon={<Stethoscope className="h-5 w-5" />} label="Room Management" />
)}

// Update route rendering
{user.role === "room_staff" && <Route path="/room" element={<RoomDashboard />} />}

// Update role display text
const roleLabels = {
  admin: "Administrator",
  room_staff: "Room Staff",
  reception: "Reception"
};

// Make sure to import RoomDashboard instead of DoctorDashboard
import { RoomDashboard } from "@/components/RoomDashboard";
```

---

## Testing Steps

1. **Start Backend**
   ```bash
   cd backend
   python -m uvicorn app.main:app --reload
   ```

2. **Verify Backend**
   - Check logs for "8 rooms created" message
   - Test API endpoints with curl/Postman
   - Verify `/queue/status` returns 8 rooms

3. **Start Frontend**
   ```bash
   cd opd-swift
   npm run dev
   ```

4. **Test Flow**
   - Register as room staff user
   - Admin approves room staff
   - Room staff logs in, selects a room
   - Reception registers patients
   - Verify clinic display shows all rooms
   - Test WebSocket real-time updates

---

## Common Pitfalls

1. **Type mismatches**: Ensure all `doctor_id` changed to `room_id`
2. **WebSocket URLs**: Room dashboard needs `room_id` query parameter
3. **Token numbers**: Now globally unique, not per-room
4. **Role names**: Use "room_staff" not "doctor"
5. **API endpoints**: Changed from `/doctor/` to `/room/`

---

## Files Modified Summary

### Backend (Completed)
- ✅ `app/models.py` - Database models
- ✅ `app/schemas.py` - Pydantic schemas
- ✅ `app/dependencies.py` - Dependencies
- ✅ `app/main.py` - Main app & room seeding
- ✅ `app/services/queue.py` - Queue logic
- ✅ `app/services/realtime.py` - WebSocket broadcasting
- ✅ `app/routers/auth.py` - Authentication
- ✅ `app/routers/room.py` - NEW room router
- ✅ `app/routers/reception.py` - Patient registration
- ✅ `app/routers/admin.py` - Admin & reports
- ✅ `app/routers/queue.py` - Queue status

### Frontend (TODO)
- ✅ `src/types/index.ts` - TypeScript types
- ✅ `src/hooks/use-auth.tsx` - Auth hook
- ❌ `src/components/ClinicDisplay.tsx` - Clinic display
- ❌ `src/components/PatientRegistration.tsx` - Registration
- ❌ `src/components/DoctorDashboard.tsx` → `RoomDashboard.tsx` - Room management
- ❌ `src/components/AdminDashboard.tsx` - Admin panel
- ❌ `src/components/Layout.tsx` - Navigation

---

Continue with updating the frontend components using the instructions above!
