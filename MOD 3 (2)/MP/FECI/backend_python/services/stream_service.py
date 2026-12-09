import asyncio
import json
from datetime import datetime
from typing import Set

class StreamService:
    def __init__(self):
        self.subscribers: Set[asyncio.Queue] = set()

    async def subscribe(self):
        queue = asyncio.Queue()
        self.subscribers.add(queue)
        print(f"[SSE] Client connected. Active clients: {len(self.subscribers)}")
        try:
            # Send initial connection handshake
            yield {
                "event": "message",
                "data": json.dumps({
                    "type": "CONNECTED",
                    "message": "Python FastAPI SSE Stream Connected",
                    "timestamp": datetime.now().isoformat()
                })
            }
            while True:
                data = await queue.get()
                yield data
        except asyncio.CancelledError:
            pass
        finally:
            self.subscribers.remove(queue)
            print(f"[SSE] Client disconnected. Active clients: {len(self.subscribers)}")

    def broadcast(self, event_type: str, payload: dict):
        message = {
            "event": event_type,
            "data": json.dumps({
                "type": event_type,
                "payload": payload,
                "timestamp": datetime.now().isoformat()
            })
        }
        for queue in list(self.subscribers):
            try:
                queue.put_nowait(message)
            except Exception as e:
                print(f"[SSE] Error queuing broadcast: {e}")

stream_service = StreamService()
