from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..dependencies import get_current_admin
from ..models import DoctorProfile, User, UserRole, VisitStatus

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users/pending", response_model=list[schemas.ApprovalResponse])
def list_pending_users(db: Session = Depends(get_db), _: User = Depends(get_current_admin)):
    pending_users = (
        db.query(User)
        .filter(User.role != UserRole.ADMIN, User.is_approved.is_(False), User.is_active.is_(True))
        .all()
    )
    return [schemas.ApprovalResponse.model_validate(user) for user in pending_users]


@router.post("/users/{user_id}/approve", response_model=schemas.ApprovalResponse)
def approve_user(user_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.role == UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot modify admin approval")

    user.is_approved = True
    db.add(user)
    db.commit()
    db.refresh(user)
    return schemas.ApprovalResponse.model_validate(user)


@router.get("/doctors", response_model=list[schemas.DoctorQueueSummary])
def list_doctors(db: Session = Depends(get_db), _: User = Depends(get_current_admin)):
    doctors = (
        db.query(DoctorProfile)
        .join(User, DoctorProfile.user_id == User.id)
        .filter(User.is_active.is_(True))
        .all()
    )
    summaries: list[schemas.DoctorQueueSummary] = []
    for doctor in doctors:
        waiting = [visit for visit in doctor.visits if visit.status in (VisitStatus.WAITING, VisitStatus.CURRENT)]
        current_visit = next((visit for visit in doctor.visits if visit.status == VisitStatus.CURRENT), None)
        completed_today = len([visit for visit in doctor.visits if visit.status == VisitStatus.DONE])
        summaries.append(
            schemas.DoctorQueueSummary(
                doctor_id=doctor.id,
                doctor_name=doctor.user.full_name,
                specialty=doctor.specialty,
                is_available=doctor.is_available,
                current_patient=current_visit,
                waiting_patients=waiting,
                completed_today=completed_today,
            )
        )
    return summaries
