"""Modular Railway Data Provider abstraction.

Designed so an authorized real-time railway telemetry feed (e.g., NTES/CRIS partner API
or licensed GTFS-RT provider) can replace SimulatedRailwayProvider without altering
API routes, database schema, or frontend components.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from sqlalchemy.orm import Session

from app.models import Station, Train, TrainPosition, TrainRoute, TrainSchedule


class RailwayDataProvider(ABC):
    """Abstract interface for railway position & schedule telemetry providers."""

    source_label: str = "UNKNOWN"

    @abstractmethod
    def get_trains(self, db: Session, search: str | None = None, status: str | None = None) -> list[Train]:
        ...

    @abstractmethod
    def get_position(self, db: Session, train_number: str) -> TrainPosition | None:
        ...

    @abstractmethod
    def get_route_and_schedule(self, db: Session, train_number: str) -> list[tuple[TrainRoute, TrainSchedule, Station]]:
        ...

    def get_provider_metadata(self) -> dict[str, Any]:
        return {"source_label": self.source_label, "is_simulated": self.source_label == "SIMULATED_DEMO"}


class SimulatedRailwayProvider(RailwayDataProvider):
    """Default hackathon provider backed by locally seeded SQLite demo records."""

    source_label = "SIMULATED_DEMO"

    def get_trains(self, db: Session, search: str | None = None, status: str | None = None) -> list[Train]:
        query = db.query(Train)
        if search:
            term = f"%{search.strip()}%"
            query = query.filter((Train.train_number.ilike(term)) | (Train.train_name.ilike(term)))
        trains = query.order_by(Train.train_number.asc()).all()
        if status and status.lower() != "all":
            normalized = status.strip().lower()
            trains = [
                t for t in trains
                if t.position and t.position.status.lower() == normalized
            ]
        return trains

    def get_position(self, db: Session, train_number: str) -> TrainPosition | None:
        return (
            db.query(TrainPosition)
            .filter(TrainPosition.train_number == train_number)
            .first()
        )

    def get_route_and_schedule(self, db: Session, train_number: str) -> list[tuple[TrainRoute, TrainSchedule, Station]]:
        rows = (
            db.query(TrainRoute, TrainSchedule, Station)
            .join(
                TrainSchedule,
                (TrainRoute.train_number == TrainSchedule.train_number)
                & (TrainRoute.station_sequence == TrainSchedule.station_sequence),
            )
            .join(Station, TrainRoute.station_code == Station.station_code)
            .filter(TrainRoute.train_number == train_number)
            .order_by(TrainRoute.station_sequence.asc())
            .all()
        )
        return rows


data_provider: RailwayDataProvider = SimulatedRailwayProvider()
