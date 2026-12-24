"""SQLAlchemy ORM models for TrackETA.

Implements all 9 required tables with proper relationships:
- trains
- stations
- train_routes
- train_schedules
- train_positions
- historical_delays
- eta_predictions
- alerts
- model_metrics
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Station(Base):
    __tablename__ = "stations"

    id = Column(Integer, primary_key=True, index=True)
    station_code = Column(String(12), unique=True, nullable=False, index=True)
    station_name = Column(String(120), nullable=False)
    city = Column(String(80), nullable=False)
    state = Column(String(80), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    zone = Column(String(16), nullable=True)

    routes = relationship("TrainRoute", back_populates="station")
    schedules = relationship("TrainSchedule", back_populates="station")


class Train(Base):
    __tablename__ = "trains"

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), unique=True, nullable=False, index=True)
    train_name = Column(String(140), nullable=False, index=True)
    train_type = Column(String(40), nullable=False)
    source_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False)
    destination_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False)
    departure_time = Column(String(8), nullable=False)
    avg_speed_kmh = Column(Float, nullable=False, default=70.0)
    priority = Column(Integer, nullable=False, default=2)
    total_distance_km = Column(Float, nullable=False, default=0.0)
    data_source = Column(String(32), nullable=False, default="SIMULATED_DEMO")
    created_at = Column(DateTime, default=utcnow, nullable=False)

    routes = relationship("TrainRoute", back_populates="train", cascade="all, delete-orphan", order_by="TrainRoute.station_sequence")
    schedules = relationship("TrainSchedule", back_populates="train", cascade="all, delete-orphan", order_by="TrainSchedule.station_sequence")
    position = relationship("TrainPosition", back_populates="train", uselist=False, cascade="all, delete-orphan")
    predictions = relationship("ETAPrediction", back_populates="train", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="train", cascade="all, delete-orphan")


class TrainRoute(Base):
    __tablename__ = "train_routes"
    __table_args__ = (UniqueConstraint("train_number", "station_sequence", name="uq_route_train_seq"),)

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), ForeignKey("trains.train_number", ondelete="CASCADE"), nullable=False, index=True)
    station_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False, index=True)
    station_sequence = Column(Integer, nullable=False)
    distance_from_source_km = Column(Float, nullable=False, default=0.0)
    distance_from_prev_km = Column(Float, nullable=False, default=0.0)

    train = relationship("Train", back_populates="routes")
    station = relationship("Station", back_populates="routes")


class TrainSchedule(Base):
    __tablename__ = "train_schedules"
    __table_args__ = (UniqueConstraint("train_number", "station_sequence", name="uq_sched_train_seq"),)

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), ForeignKey("trains.train_number", ondelete="CASCADE"), nullable=False, index=True)
    station_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False, index=True)
    station_sequence = Column(Integer, nullable=False)
    scheduled_arrival = Column(String(8), nullable=False)
    scheduled_departure = Column(String(8), nullable=False)
    day_offset = Column(Integer, nullable=False, default=0)
    halt_minutes = Column(Integer, nullable=False, default=0)
    platform = Column(String(8), nullable=True)

    train = relationship("Train", back_populates="schedules")
    station = relationship("Station", back_populates="schedules")


class TrainPosition(Base):
    __tablename__ = "train_positions"

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), ForeignKey("trains.train_number", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    current_speed_kmh = Column(Float, nullable=False, default=0.0)
    heading_deg = Column(Float, nullable=False, default=0.0)
    last_station_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False)
    next_station_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False)
    current_segment_index = Column(Integer, nullable=False, default=0)
    segment_progress = Column(Float, nullable=False, default=0.0)
    overall_progress_pct = Column(Float, nullable=False, default=0.0)
    distance_covered_km = Column(Float, nullable=False, default=0.0)
    distance_to_next_km = Column(Float, nullable=False, default=0.0)
    current_delay_min = Column(Float, nullable=False, default=0.0)
    status = Column(String(24), nullable=False, default="On Time")
    weather_condition = Column(String(32), nullable=False, default="Clear")
    congestion_index = Column(Float, nullable=False, default=0.35)
    speed_restriction_min = Column(Float, nullable=False, default=0.0)
    operational_delay_min = Column(Float, nullable=False, default=0.0)
    is_simulated = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    train = relationship("Train", back_populates="position")


class HistoricalDelay(Base):
    __tablename__ = "historical_delays"

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), nullable=False, index=True)
    from_station = Column(String(12), nullable=False, index=True)
    to_station = Column(String(12), nullable=False, index=True)
    journey_date = Column(Date, nullable=False, index=True)
    day_of_week = Column(Integer, nullable=False)
    scheduled_arrival = Column(String(24), nullable=False)
    actual_arrival = Column(String(24), nullable=False)
    scheduled_travel_time_min = Column(Float, nullable=False)
    actual_travel_time_min = Column(Float, nullable=False)
    distance_km = Column(Float, nullable=False)
    prior_delay_min = Column(Float, nullable=False, default=0.0)
    arrival_delay_min = Column(Float, nullable=False, default=0.0)
    train_speed_kmh = Column(Float, nullable=False, default=70.0)
    weather_condition = Column(String(32), nullable=False, default="Clear")
    weather_severity = Column(Float, nullable=False, default=0.0)
    congestion_index = Column(Float, nullable=False, default=0.35)
    speed_restriction_min = Column(Float, nullable=False, default=0.0)
    operational_delay_min = Column(Float, nullable=False, default=0.0)
    is_peak_hour = Column(Integer, nullable=False, default=0)
    train_priority = Column(Integer, nullable=False, default=2)
    data_source = Column(String(32), nullable=False, default="SIMULATED_DEMO")


class ETAPrediction(Base):
    __tablename__ = "eta_predictions"

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), ForeignKey("trains.train_number", ondelete="CASCADE"), nullable=False, index=True)
    station_code = Column(String(12), ForeignKey("stations.station_code"), nullable=False)
    scheduled_eta = Column(String(16), nullable=False)
    baseline_eta = Column(String(16), nullable=False)
    predicted_eta = Column(String(16), nullable=False)
    baseline_delay_min = Column(Float, nullable=False, default=0.0)
    predicted_delay_min = Column(Float, nullable=False, default=0.0)
    current_delay_input_min = Column(Float, nullable=False, default=0.0)
    distance_km = Column(Float, nullable=False, default=0.0)
    model_name = Column(String(64), nullable=False, default="RandomForestRegressor")
    factors_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False, index=True)

    train = relationship("Train", back_populates="predictions")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    train_number = Column(String(16), ForeignKey("trains.train_number", ondelete="CASCADE"), nullable=False, index=True)
    alert_type = Column(String(40), nullable=False, index=True)  # DELAY, ETA_SHIFT, APPROACHING
    severity = Column(String(16), nullable=False, index=True)    # info, warning, critical
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    station_code = Column(String(12), nullable=True)
    delay_min = Column(Float, nullable=True)
    is_acknowledged = Column(Boolean, nullable=False, default=False)
    data_source = Column(String(32), nullable=False, default="SIMULATED_DEMO")
    created_at = Column(DateTime, default=utcnow, nullable=False, index=True)

    train = relationship("Train", back_populates="alerts")


class ModelMetric(Base):
    __tablename__ = "model_metrics"

    id = Column(Integer, primary_key=True, index=True)
    model_name = Column(String(64), nullable=False, index=True)
    model_version = Column(String(32), nullable=False)
    mae_min = Column(Float, nullable=False)
    rmse_min = Column(Float, nullable=False)
    r2_score = Column(Float, nullable=False)
    train_samples = Column(Integer, nullable=False)
    test_samples = Column(Integer, nullable=False)
    feature_importances_json = Column(Text, nullable=True)
    sample_predictions_json = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    trained_at = Column(DateTime, default=utcnow, nullable=False, index=True)
