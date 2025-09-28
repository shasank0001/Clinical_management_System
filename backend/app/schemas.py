from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field

from .models import UserRole, VisitStatus


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: str
    role: UserRole


class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    role: UserRole
    is_active: bool
    is_approved: bool


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str
    role: UserRole
    specialty: Optional[str] = None


class UserRead(UserBase):
    id: int

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class PatientCreate(BaseModel):
    name: str
    phone: str
    age: Optional[int] = None
    address: Optional[str] = None
    doctor_id: Optional[int] = Field(default=None, description="Doctor profile ID")


class PatientRead(BaseModel):
    id: int
    name: str
    phone: str
    age: Optional[int]
    address: Optional[str]

    class Config:
        from_attributes = True


class VisitRead(BaseModel):
    id: int
    doctor_id: int
    patient: PatientRead
    status: VisitStatus
    token_number: int
    token_date: date
    registered_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class VisitStatusUpdate(BaseModel):
    status: VisitStatus


class DoctorAvailabilityUpdate(BaseModel):
    is_available: bool


class DoctorQueueSummary(BaseModel):
    doctor_id: int
    doctor_name: str
    specialty: Optional[str]
    is_available: bool
    current_patient: Optional[VisitRead] = None
    waiting_patients: list[VisitRead]
    completed_today: int


class ApprovalResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    is_approved: bool

    class Config:
        from_attributes = True
