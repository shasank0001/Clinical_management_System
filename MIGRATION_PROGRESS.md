# Room-Based System Migration - Progress Report

## Date: 6 October 2025

## Summary of Changes

### ✅ Backend Changes (COMPLETED)

#### 1. Database Models (`models.py`)
- ✅ Changed `UserRole.DOCTOR` to `UserRole.ROOM_STAFF`
- ✅ Replaced `DoctorProfile` model with `Room` model
  - Room has: id, room_number (1-8), is_available, created_at
- ✅ Updated `Visit` model
  - Changed `doctor_id` to `room_id`
  - Changed unique constraint from per-doctor-per-day to globally unique per day
  - Updated relationships from `doctor` to `room`

#### 2. Schemas (`schemas.py`)
- ✅ Removed `specialty` from `UserCreate`
- ✅ Changed `PatientCreate.doctor_id` to `PatientCreate.room_id`
- ✅ Changed `VisitRead.doctor_id` to `VisitRead.room_id`
- ✅ Renamed `DoctorAvailabilityUpdate` to `RoomAvailabilityUpdate`
- ✅ Renamed `DoctorQueueSummary` to `RoomQueueSummary` (removed doctor_name, specialty; added room_number)
- ✅ Changed `VisitEditRequest.doctor_id` to `VisitEditRequest.room_id`
- ✅ Renamed `DoctorReportSummary` to `RoomReportSummary`
- ✅ Renamed `DoctorReportDetail` to `RoomReportDetail`
- ✅ Changed `ReportExportRequest.doctor_id` to `ReportExportRequest.room_id`
- ✅ Renamed `DoctorUpdate` to `RoomUpdate` (removed specialty field)

#### 3. Dependencies (`dependencies.py`)
- ✅ Removed `DoctorProfile` import
- ✅ Renamed `get_current_doctor` to `get_current_room_staff`
- ✅ Room staff no longer requires profile lookup

#### 4. Initial Data (`main.py`)
- ✅ Added `seed_rooms()` function to create 8 fixed rooms on startup
- ✅ Rooms are automatically created with numbers 1-8

#### 5. Queue Service (`services/queue.py`)
- ✅ Changed all `doctor_id` references to `room_id`
- ✅ Updated `generate_next_token()` to be globally unique (no room parameter)
- ✅ Renamed `select_doctor_with_shortest_queue()` to `select_room_with_shortest_queue()`
- ✅ Renamed `build_doctor_queue_summary()` to `build_room_queue_summary()`
- ✅ Renamed `broadcast_doctor_queue()` to `broadcast_room_queue()`
- ✅ Updated `get_queue_snapshot()` to return room summaries

#### 6. Realtime Service (`services/realtime.py`)
- ✅ Renamed `DoctorQueueBroadcaster` to `RoomQueueBroadcaster`
- ✅ Renamed `doctor_queue_broadcaster` to `room_queue_broadcaster`
- ✅ Updated all internal references from doctor to room

#### 7. Auth Router (`routers/auth.py`)
- ✅ Removed `DoctorProfile` import
- ✅ Removed doctor profile creation on registration
- ✅ Simplified registration - just creates user account

#### 8. Room Router (`routers/room.py`) - NEW FILE
- ✅ Created new router replacing `doctor.py`
- ✅ `/room/list` - Get all rooms for selection
- ✅ `/room/{room_id}/queue` - Get specific room queue
- ✅ `/room/{room_id}/status` - Update room availability (room staff can manage any room)
- ✅ `/room/{room_id}/queue/{visit_id}` - Update visit status in a room
- ✅ `/room/ws?room_id={room_id}` - WebSocket for room-specific updates

#### 9. Reception Router (`routers/reception.py`)
- ✅ Changed `/reception/doctors` to `/reception/rooms`
- ✅ Added `/reception/rooms/{room_id}/status` - OPD staff can update room availability
- ✅ Updated `register_patient()` to assign to rooms instead of doctors
- ✅ Changed token generation to use global sequence
- ✅ Updated `edit_visit()` to handle room reassignment
- ✅ Updated `cancel_visit()` to work with rooms

#### 10. Admin Router (`routers/admin.py`)
- ✅ Changed `/admin/doctors` to `/admin/rooms`
- ✅ Updated `/admin/reports/summary` to return room-based summaries
- ✅ Changed `/admin/reports/doctors/{doctor_id}` to `/admin/reports/rooms/{room_id}`
- ✅ Updated `/admin/reports/export` to export room-based reports
- ✅ Changed `/admin/doctors/{doctor_id}` to `/admin/rooms/{room_id}` for updates
- ✅ Removed doctor-specific fields from reports

