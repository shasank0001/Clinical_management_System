from __future__ import annotations

from datetime import date

import anyio
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..dependencies import get_current_reception
from ..models import Patient, Room, User, Visit, VisitStatus
from ..services.queue import (
    broadcast_room_queue,
    broadcast_queue_snapshot,
    ensure_current_patient,
    generate_next_token,
    get_queue_snapshot,
    select_room_with_shortest_queue,
)

router = APIRouter(prefix="/reception", tags=["reception"])


@router.get("/rooms", response_model=list[schemas.RoomQueueSummary])
def list_rooms(db: Session = Depends(get_db), _: User = Depends(get_current_reception)):
    """Get all rooms for patient registration"""
    return get_queue_snapshot(db)


@router.patch("/rooms/{room_id}/status", response_model=schemas.RoomQueueSummary)
def update_room_availability(
    room_id: int,
    payload: schemas.RoomAvailabilityUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_reception),
):
    """Allow OPD staff to update room availability"""
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")
    
    room.is_available = payload.is_available
    db.add(room)
    db.commit()
    db.refresh(room)
    
    from ..services.queue import build_room_queue_summary
    result = build_room_queue_summary(room)
    anyio.from_thread.run(broadcast_queue_snapshot)
    anyio.from_thread.run(broadcast_room_queue, room.id)
    return result


@router.post("/patients", response_model=schemas.VisitRegistrationResponse, status_code=status.HTTP_201_CREATED)
def register_patient(
    payload: schemas.PatientCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_reception),
):
    normalized_phone = payload.phone.strip()
    existing_patient = db.query(Patient).filter(Patient.phone == normalized_phone).first()
    is_existing_patient = existing_patient is not None

    if existing_patient:
        patient = existing_patient
        patient.name = payload.name
        patient.age = payload.age
        patient.address = payload.address
        db.add(patient)
    else:
        patient = Patient(
            name=payload.name,
            phone=normalized_phone,
            age=payload.age,
            address=payload.address,
        )
        db.add(patient)
        db.flush()

    room: Room | None = None
    if payload.room_id:
        room = db.query(Room).filter(Room.id == payload.room_id).first()
        if not room:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")
    else:
        room = select_room_with_shortest_queue(db)
        if not room:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No available rooms")

    if not room.is_available:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected room is unavailable")

    token_number = generate_next_token(db)

    has_current = (
        db.query(Visit)
        .filter(Visit.room_id == room.id, Visit.status == VisitStatus.CURRENT)
        .first()
    )
    status_to_assign = VisitStatus.CURRENT if not has_current else VisitStatus.WAITING

    visit = Visit(
        room_id=room.id,
        patient_id=patient.id,
        status=status_to_assign,
        token_number=token_number,
    )
    db.add(visit)
    db.flush()
    ensure_current_patient(db, room.id)
    db.commit()
    db.refresh(visit)
    db.refresh(patient)
    recent_visits = (
        db.query(Visit)
        .filter(Visit.patient_id == patient.id)
        .order_by(Visit.registered_at.desc())
        .limit(5)
        .all()
    )
    anyio.from_thread.run(broadcast_queue_snapshot)
    anyio.from_thread.run(broadcast_room_queue, room.id)
    return schemas.VisitRegistrationResponse(
        visit=schemas.VisitRead.model_validate(visit),
        is_existing_patient=is_existing_patient,
        recent_visits=[schemas.VisitRead.model_validate(item) for item in recent_visits],
    )


@router.get("/patients/history", response_model=schemas.PatientHistoryResponse)
def patient_history(
    phone: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_reception),
):
    normalized_phone = phone.strip()
    if not normalized_phone:
        return schemas.PatientHistoryResponse(patient=None, recent_visits=[])

    patient = db.query(Patient).filter(Patient.phone == normalized_phone).first()
    if not patient:
        return schemas.PatientHistoryResponse(patient=None, recent_visits=[])

    visits = (
        db.query(Visit)
        .filter(Visit.patient_id == patient.id)
        .order_by(Visit.registered_at.desc())
        .limit(5)
        .all()
    )
    return schemas.PatientHistoryResponse(
        patient=schemas.PatientRead.model_validate(patient),
        recent_visits=[schemas.VisitRead.model_validate(visit) for visit in visits],
    )


@router.patch("/visits/{visit_id}", response_model=schemas.VisitRead)
def edit_visit(
    visit_id: int,
    payload: schemas.VisitEditRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_reception),
):
    visit = (
        db.query(Visit)
        .filter(Visit.id == visit_id, Visit.token_date == date.today())
        .first()
    )
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found")
    if visit.status in {VisitStatus.DONE, VisitStatus.NO_SHOW}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Completed visits cannot be edited")

    original_room_id = visit.room_id
    patient = visit.patient
    target_patient = patient

    if payload.phone is not None:
        normalized_phone = payload.phone.strip()
        if normalized_phone:
            if normalized_phone != patient.phone:
                other_patient = (
                    db.query(Patient)
                    .filter(Patient.phone == normalized_phone)
                    .first()
                )
                if other_patient and other_patient.id != patient.id:
                    target_patient = other_patient
                    visit.patient_id = other_patient.id
                else:
                    target_patient.phone = normalized_phone
            else:
                target_patient.phone = normalized_phone

    if payload.name is not None:
        target_patient.name = payload.name.strip() or target_patient.name
    if payload.age is not None:
        target_patient.age = payload.age
    if payload.address is not None:
        target_patient.address = payload.address.strip() or None

    db.add(target_patient)

    reassigned_room_id = None
    if payload.room_id is not None and payload.room_id != visit.room_id:
        new_room = db.query(Room).filter(Room.id == payload.room_id).first()
        if not new_room:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")
        if not new_room.is_available:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Room unavailable")

        visit.room_id = new_room.id
        # Keep the same global token number - no need to regenerate
        visit.token_date = date.today()
        has_current = (
            db.query(Visit)
            .filter(
                Visit.room_id == new_room.id,
                Visit.token_date == date.today(),
                Visit.status == VisitStatus.CURRENT,
            )
            .first()
        )
        visit.status = VisitStatus.CURRENT if not has_current else VisitStatus.WAITING
        reassigned_room_id = new_room.id

    db.add(visit)
    db.flush()

    if reassigned_room_id is not None:
        ensure_current_patient(db, original_room_id)
        ensure_current_patient(db, reassigned_room_id)
    else:
        ensure_current_patient(db, visit.room_id)

    db.commit()
    db.refresh(visit)

    anyio.from_thread.run(broadcast_queue_snapshot)
    anyio.from_thread.run(broadcast_room_queue, visit.room_id)
    if reassigned_room_id is not None:
        anyio.from_thread.run(broadcast_room_queue, original_room_id)

    return schemas.VisitRead.model_validate(visit)


@router.delete("/visits/{visit_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_visit(
    visit_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_reception),
):
    visit = (
        db.query(Visit)
        .filter(Visit.id == visit_id, Visit.token_date == date.today())
        .first()
    )
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found")
    if visit.status in {VisitStatus.DONE, VisitStatus.NO_SHOW}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Completed visits cannot be cancelled")

    room_id = visit.room_id
    db.delete(visit)
    db.flush()
    ensure_current_patient(db, room_id)
    db.commit()

    anyio.from_thread.run(broadcast_queue_snapshot)
    anyio.from_thread.run(broadcast_room_queue, room_id)

    return Response(status_code=status.HTTP_204_NO_CONTENT)
