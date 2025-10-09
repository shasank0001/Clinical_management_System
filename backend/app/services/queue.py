from __future__ import annotations

from datetime import date
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import SessionLocal
from .realtime import room_queue_broadcaster, queue_broadcaster

from .. import schemas
from ..models import Room, Visit, VisitStatus


def ensure_current_patient(db: Session, room_id: int) -> Optional[Visit]:
    today = date.today()
    current_visit = (
        db.query(Visit)
        .filter(
            Visit.room_id == room_id,
            Visit.token_date == today,
            Visit.status == VisitStatus.CURRENT,
        )
        .first()
    )
    if current_visit:
        return current_visit

    next_waiting = (
        db.query(Visit)
        .filter(
            Visit.room_id == room_id,
            Visit.token_date == today,
            Visit.status == VisitStatus.WAITING,
        )
        .order_by(Visit.token_number.asc())
        .first()
    )
    if next_waiting:
        next_waiting.status = VisitStatus.CURRENT
        db.add(next_waiting)
        return next_waiting
    return None


def generate_next_token(db: Session) -> int:
    """Generate globally unique token number for today"""
    today = date.today()
    latest_token: Optional[int] = (
        db.query(func.max(Visit.token_number))
        .filter(Visit.token_date == today)
        .scalar()
    )
    return (latest_token or 0) + 1


def select_room_with_shortest_queue(db: Session) -> Optional[Room]:
    """Select room with shortest queue from available rooms"""
    available_rooms = (
        db.query(Room)
        .filter(Room.is_available.is_(True))
        .all()
    )
    if not available_rooms:
        return None

    def waiting_count(room: Room) -> int:
        return (
            db.query(Visit)
            .filter(
                Visit.room_id == room.id,
                Visit.status.in_([VisitStatus.WAITING, VisitStatus.CURRENT]),
            )
            .count()
        )

    return min(available_rooms, key=waiting_count)


def build_room_queue_summary(room: Room) -> schemas.RoomQueueSummary:
    today = date.today()
    todays_visits = [visit for visit in room.visits if visit.token_date == today]
    waiting = [visit for visit in todays_visits if visit.status == VisitStatus.WAITING]
    current_visit = next((visit for visit in todays_visits if visit.status == VisitStatus.CURRENT), None)
    completed_today = len([visit for visit in todays_visits if visit.status == VisitStatus.DONE])
    return schemas.RoomQueueSummary(
        room_id=room.id,
        room_number=room.room_number,
        is_available=room.is_available,
        current_patient=current_visit,
        waiting_patients=waiting,
        completed_today=completed_today,
    )


def get_queue_snapshot(db: Session) -> list[schemas.RoomQueueSummary]:
    """Get queue summary for all rooms"""
    rooms = db.query(Room).order_by(Room.room_number.asc()).all()
    return [build_room_queue_summary(room) for room in rooms]


async def broadcast_queue_snapshot(db: Session | None = None) -> None:
    close_session = False
    if db is None:
        db = SessionLocal()
        close_session = True
    try:
        snapshot = [summary.model_dump(mode="json") for summary in get_queue_snapshot(db)]
        await queue_broadcaster.broadcast({"type": "queue.update", "summaries": snapshot})
    finally:
        if close_session:
            db.close()


async def broadcast_room_queue(room_id: int, db: Session | None = None) -> None:
    close_session = False
    if db is None:
        db = SessionLocal()
        close_session = True
    try:
        room = db.query(Room).filter(Room.id == room_id).first()
        if not room:
            return
        db.refresh(room)
        # ensure visits are loaded for summary
        _ = room.visits  # lazy load
        summary = build_room_queue_summary(room)
        await room_queue_broadcaster.broadcast(
            room_id,
            {"type": "room.queue", "summary": summary.model_dump(mode="json")},
        )
    finally:
        if close_session:
            db.close()
