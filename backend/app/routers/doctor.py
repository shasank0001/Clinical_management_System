from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..dependencies import get_current_doctor
from ..models import DoctorProfile, Visit, VisitStatus

router = APIRouter(prefix="/doctor", tags=["doctor"])


def build_queue_summary(doctor: DoctorProfile) -> schemas.DoctorQueueSummary:
    waiting = [visit for visit in doctor.visits if visit.status == VisitStatus.WAITING]
    current_visit = next((visit for visit in doctor.visits if visit.status == VisitStatus.CURRENT), None)
    completed_today = len([visit for visit in doctor.visits if visit.status == VisitStatus.DONE])
    return schemas.DoctorQueueSummary(
        doctor_id=doctor.id,
        doctor_name=doctor.user.full_name,
        specialty=doctor.specialty,
        is_available=doctor.is_available,
        current_patient=current_visit,
        waiting_patients=waiting,
        completed_today=completed_today,
    )


@router.get("/me/queue", response_model=schemas.DoctorQueueSummary)
def get_my_queue(
    doctor_profile: DoctorProfile = Depends(get_current_doctor),
    db: Session = Depends(get_db),
):
    db.refresh(doctor_profile)
    return build_queue_summary(doctor_profile)


@router.patch("/me/status", response_model=schemas.DoctorQueueSummary)
def update_availability(
    payload: schemas.DoctorAvailabilityUpdate,
    doctor_profile: DoctorProfile = Depends(get_current_doctor),
    db: Session = Depends(get_db),
):
    doctor_profile.is_available = payload.is_available
    db.add(doctor_profile)
    db.commit()
    db.refresh(doctor_profile)
    return build_queue_summary(doctor_profile)


@router.patch("/me/queue/{visit_id}", response_model=schemas.DoctorQueueSummary)
def update_visit_status(
    visit_id: int,
    payload: schemas.VisitStatusUpdate,
    doctor_profile: DoctorProfile = Depends(get_current_doctor),
    db: Session = Depends(get_db),
):
    visit = (
        db.query(Visit)
        .filter(Visit.id == visit_id, Visit.doctor_id == doctor_profile.id)
        .first()
    )
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found for doctor")

    if payload.status not in {VisitStatus.DONE, VisitStatus.NO_SHOW, VisitStatus.CURRENT, VisitStatus.WAITING}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported status change")

    visit.status = payload.status
    db.add(visit)

    if payload.status in {VisitStatus.DONE, VisitStatus.NO_SHOW}:
        next_waiting = (
            db.query(Visit)
            .filter(
                Visit.doctor_id == doctor_profile.id,
                Visit.status == VisitStatus.WAITING,
            )
            .order_by(Visit.token_number.asc())
            .first()
        )
        if next_waiting:
            next_waiting.status = VisitStatus.CURRENT
            db.add(next_waiting)

    db.commit()
    db.refresh(doctor_profile)
    return build_queue_summary(doctor_profile)
