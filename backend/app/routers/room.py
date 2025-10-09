from __future__ import annotations

import anyio
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from .. import schemas
from ..database import SessionLocal, get_db
from ..dependencies import get_current_room_staff, get_current_reception
from ..models import Room, User, UserRole, Visit, VisitStatus
from ..security import decode_token
from ..services.queue import (
    broadcast_room_queue,
    broadcast_queue_snapshot,
    build_room_queue_summary,
    ensure_current_patient,
)
from ..services.realtime import room_queue_broadcaster

router = APIRouter(prefix="/room", tags=["room"])


@router.get("/list", response_model=list[schemas.RoomQueueSummary])
def list_all_rooms(db: Session = Depends(get_db), _: User = Depends(get_current_room_staff)):
    """Get status of all rooms for room staff to select from"""
    rooms = db.query(Room).order_by(Room.room_number.asc()).all()
    return [build_room_queue_summary(room) for room in rooms]


@router.get("/{room_id}/queue", response_model=schemas.RoomQueueSummary)
def get_room_queue(
    room_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_room_staff),
):
    """Get queue for a specific room"""
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")
    
    db.refresh(room)
    return build_room_queue_summary(room)


@router.patch("/{room_id}/status", response_model=schemas.RoomQueueSummary)
def update_room_status(
    room_id: int,
    payload: schemas.RoomAvailabilityUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_room_staff),
):
    """Update room availability status (room staff can manage any room)"""
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")
    
    room.is_available = payload.is_available
    db.add(room)
    db.commit()
    db.refresh(room)
    result = build_room_queue_summary(room)
    anyio.from_thread.run(broadcast_queue_snapshot)
    anyio.from_thread.run(broadcast_room_queue, room.id)
    return result


@router.patch("/{room_id}/queue/{visit_id}", response_model=schemas.RoomQueueSummary)
def update_visit_status(
    room_id: int,
    visit_id: int,
    payload: schemas.VisitStatusUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_room_staff),
):
    """Update patient visit status in a room"""
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")
    
    visit = (
        db.query(Visit)
        .filter(Visit.id == visit_id, Visit.room_id == room_id)
        .first()
    )
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found for this room")

    if payload.status not in {VisitStatus.DONE, VisitStatus.NO_SHOW, VisitStatus.CURRENT, VisitStatus.WAITING}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported status change")

    visit.status = payload.status
    db.add(visit)

    ensure_current_patient(db, room_id)
    db.commit()
    db.refresh(room)
    result = build_room_queue_summary(room)
    anyio.from_thread.run(broadcast_queue_snapshot)
    anyio.from_thread.run(broadcast_room_queue, room_id)
    return result


@router.websocket("/ws")
async def room_queue_ws(websocket: WebSocket, room_id: int = Query(...)):
    """WebSocket for real-time room queue updates"""
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=1008)
        return

    try:
        payload = decode_token(token)
    except ValueError:
        await websocket.close(code=1008)
        return

    if payload.role != UserRole.ROOM_STAFF:
        await websocket.close(code=1008)
        return

    db = SessionLocal()
    try:
        user: User | None = db.query(User).filter(User.email == payload.sub).first()
        if not user or not user.is_active or not user.is_approved:
            await websocket.close(code=1008)
            return

        room: Room | None = db.query(Room).filter(Room.id == room_id).first()
        if not room:
            await websocket.close(code=1008)
            return

        await ensure_current_patient(db, room.id)
        db.refresh(room)
        _ = room.visits

        await room_queue_broadcaster.connect(room.id, websocket)
        await broadcast_room_queue(room.id, db)

        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            pass
        except Exception:
            pass
        finally:
            await room_queue_broadcaster.disconnect(room.id, websocket)
    finally:
        db.close()
