# MediFlow Backend (Phase 1)

This FastAPI backend provides the foundations for authentication, user management, and realtime-ready queue operations described in the project overview.

## Features Implemented
- SQLite database with SQLAlchemy models for users, doctors, patients, and visits.
- JWT-based authentication with password hashing (bcrypt) and approval gating for non-admin roles.
- REST endpoints for:
  - User registration/login (`/auth`)
  - Admin approval workflows and doctor summaries (`/admin`)
  - Reception patient intake and doctor queue summaries (`/reception`)
  - Doctor queue management and availability toggles (`/doctor`)
- Initial admin seeding on startup (`admin@clinic.com` / `admin123`).

## Getting Started

### 1. Create a Python Virtual Environment
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 2. Install Dependencies
```bash
pip install --upgrade pip
pip install -r backend/requirements.txt
```

### 3. Configure Environment (optional)
Copy `.env.example` (if you create one) or set environment variables:
```
DATABASE_URL=sqlite:///./mediflow.db
JWT_SECRET_KEY=your-secret
INITIAL_ADMIN_EMAIL=admin@clinic.com
INITIAL_ADMIN_PASSWORD=admin123
```

### 4. Initialize Data (optional)
```bash
python -m backend.app.initial_data
```

### 5. Run the API
```bash
uvicorn backend.app.main:app --reload
```

The service exposes interactive docs at `http://127.0.0.1:8000/docs`.

## Next Steps
- Integrate WebSocket/SSE layer for realtime queue updates.
- Extend reporting endpoints for admin dashboards.
- Harden security (rate limiting, password resets, audit logging).
- Connect the React frontend to these endpoints via React Query.
