"""Metrics data provider abstraction.

SimulatedMetricsProvider produces realistic random-walk metrics. A real
implementation (local agent polling Linux/Windows hosts) would implement the
same interface; nothing else in the app changes.
"""

import random
from abc import ABC, abstractmethod
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.monitoring import Metric

KINDS = ("cpu", "memory", "disk", "network_in", "network_out")


class MetricsProvider(ABC):
    @abstractmethod
    def sample(self, asset_id: int, kind: str) -> float:
        ...

    @abstractmethod
    def history(self, asset_id: int, kind: str, points: int, step: timedelta) -> list[tuple[datetime, float]]:
        ...


class SimulatedMetricsProvider(MetricsProvider):
    """Random-walk simulation. Values are clearly marked source='simulated'."""

    def __init__(self, seed: int = 42):
        self._rng = random.Random(seed)
        self._state: dict[tuple[int, str], float] = {}

    def _base(self, asset_id: int, kind: str) -> float:
        h = (asset_id * 31 + hash(kind)) % 100
        return {"cpu": 25 + h * 0.4, "memory": 40 + h * 0.3, "disk": 30 + h * 0.5,
                "network_in": 10 + h * 0.8, "network_out": 8 + h * 0.6}[kind]

    def sample(self, asset_id: int, kind: str) -> float:
        key = (asset_id, kind)
        cur = self._state.get(key, self._base(asset_id, kind))
        cur = max(1.0, min(98.0, cur + self._rng.uniform(-4, 4)))
        self._state[key] = cur
        return round(cur, 2)

    def history(self, asset_id: int, kind: str, points: int, step: timedelta) -> list[tuple[datetime, float]]:
        now = datetime.now(timezone.utc)
        out = []
        val = self._base(asset_id, kind)
        for i in range(points):
            val = max(1.0, min(98.0, val + self._rng.uniform(-3, 3)))
            out.append((now - step * (points - 1 - i), round(val, 2)))
        return out


def record_metrics(db: Session, provider: MetricsProvider, asset_ids: list[int], kinds=KINDS) -> None:
    now = datetime.now(timezone.utc)
    for asset_id in asset_ids:
        for kind in kinds:
            db.add(Metric(asset_id=asset_id, kind=kind, value=provider.sample(asset_id, kind),
                          timestamp=now, source="simulated"))
    db.commit()
