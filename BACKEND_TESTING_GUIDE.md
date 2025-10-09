# Quick Start - Testing the Backend

## Prerequisites
- Python 3.8+
- Required packages (install with `pip install -r requirements.txt`)

---

## Step 1: Clean Start (Recommended)

Since the database schema has changed completely, start fresh:

```bash
# Navigate to project root
cd /home/shasank/shasank/Web-projects/clinical_management

# Remove old database (if exists)
rm -f mediflow.db

# Navigate to backend
cd backend
```

---

## Step 2: Install Dependencies (if needed)

```bash
pip install -r requirements.txt
```

---

## Step 3: Start the Backend

```bash
python -m uvicorn app.main:app --reload
```

**Expected Output:**
```
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
INFO:     Started reloader process
INFO:     Started server process
INFO:     Application startup complete.
```

---

## Step 4: Verify Rooms Created

Check the database or test the API:

```bash
# In a new terminal
curl http://localhost:8000/queue/status
```

**Expected Response:**
```json
[
  {
    "room_id": 1,
    "room_number": 1,
    "is_available": true,
    "current_patient": null,
    "waiting_patients": [],
    "completed_today": 0
  },
  {
    "room_id": 2,
    "room_number": 2,
    "is_available": true,
    "current_patient": null,
    "waiting_patients": [],
    "completed_today": 0
  },
  // ... rooms 3-8
]
```

---

## Step 5: Test Admin Login

The system creates a default admin account on startup.

**Default Credentials:**
- Email: `admin@clinic.com` (check your `.env` file or `config.py`)
- Password: `admin123` (check your `.env` file or `config.py`)

```bash
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@clinic.com","password":"admin123"}'
```

**Expected Response:**
```json
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "token_type": "bearer"
}
```

Save this token for subsequent requests!

---

## Step 6: Register a Room Staff User

```bash
# Replace with your desired credentials
curl -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "staff1@clinic.com",
    "password": "password123",
    "full_name": "John Doe",
    "role": "room_staff"
  }'
```

**Expected Response:**
```json
{
  "id": 2,
  "email": "staff1@clinic.com",
  "full_name": "John Doe",
  "role": "room_staff",
  "is_active": true,
  "is_approved": false
}
```

**Note:** `is_approved` is `false` - admin must approve!

---

## Step 7: Approve the Room Staff (as Admin)

```bash
# Replace {TOKEN} with the admin token from Step 5
# Replace {USER_ID} with the user ID from Step 6 (likely 2)
curl -X POST http://localhost:8000/admin/users/2/approve \
  -H "Authorization: Bearer {TOKEN}"
```

**Expected Response:**
```json
{
  "id": 2,
  "email": "staff1@clinic.com",
  "full_name": "John Doe",
  "role": "room_staff",
  "is_approved": true
}
```

---

## Step 8: Test Room Staff Login

```bash
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"staff1@clinic.com","password":"password123"}'
```

Save this new token!

---

## Step 9: Room Staff Lists Available Rooms

```bash
# Replace {STAFF_TOKEN} with room staff token
curl http://localhost:8000/room/list \
  -H "Authorization: Bearer {STAFF_TOKEN}"
```

**Expected:** List of all 8 rooms

---

## Step 10: Register a Reception User

```bash
curl -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "reception@clinic.com",
    "password": "password123",
    "full_name": "Jane Smith",
    "role": "reception"
  }'
```

---

## Step 11: Approve Reception User (as Admin)

```bash
curl -X POST http://localhost:8000/admin/users/3/approve \
  -H "Authorization: Bearer {ADMIN_TOKEN}"
```

---

## Step 12: Register a Patient (as Reception)

First, login as reception:
```bash
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"reception@clinic.com","password":"password123"}'
```

Then register a patient:
```bash
# Replace {RECEPTION_TOKEN} with reception token
curl -X POST http://localhost:8000/reception/patients \
  -H "Authorization: Bearer {RECEPTION_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Patient One",
    "phone": "1234567890",
    "age": 30,
    "address": "123 Main St",
    "room_id": 1
  }'
```

**Expected Response:**
```json
{
  "visit": {
    "id": 1,
    "room_id": 1,
    "patient": {
      "id": 1,
      "name": "Patient One",
      "phone": "1234567890",
      "age": 30,
      "address": "123 Main St"
    },
    "status": "current",
    "token_number": 1,
    "token_date": "2025-10-06",
    "registered_at": "2025-10-06T...",
    "updated_at": "2025-10-06T..."
  },
  "is_existing_patient": false,
  "recent_visits": [...]
}
```

**Notice:** Token number is 1 (globally unique!)

---

## Step 13: Check Queue Status

```bash
curl http://localhost:8000/queue/status
```

**Expected:** Room 1 should now have current_patient with token #001

---

## Step 14: Room Staff Gets Room Queue

```bash
# Get queue for Room 1
curl http://localhost:8000/room/1/queue \
  -H "Authorization: Bearer {STAFF_TOKEN}"
```

**Expected:** Queue showing patient in room 1

---

## Step 15: Update Visit Status

```bash
# Mark patient as done
curl -X PATCH http://localhost:8000/room/1/queue/1 \
  -H "Authorization: Bearer {STAFF_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"status": "done"}'
```

**Expected:** Visit status updated, next patient moves to current

---

## Step 16: Test Room Availability Toggle

```bash
# Make room 1 unavailable
curl -X PATCH http://localhost:8000/room/1/status \
  -H "Authorization: Bearer {STAFF_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"is_available": false}'
```

**Expected:** Room 1 is_available becomes false

---

## Step 17: Test Admin Reports

```bash
# Get daily summary
curl http://localhost:8000/admin/reports/summary?range=daily \
  -H "Authorization: Bearer {ADMIN_TOKEN}"
```

**Expected:** Summary showing room 1 has 1 completed visit

---

## Step 18: Test CSV Export

```bash
# Export to CSV
curl http://localhost:8000/admin/reports/export?range=daily&format=csv \
  -H "Authorization: Bearer {ADMIN_TOKEN}" \
  --output report.csv

# Check the file
cat report.csv
```

---

## ✅ Success Criteria

If all steps pass, your backend is working correctly:

- ✅ 8 rooms created automatically
- ✅ Admin can login and approve users
- ✅ Room staff can list and manage rooms
- ✅ Reception can register patients to rooms
- ✅ Token numbers are globally unique
- ✅ Queue updates work correctly
- ✅ Reports show room-based data
- ✅ Exports work (CSV/Excel)

---

## 🐛 Troubleshooting

### Error: "Could not validate credentials"
- Token might have expired (30 min default)
- Re-login to get a new token

### Error: "User approval pending"
- User hasn't been approved by admin yet
- Use Step 7 to approve the user

### Error: "Room not found"
- Rooms might not have been created
- Restart the backend to trigger room creation

### Database Issues
- Delete `mediflow.db` and restart
- Check Python version (3.8+ required)
- Verify all dependencies installed

---

## 🎉 Next Steps

Once backend tests pass:
1. Start updating frontend components (use `FRONTEND_UPDATE_GUIDE.md`)
2. Test WebSocket connections
3. Test real-time clinic display
4. Deploy to production

---

**Backend is fully functional and ready for frontend integration!**
