from __future__ import annotations

from datetime import date
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..models import DoctorProfile, Visit, VisitStatus


def generate_next_token(db: Session, doctor_id: int) -> int:
    today = date.today()
    latest_token: Optional[int] = (
        db.query(func.max(Visit.token_number))
        .filter(Visit.doctor_id == doctor_id, Visit.token_date == today)
        .scalar()
    )
    return (latest_token or 0) + 1


def select_doctor_with_shortest_queue(db: Session) -> Optional[DoctorProfile]:
    available_doctors = (
        db.query(DoctorProfile)
        .filter(DoctorProfile.is_available.is_(True))
        .all()
    )
    if not available_doctors:
        return None

    def waiting_count(doctor: DoctorProfile) -> int:
        return (
            db.query(Visit)
            .filter(
                Visit.doctor_id == doctor.id,
                Visit.status.in_([VisitStatus.WAITING, VisitStatus.CURRENT]),
            )
            .count()
        )

    return min(available_doctors, key=waiting_count)
