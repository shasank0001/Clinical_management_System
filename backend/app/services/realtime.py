from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from typing import Any, Dict, List

from fastapi import WebSocket


class QueueBroadcaster:
    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections.add(websocket)

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._connections.discard(websocket)

    async def broadcast(self, message: Dict[str, Any]) -> None:
        async with self._lock:
            connections = list(self._connections)
        stale: List[WebSocket] = []
        payload = json.dumps(message, default=str)
        for connection in connections:
            try:
                await connection.send_text(payload)
            except Exception:
                stale.append(connection)
        if stale:
            async with self._lock:
                for connection in stale:
                    self._connections.discard(connection)

    async def active_count(self) -> int:
        async with self._lock:
            return len(self._connections)


queue_broadcaster = QueueBroadcaster()


class RoomQueueBroadcaster:
    def __init__(self) -> None:
        self._room_connections: dict[int, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, room_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._room_connections[room_id].add(websocket)

    async def disconnect(self, room_id: int, websocket: WebSocket) -> None:
        async with self._lock:
            connections = self._room_connections.get(room_id)
            if connections is None:
                return
            connections.discard(websocket)
            if not connections:
                self._room_connections.pop(room_id, None)

    async def broadcast(self, room_id: int, message: Dict[str, Any]) -> None:
        async with self._lock:
            connections = list(self._room_connections.get(room_id, set()))
        if not connections:
            return

        stale: List[WebSocket] = []
        payload = json.dumps(message, default=str)
        for connection in connections:
            try:
                await connection.send_text(payload)
            except Exception:
                stale.append(connection)

        if stale:
            async with self._lock:
                for connection in stale:
                    for room_connections in self._room_connections.values():
                        room_connections.discard(connection)
                empty_rooms = [room for room, conns in self._room_connections.items() if not conns]
                for room in empty_rooms:
                    self._room_connections.pop(room, None)


room_queue_broadcaster = RoomQueueBroadcaster()
