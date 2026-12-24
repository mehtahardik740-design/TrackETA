"""Pydantic schemas for TrackETA REST API."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


class StationSchema(BaseModel):
    station_code: str
    station_name: str
    city: str
    state: str
    latitude: float
    longitude: float
    zone: Optional[str] = None

    class Config:
        from_attributes = True


class RouteStopSchema(BaseModel):
    station_sequence: int
    station_code: str
    station_name: str
    city: str
    latitude: float
    longitude: float
    distance_from_source_km: float
    distance_from_prev_km: float
    scheduled_arrival: str
    scheduled_departure: str
    day_offset: int
    halt_minutes: int
    platform: Optional[str] = None
    is_passed: bool = False
    is_next: bool = False


class TrainPositionSchema(BaseModel):
    train_number: str
    latitude: float
    longitude: float
    current_speed_kmh: float
    heading_deg: float
    last_station_code: str
    last_station_name: Optional[str] = None
    next_station_code: str
    next_station_name: Optional[str] = None
    current_segment_index: int
    segment_progress: float
    overall_progress_pct: float
    distance_covered_km: float
    distance_to_next_km: float
    current_delay_min: float
    status: str
    weather_condition: str
    congestion_index: float
    speed_restriction_min: float
    operational_delay_min: float
    is_simulated: bool = True
    updated_at: datetime


class TrainSummarySchema(BaseModel):
    train_number: str
    train_name: str
    train_type: str
    source_code: str
    source_name: str
    destination_code: str
    destination_name: str
    departure_time: str
    avg_speed_kmh: float
    priority: int
    total_distance_km: float
    data_source: str = "SIMULATED_DEMO"
    status: str
    current_delay_min: float
    current_speed_kmh: float
    overall_progress_pct: float
    last_station_code: str
    last_station_name: str
    next_station_code: str
    next_station_name: str
    distance_to_next_km: float
    weather_condition: str
    congestion_index: float
    latitude: float
    longitude: float
    next_scheduled_eta: Optional[str] = None
    next_predicted_eta: Optional[str] = None
    updated_at: Optional[datetime] = None


class UpcomingStationSchema(BaseModel):
    station_sequence: int
    station_code: str
    station_name: str
    city: str
    latitude: float
    longitude: float
    platform: Optional[str] = None
    distance_from_current_km: float
    scheduled_arrival: str
    scheduled_departure: str
    baseline_eta: str
    predicted_eta: str
    baseline_delay_min: float
    predicted_delay_min: float
    delay_min: float
    status: str
    is_next: bool = False
    is_destination: bool = False


class DelayFactorSchema(BaseModel):
    factor: str
    impact_min: float
    share_pct: float
    source_type: str  # "OBSERVED_INPUT" | "SIMULATED_ESTIMATE"
    description: str


class PredictRequest(BaseModel):
    train_number: Optional[str] = Field(default=None, description="Optional train number for route/priority defaults")
    from_station: Optional[str] = None
    to_station: Optional[str] = None
    scheduled_arrival: str = Field(..., examples=["18:30"], description="Scheduled arrival HH:MM")
    current_delay_min: float = Field(..., ge=0, le=300, description="Observed/current delay in minutes")
    historical_section_time_min: Optional[float] = Field(default=None, ge=5, le=600)
    distance_to_next_km: float = Field(..., ge=1, le=1000)
    train_speed_kmh: Optional[float] = Field(default=75.0, ge=10, le=160)
    weather_condition: Optional[str] = Field(default="Clear")
    congestion_index: Optional[float] = Field(default=0.35, ge=0.0, le=1.0)
    speed_restriction_min: Optional[float] = Field(default=0.0, ge=0.0, le=60.0)
    operational_delay_min: Optional[float] = Field(default=0.0, ge=0.0, le=60.0)
    train_priority: Optional[int] = Field(default=2, ge=1, le=3)
    day_of_week: Optional[int] = Field(default=2, ge=0, le=6)


class PredictResponse(BaseModel):
    train_number: Optional[str] = None
    scheduled_arrival: str
    baseline_eta: str
    predicted_eta: str
    baseline_delay_min: float
    predicted_delay_min: float
    model_name: str
    model_version: str
    metrics: dict[str, Any]
    factors: list[DelayFactorSchema]
    data_notice: str = "SIMULATED_DEMO: Predictions use a model trained on simulated historical delay records."


class AlertSchema(BaseModel):
    id: int
    train_number: str
    train_name: Optional[str] = None
    alert_type: str
    severity: str
    title: str
    message: str
    station_code: Optional[str] = None
    delay_min: Optional[float] = None
    is_acknowledged: bool
    data_source: str
    created_at: datetime


class DatasetUploadResponse(BaseModel):
    status: str
    dataset_type: str
    filename: str
    rows_inserted: int
    rows_skipped: int
    warnings: list[str]
    model_retrained: bool = False
    latest_metrics: Optional[dict[str, Any]] = None
