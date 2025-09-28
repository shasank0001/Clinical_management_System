from __future__ import annotations

from .database import SessionLocal
from .main import seed_initial_admin


def init() -> None:
    db = SessionLocal()
    try:
        seed_initial_admin(db)
    finally:
        db.close()


if __name__ == "__main__":
    init()
