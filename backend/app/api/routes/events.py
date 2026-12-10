from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.services import events

router = APIRouter(prefix="/events")


@router.get("")
async def stream():
    async def body():
        async for event in events.subscribe():
            yield f"data: {event}\n\n"

    return StreamingResponse(body(), media_type="text/event-stream")
