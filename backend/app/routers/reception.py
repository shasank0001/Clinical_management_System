from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..dependencies import get_current_reception
from ..models import DoctorProfile, Patient, User, UserRole, Visit, VisitStatus
from ..services.queue import generate_next_token, select_doctor_with_shortest_queue

router = APIRouter(prefix="/reception", tags=["reception"])


@router.get("/doctors", response_model=list[schemas.DoctorQueueSummary])
def list_doctors(db: Session = Depends(get_db), _: User = Depends(get_current_reception)):
    doctors = (
        db.query(DoctorProfile)
        .join(User, DoctorProfile.user_id == User.id)
        .filter(User.role == UserRole.DOCTOR, User.is_active.is_(True), User.is_approved.is_(True))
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


@router.post("/patients", response_model=schemas.VisitRead, status_code=status.HTTP_201_CREATED)
def register_patient(
    payload: schemas.PatientCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_reception),
):
    patient = db.query(Patient).filter(Patient.phone == payload.phone).first()
    if not patient:
        patient = Patient(
            name=payload.name,
            phone=payload.phone,
            age=payload.age,
            address=payload.address,
        )
        db.add(patient)
        db.flush()
    else:
        patient.name = payload.name
        patient.age = payload.age
        patient.address = payload.address
        db.add(patient)

    doctor_profile: DoctorProfile | None = None
    if payload.doctor_id:
        doctor_profile = db.query(DoctorProfile).filter(DoctorProfile.id == payload.doctor_id).first()
        if not doctor_profile:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found")
        if not doctor_profile.user.is_approved:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Doctor not approved")
    else:
        doctor_profile = select_doctor_with_shortest_queue(db)
        if not doctor_profile:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No available doctors")

    if not doctor_profile.is_available:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected doctor is unavailable")

    token_number = generate_next_token(db, doctor_profile.id)

    has_current = (
        db.query(Visit)
        .filter(Visit.doctor_id == doctor_profile.id, Visit.status == VisitStatus.CURRENT)
        .first()
    )
    status_to_assign = VisitStatus.CURRENT if not has_current else VisitStatus.WAITING

    visit = Visit(
        doctor_id=doctor_profile.id,
        patient_id=patient.id,
        status=status_to_assign,
        token_number=token_number,
    )
    db.add(visit)
    db.commit()
    db.refresh(visit)
    db.refresh(patient)
    return schemas.VisitRead.model_validate(visit)
