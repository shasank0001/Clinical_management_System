from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import DoctorProfile, User, UserRole
from .schemas import TokenPayload
from .security import decode_token


def get_token_exception() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_approval_exception() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="User approval pending",
    )


def get_role_exception() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Insufficient permissions",
    )


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    try:
        payload: TokenPayload = decode_token(token)
    except ValueError as exc:  # pragma: no cover - runtime check
        raise get_token_exception() from exc

    user = db.query(User).filter(User.email == payload.sub).first()
    if not user:
        raise get_token_exception()
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user")
    return user


def get_current_active_user(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN and not current_user.is_approved:
        raise get_approval_exception()
    return current_user


def require_role(required_role: UserRole):
    def role_checker(current_user: User = Depends(get_current_active_user)) -> User:
        if current_user.role != required_role:
            raise get_role_exception()
        return current_user

    return role_checker


def get_current_admin(current_user: User = Depends(require_role(UserRole.ADMIN))) -> User:
    return current_user


def get_current_doctor(
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorProfile:
    doctor_profile = (
        db.query(DoctorProfile)
        .filter(DoctorProfile.user_id == current_user.id)
        .first()
    )
    if not doctor_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor profile not found")
    return doctor_profile


def get_current_reception(current_user: User = Depends(require_role(UserRole.RECEPTION))) -> User:
    return current_user
