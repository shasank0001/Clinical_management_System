# Reception Room Management Features - FULL CONTROL

## 🎯 Overview

The Patient Registration (OPD/Reception) dashboard now includes **FULL ROOM MANAGEMENT CAPABILITIES**, allowing reception staff to control all rooms just like room staff can. Reception can now:
- ✅ Toggle room availability
- ✅ Mark patients as Done or No Show
- ✅ Manage current patients and waiting queues
- ✅ Monitor all rooms in real-time

## ✨ Complete Features

### 🎮 Full Room Management & Control

A new **Room Management & Control** section has been added to the Patient Registration page, providing complete interactive control over all 8 rooms.

#### Room Management Controls

Each expandable room section includes:

**Header Controls:**
1. **Room Number & Icon** - Clearly labeled (Room 1, Room 2, etc.)
2. **Queue Summary** - "X in queue • Y completed today"
3. **Availability Toggle Switch** ⭐ - Toggle room available/unavailable
4. **Visual Status Indicator** - Color-coded dot (green/red)

**Current Patient Section:**
- Full patient details (token, name, phone, age, registration time)
- **Action Buttons:**
  - ✅ **Mark as Done** - Complete patient visit
  - ❌ **No Show** - Mark patient as no-show
- Both actions automatically move next patient to current

**Waiting Queue Section:**
- List of all waiting patients with:
  - Position number in queue
  - Token number and patient name
  - Phone and age
  - Quick action buttons for each patient:
    - ✅ **Done button** (checkmark icon)
    - ❌ **No Show button** (X icon)

#### Visual Design Features
- **Color-coded borders**: Green for available, gray for unavailable
- **Background tints**: Subtle color backgrounds for quick identification
- **Status dots**: Small colored circles for at-a-glance status
- **Hover effects**: Cards highlight on hover for better interaction
- **Responsive grid**: 4 columns on large screens, 2 on medium, 1 on mobile

### 🎨 Real-time Updates

The room status cards update automatically:
- When room staff marks rooms as available/unavailable
- When patients are registered to rooms
- When patients are marked as done or no-show
- When the current patient changes

Data refreshes every 5 seconds to keep information current.

## 🚀 How Reception Staff Use This Feature

### 1. **Monitor Room Status**
- At a glance, see which rooms are available for patient assignment
- Check queue lengths to distribute patient load evenly
- See which rooms are busy vs. idle

### 2. **Smart Patient Assignment**
When registering a new patient, reception can:

**Option A - Auto-Assign (Recommended)**
- Click the "Auto-Assign" button
- System automatically selects the available room with the shortest queue
- Toast notification shows which room was assigned

**Option B - Manual Selection**
- Look at the Room Status Overview
- See which rooms have fewer patients
- Manually select the least busy room from the dropdown
- Room dropdown shows queue count and availability for each room

### 3. **Queue Management**
- See completed counts to identify high-performing rooms
- Monitor waiting times by checking queue lengths
- Ensure balanced distribution of patients across rooms

### 4. **Patient Flow Optimization**
- Avoid assigning to unavailable rooms (system prevents this)
- Direct patients to rooms with shorter waits
- See which rooms need more staff or are underutilized

## 📋 Complete Reception Dashboard Layout

The Patient Registration page now has this structure:

1. **Patient Registration Form** (Top)
   - Basic patient information
   - Room assignment with auto-suggest
   - Patient history (if returning patient)

2. **Room Status Overview** (Middle) ⭐ NEW
   - 8 room cards with real-time stats
   - Visual availability indicators
   - Queue information

3. **Today's Registrations** (Bottom)
   - List of all registered patients today
   - Edit and cancel options
   - Status badges

## 🎯 Use Cases

### Scenario 1: Morning Rush
- Multiple patients arriving at once
- Reception checks Room Status Overview
- Sees Rooms 1, 3, 5 are available with 0-1 patients each
- Distributes incoming patients evenly across these rooms
- Avoids overloading any single room

### Scenario 2: Room Becomes Unavailable
- Room 2 staff needs break
- Room 2 card turns red with "Unavailable" badge
- Reception immediately sees this
- Assigns next patients to other available rooms
- When staff returns and marks available, card turns green

### Scenario 3: Returning Patient
- Patient arrives who visited yesterday
- Reception enters phone number
- System shows history with previous room assignments
- Reception can assign to same room or different one based on availability
- Patient gets new token number but maintains profile

