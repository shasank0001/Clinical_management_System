from __future__ import annotations

import csv
import io
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import and_, case, func
from sqlalchemy.orm import Session, joinedload
import pandas as pd

from .. import schemas
from ..database import get_db
from ..dependencies import get_current_admin
from ..models import Room, User, UserRole, Visit, VisitStatus

router = APIRouter(prefix="/admin", tags=["admin"])


def _get_period(range_value: schemas.ReportRange) -> tuple[date, date]:
    today = date.today()
    if range_value == schemas.ReportRange.DAILY:
        start = today
    elif range_value == schemas.ReportRange.WEEKLY:
        start = today - timedelta(days=6)
    else:
        start = today.replace(day=1)
    return start, today


def _summaries_for_period(db: Session, start: date, end: date) -> dict[int, schemas.RoomReportSummary]:
    visit_filter = and_(Visit.token_date >= start, Visit.token_date <= end)
    rows = (
        db.query(
            Room.id.label("room_id"),
            Room.room_number,
            func.count(Visit.id).label("total_visits"),
            func.sum(case((Visit.status == VisitStatus.DONE, 1), else_=0)).label("patients_seen"),
            func.sum(case((Visit.status == VisitStatus.NO_SHOW, 1), else_=0)).label("no_shows"),
            func.sum(case((Visit.status == VisitStatus.WAITING, 1), else_=0)).label("waiting"),
            func.sum(case((Visit.status == VisitStatus.CURRENT, 1), else_=0)).label("current"),
        )
        .outerjoin(Visit, and_(Visit.room_id == Room.id, visit_filter))
        .group_by(Room.id, Room.room_number)
        .order_by(Room.room_number.asc())
        .all()
    )

    summaries: dict[int, schemas.RoomReportSummary] = {}
    for row in rows:
        room_id = row.room_id
        summaries[room_id] = schemas.RoomReportSummary(
            room_id=room_id,
            room_number=row.room_number,
            period_start=start,
            period_end=end,
            total_visits=int(row.total_visits or 0),
            patients_seen=int(row.patients_seen or 0),
            no_shows=int(row.no_shows or 0),
            waiting=int(row.waiting or 0),
            current=int(row.current or 0),
        )
    return summaries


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


@router.get("/rooms", response_model=list[schemas.RoomQueueSummary])
def list_rooms(db: Session = Depends(get_db), _: User = Depends(get_current_admin)):
    """Get all rooms and their current status"""
    from ..services.queue import get_queue_snapshot
    return get_queue_snapshot(db)


