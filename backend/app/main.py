from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import schemas
from .config import get_settings
from .database import Base, SessionLocal, engine, get_db
from .dependencies import get_current_admin
from .models import Room, User, UserRole
from .routers import admin, auth, queue, reception, room
from .security import get_password_hash

settings = get_settings()

Base.metadata.create_all(bind=engine)

app = FastAPI(title=settings.app_name, debug=settings.debug)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(reception.router)
app.include_router(room.router)
app.include_router(queue.router)


@app.on_event("startup")
def create_initial_data():
    db = SessionLocal()
    try:
        seed_initial_admin(db)
        seed_rooms(db)
    finally:
        db.close()


def seed_initial_admin(db: Session):
    admin_user = db.query(User).filter(User.email == settings.initial_admin_email).first()
    if not admin_user:
        admin_user = User(
            email=settings.initial_admin_email,
            full_name="Clinic Admin",
            hashed_password=get_password_hash(settings.initial_admin_password),
            role=UserRole.ADMIN,
            is_active=True,
            is_approved=True,
        )
        db.add(admin_user)
        db.commit()


def seed_rooms(db: Session):
    """Create 8 fixed rooms if they don't exist"""
    for room_number in range(1, 9):
        existing_room = db.query(Room).filter(Room.room_number == room_number).first()
        if not existing_room:
            room = Room(room_number=room_number, is_available=True)
            db.add(room)
    db.commit()


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/admin/users", response_model=list[schemas.UserRead])
def list_users(db: Session = Depends(get_db), _: User = Depends(get_current_admin)):
    return [schemas.UserRead.model_validate(user) for user in db.query(User).all()]