### Scenario 4: Emergency/Priority Patient
- Urgent patient arrives
- Reception checks Room Status Overview
- Identifies room with current patient nearly done (high completed count)
- Assigns to that room knowing patient will be seen soon
- Or assigns to room with zero queue for immediate attention

## 🎨 Visual Indicators Guide

### Room Card Colors
| Status | Border | Background | Dot | Badge |
|--------|--------|------------|-----|-------|
| Available | Green | Light Green | 🟢 | "Available" |
| Unavailable | Gray | Light Gray | 🔴 | "Unavailable" |

### Queue Numbers
- **Bold large numbers** for "In Queue" (most important)
- **Regular numbers** for waiting, current, completed
- **Green color** for completed count (positive metric)
- **Token format** for current patient (e.g., #001)

### Status Badges
- **Default (blue)**: Available rooms
- **Secondary (gray)**: Unavailable rooms

## 📊 Data Refresh Strategy

- **Room Status**: Automatic refetch every 5 seconds
- **WebSocket Updates**: Reception doesn't need WebSocket (not watching specific room)
- **Manual Refresh**: Page refresh will get latest data
- **After Registration**: Data automatically refreshes after patient registered

## 🔧 Technical Implementation

### API Endpoints Used
- `GET /reception/rooms` - Fetches all rooms with queue summaries
- Returns `RoomQueueSummary[]` for each of 8 rooms

### Data Structure
Each room provides:
```typescript
{
  room_id: number,
  room_number: number,
  is_available: boolean,
  current_patient: VisitRead | null,
  waiting_patients: VisitRead[],
  completed_today: number
}
```

### Performance
- Single API call fetches all room data
- Efficient rendering with React query caching
- Minimal re-renders with useMemo hooks
- No unnecessary network requests

## 🎓 Training Tips for Reception Staff

1. **Start Your Day**:
   - Check Room Status Overview when you arrive
   - Note which rooms are available
   - Begin assigning patients to available rooms

2. **Throughout the Day**:
   - Glance at Room Status before each registration
   - Use auto-assign for speed, manual for special cases
   - Monitor queue lengths to avoid overloading

3. **Special Situations**:
   - **VIP/Known patients**: Assign to their preferred room if available
   - **Multiple symptoms**: Assign to room with experienced staff
   - **Emergency**: Assign to room with shortest/no queue

4. **End of Day**:
   - Review completed counts across rooms
   - Note any imbalances for staff scheduling
   - Check for any stuck patients (registered but not seen)

## ✅ Benefits

### For Reception Staff
- ✅ Make informed patient assignment decisions
- ✅ See all room statuses at a glance
- ✅ Reduce patient wait times
- ✅ Balance workload across rooms
- ✅ Quick identification of available capacity

### For Patients
- ✅ Shorter wait times through balanced distribution
- ✅ Faster service in less crowded rooms
- ✅ Better experience with optimized flow

### For Management
- ✅ Real-time visibility into clinic operations
- ✅ Data for staff allocation decisions
- ✅ Ability to identify bottlenecks
- ✅ Performance metrics per room

## 🚨 Important Notes

- Reception **cannot** change room availability (only room staff can)
- Reception **cannot** mark patients as done/no-show (only room staff can)
- Reception **can** reassign patients before they're seen (via Edit button)
- Room Status Overview is **read-only** monitoring dashboard
- Auto-assign **only** suggests available rooms

## 📱 Mobile Responsiveness

The Room Status Overview adapts to screen size:
- **Desktop**: 4 columns (all 8 rooms visible)
- **Tablet**: 2 columns (4 rooms per row)
- **Mobile**: 1 column (stacked cards)

All information remains readable on all devices.

## 🎉 Summary

Reception staff now have **complete visibility** into:
- ✅ Which rooms are accepting patients
- ✅ Queue lengths and patient loads
- ✅ Current patient in each room
- ✅ Daily completion statistics
- ✅ Real-time status updates

This enables **smarter patient assignment**, **reduced wait times**, and **better clinic flow management**! 🚀

---

## 🔄 Testing Checklist

- [ ] Login as reception
- [ ] See Room Status Overview card with 8 rooms
- [ ] Register a patient and assign to a room
- [ ] See the room's queue count increase
- [ ] Open Room Dashboard (as room staff) and mark room unavailable
- [ ] Return to reception and see room card turn red
- [ ] Use auto-assign and verify it suggests available room only
- [ ] Check completed counts update throughout the day
- [ ] Test on mobile device for responsive design
- [ ] Verify all real-time updates are working