#### 11. Queue Router (`routers/queue.py`)
- ✅ Updated `/queue/status` to return room summaries
- ✅ WebSocket continues to broadcast to all clinic displays

#### 12. Main Application (`main.py`)
- ✅ Updated imports to use `room` instead of `doctor`
- ✅ Router registration updated

### ✅ Frontend Types (COMPLETED)

#### 1. TypeScript Types (`types/index.ts`)
- ✅ Changed `UserRole` from "doctor" to "room_staff"
- ✅ Changed `VisitRead.doctor_id` to `VisitRead.room_id`
- ✅ Renamed `DoctorQueueSummary` to `RoomQueueSummary`
- ✅ Replaced doctor_name, specialty with room_number

#### 2. Auth Hook (`hooks/use-auth.tsx`)
- ✅ Updated `UserRole` type to use "room_staff"

### 🚧 Frontend Components (TODO)

#### 1. ClinicDisplay.tsx
- ❌ Update to show Room 1-8 instead of doctor cards
- ❌ Remove doctor name and specialty
- ❌ Show "Room {number}" with current token
- ❌ Update WebSocket message handling for room data
- ❌ Update type from `DoctorQueueSummary` to `RoomQueueSummary`

#### 2. PatientRegistration.tsx  
- ❌ Change doctor selector to room selector (1-8)
- ❌ Update API calls from `/reception/doctors` to `/reception/rooms`
- ❌ Remove doctor name/specialty from display
- ❌ Show "Room {number}" instead
- ❌ Update auto-assign logic for rooms
- ❌ Add room availability toggle for OPD staff
- ❌ Update type references

#### 3. DoctorDashboard.tsx → RoomDashboard.tsx
- ❌ Rename file and component
- ❌ Add room selector dropdown (1-8) at the top
- ❌ Update API calls from `/doctor/me/queue` to `/room/{room_id}/queue`
- ❌ Update WebSocket connection to include room_id parameter
- ❌ Change availability toggle to work per selected room
- ❌ Update all type references
- ❌ Allow room staff to manage any room they select

#### 4. AdminDashboard.tsx
- ❌ Change "Doctor Performance" to "Room Performance"
- ❌ Update API calls from `/admin/doctors` to `/admin/rooms`
- ❌ Update report endpoints from `/admin/reports/doctors` to `/admin/reports/rooms`
- ❌ Remove doctor name and specialty columns
- ❌ Add room number column
- ❌ Update export functionality
- ❌ Update type references throughout
- ❌ Update user management to show "Room Staff" role

#### 5. Layout.tsx
- ❌ Update navigation labels from "Doctor" to "Room Staff"
- ❌ Update route conditions for room_staff role
- ❌ Update dashboard routing

#### 6. Main Router Configuration
- ❌ Verify routes are correctly set up for room staff
- ❌ Update any hardcoded role checks

## Key Architectural Changes

### Token Generation
- **Before**: Tokens were unique per doctor per day (Doctor 1 could have token #001, Doctor 2 could also have token #001)
- **After**: Tokens are globally unique per day (only one token #001 across all rooms)

### Room Assignment
- **Fixed 8 Rooms**: System always has exactly 8 rooms (created on startup)
- **Room Numbers**: 1 through 8
- **Availability**: Each room can be marked available/unavailable by room staff OR OPD staff

### User Roles
- **Admin**: Manages users, views reports
- **Room Staff** (formerly Doctor): Can log in, select any room (1-8), manage that room's queue
- **Reception/OPD Staff**: Registers patients, assigns to rooms, can also update room availability

### WebSocket Updates
- **Clinic Display**: Continues to receive updates for all rooms
- **Room Dashboard**: Now requires room_id parameter to receive updates for specific room

## Database Migration Notes

Since you mentioned you don't need old data:
1. The new schema is incompatible with old data
2. On first run, the database will be recreated with new schema
3. Rooms 1-8 will be automatically created
4. Any existing visits/patients will need to be cleared

## Next Steps

1. ✅ Complete backend updates
2. ✅ Update frontend types  
3. ⏳ Update frontend components (current step)
4. ⏳ Test the complete system
5. ⏳ Verify real-time updates work correctly
6. ⏳ Test room staff can manage multiple rooms
7. ⏳ Test OPD staff can control room availability

## Testing Checklist (TODO)

- [ ] Backend starts without errors
- [ ] 8 rooms are created on startup
- [ ] Patient registration works with room assignment
- [ ] Token numbers are globally unique
- [ ] Room staff can select and manage any room
- [ ] OPD staff can update room availability
- [ ] WebSocket updates work for clinic display
- [ ] WebSocket updates work for room dashboard
- [ ] Admin reports show room-based data
- [ ] Export functionality works with rooms
- [ ] Multiple room staff can manage same room simultaneously
