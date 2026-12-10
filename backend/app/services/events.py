import asyncio
from collections.abc import AsyncIterator

_subscribers: list[asyncio.Queue[str]] = []


def publish(event: str) -> None:
    for q in list(_subscribers):
        q.put_nowait(event)


async def subscribe() -> AsyncIterator[str]:
    q: asyncio.Queue[str] = asyncio.Queue()
    _subscribers.append(q)
    try:
        while True:
            yield await q.get()
    finally:
        _subscribers.remove(q)