@router.get("/reports/summary", response_model=list[schemas.RoomReportSummary])
def report_summary(
    range: schemas.ReportRange = Query(default=schemas.ReportRange.DAILY),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Get room-based summary report"""
    start, end = _get_period(range)
    summaries = _summaries_for_period(db, start, end)
    return list(summaries.values())


@router.get("/reports/rooms/{room_id}", response_model=schemas.RoomReportDetail)
def report_room_detail(
    room_id: int,
    range: schemas.ReportRange = Query(default=schemas.ReportRange.DAILY),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Get detailed report for a specific room"""
    start, end = _get_period(range)

    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    visits = (
        db.query(Visit)
        .options(joinedload(Visit.patient))
        .filter(
            Visit.room_id == room_id,
            Visit.token_date >= start,
            Visit.token_date <= end,
        )
        .order_by(Visit.token_date.desc(), Visit.token_number.asc())
        .limit(limit)
        .offset(offset)
        .all()
    )

    summaries = _summaries_for_period(db, start, end)
    summary = summaries.get(room_id)
    if not summary:
        summary = schemas.RoomReportSummary(
            room_id=room_id,
            room_number=room.room_number,
            period_start=start,
            period_end=end,
            total_visits=0,
            patients_seen=0,
            no_shows=0,
            waiting=0,
            current=0,
        )

    return schemas.RoomReportDetail(
        room_id=room.id,
        room_number=room.room_number,
        period_start=start,
        period_end=end,
        visits=[schemas.VisitRead.model_validate(visit) for visit in visits],
        summary=summary,
    )


@router.get("/reports/export")
def export_reports(
    range: schemas.ReportRange = Query(default=schemas.ReportRange.DAILY),
    format: schemas.ExportFormat = Query(default=schemas.ExportFormat.CSV),
    room_id: int = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Export reports in CSV or Excel format"""
    start, end = _get_period(range)
    
    if room_id:
        # Export specific room's detailed report
        room = db.query(Room).filter(Room.id == room_id).first()
        if not room:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

        visits = (
            db.query(Visit)
            .options(joinedload(Visit.patient))
            .filter(
                Visit.room_id == room_id,
                Visit.token_date >= start,
                Visit.token_date <= end,
            )
            .order_by(Visit.token_date.desc(), Visit.token_number.asc())
            .all()
        )
        
        # Prepare data for export
        data = []
        for visit in visits:
            data.append({
                'Date': visit.token_date.strftime('%Y-%m-%d'),
                'Token Number': f"#{visit.token_number:03d}",
                'Room Number': room.room_number,
                'Patient Name': visit.patient.name,
                'Phone': visit.patient.phone,
                'Age': visit.patient.age or '',
                'Address': visit.patient.address or '',
                'Status': visit.status.value.replace('_', ' ').title(),
                'Registered At': visit.registered_at.strftime('%Y-%m-%d %H:%M:%S'),
                'Updated At': visit.updated_at.strftime('%Y-%m-%d %H:%M:%S'),
            })
        
        filename = f"room_{room.room_number}_report_{start}_{end}"
    else:
        # Export summary report for all rooms
        summaries = _summaries_for_period(db, start, end)
        data = []
        for summary in summaries.values():
            data.append({
                'Room Number': summary.room_number,
                'Period Start': summary.period_start.strftime('%Y-%m-%d'),
                'Period End': summary.period_end.strftime('%Y-%m-%d'),
                'Total Visits': summary.total_visits,
                'Patients Seen': summary.patients_seen,
                'No Shows': summary.no_shows,
                'Currently Waiting': summary.waiting,
                'Currently In Progress': summary.current,
            })
        
        filename = f"clinic_summary_{start}_{end}"

    if format == schemas.ExportFormat.CSV:
        # Generate CSV
        output = io.StringIO()
        if data:
            writer = csv.DictWriter(output, fieldnames=data[0].keys())
            writer.writeheader()
            writer.writerows(data)
        
        response_content = output.getvalue()
        media_type = "text/csv"
        filename += ".csv"
    else:
        # Generate Excel
        df = pd.DataFrame(data)
        output = io.BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name='Report')
        
        response_content = output.getvalue()
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename += ".xlsx"

    return Response(
        content=response_content,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/users", response_model=list[schemas.UserRead])
def list_all_users(
    is_active: bool = Query(default=None),
    role: UserRole = Query(default=None),
    is_approved: bool = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """List all users with optional filtering"""
    query = db.query(User)
    
    if is_active is not None:
        query = query.filter(User.is_active == is_active)
    if role is not None:
        query = query.filter(User.role == role)
    if is_approved is not None:
        query = query.filter(User.is_approved == is_approved)
    
    users = query.order_by(User.created_at.desc()).all()
    return [schemas.UserRead.model_validate(user) for user in users]


@router.put("/users/{user_id}", response_model=schemas.UserRead)
def update_user(
    user_id: int,
    user_update: schemas.UserUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Update user details (excluding password)"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    
    if user.role == UserRole.ADMIN and user_update.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="Cannot deactivate admin users"
        )

    # Update user fields
    update_data = user_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(user, field, value)
    
    db.add(user)
    db.commit()
    db.refresh(user)
    return schemas.UserRead.model_validate(user)


@router.put("/rooms/{room_id}", response_model=schemas.RoomQueueSummary)
def update_room(
    room_id: int,
    room_update: schemas.RoomUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Update room availability"""
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    # Update room fields
    update_data = room_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(room, field, value)
    
    db.add(room)
    db.commit()
    db.refresh(room)

    # Return updated summary
    from ..services.queue import build_room_queue_summary
    return build_room_queue_summary(room)


@router.delete("/users/{user_id}")
def deactivate_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Deactivate a user (soft delete)"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    
    if user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="Cannot deactivate admin users"
        )

    user.is_active = False
    db.add(user)
    db.commit()
    return {"message": "User deactivated successfully"}


@router.post("/maintenance/cleanup")
def cleanup_old_data(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    """Clean up old data according to retention policies"""
    from ..config import get_settings
    settings = get_settings()
    
    # Calculate cutoff dates
    visit_cutoff = date.today() - timedelta(days=settings.visit_retention_days)
    
    # Count records that would be deleted
    old_visits = db.query(Visit).filter(Visit.token_date < visit_cutoff).count()
    
    # For now, just return what would be cleaned up (can be extended to actually delete)
    return {
        "message": "Data cleanup analysis completed",
        "retention_policy": {
            "visit_retention_days": settings.visit_retention_days,
            "user_session_retention_days": settings.user_session_retention_days,
            "audit_log_retention_days": settings.audit_log_retention_days,
        },
        "old_records_found": {
            "visits": old_visits,
            "cutoff_date": visit_cutoff.isoformat(),
        },
        "note": "This is a dry run. Implement actual deletion with admin confirmation.",
    }
