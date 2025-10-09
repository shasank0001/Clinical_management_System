from __future__ import annotations

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from .. import schemas
from ..database import SessionLocal, get_db
from ..services.queue import get_queue_snapshot
from ..services.realtime import queue_broadcaster

router = APIRouter(prefix="/queue", tags=["queue"])


@router.get("/status", response_model=list[schemas.RoomQueueSummary])
def queue_status(db: Session = Depends(get_db)):
    """Get current status of all rooms"""
    return get_queue_snapshot(db)


@router.websocket("/ws")
async def queue_ws(websocket: WebSocket):
    await queue_broadcaster.connect(websocket)
    db = SessionLocal()
    try:
        snapshot = [summary.model_dump(mode="json") for summary in get_queue_snapshot(db)]
        await websocket.send_json({"type": "queue.update", "summaries": snapshot})
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        await queue_broadcaster.disconnect(websocket)
    except Exception:
        await queue_broadcaster.disconnect(websocket)
    finally:
        db.close()
