from __future__ import annotations

import enum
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
    room_id: Optional[int] = Field(default=None, description="Room ID (1-8)")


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
    room_id: int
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


class RoomAvailabilityUpdate(BaseModel):
    is_available: bool


class RoomQueueSummary(BaseModel):
    room_id: int
    room_number: int
    is_available: bool
    current_patient: Optional[VisitRead] = None
    waiting_patients: list[VisitRead]
    completed_today: int


class VisitEditRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    age: Optional[int] = None
    address: Optional[str] = None
    room_id: Optional[int] = Field(default=None, description="Room ID (1-8)")


class PatientHistoryResponse(BaseModel):
    patient: Optional[PatientRead]
    recent_visits: list[VisitRead]


class VisitRegistrationResponse(BaseModel):
    visit: VisitRead
    is_existing_patient: bool
    recent_visits: list[VisitRead]


class ApprovalResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    is_approved: bool

    class Config:
        from_attributes = True


class ReportRange(str, enum.Enum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"


class RoomReportSummary(BaseModel):
    room_id: int
    room_number: int
    period_start: date
    period_end: date
    total_visits: int
    patients_seen: int
    no_shows: int
    waiting: int
    current: int


class RoomReportDetail(BaseModel):
    room_id: int
    room_number: int
    period_start: date
    period_end: date
    visits: list[VisitRead]
    summary: RoomReportSummary


class ExportFormat(str, enum.Enum):
    CSV = "csv"
    EXCEL = "excel"


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    is_active: Optional[bool] = None
    is_approved: Optional[bool] = None


class RoomUpdate(BaseModel):
    is_available: Optional[bool] = None


class ReportExportRequest(BaseModel):
    range: ReportRange
    format: ExportFormat
    room_id: Optional[int] = None
