"""Shared feature definitions and encodings for ETA prediction models."""

from __future__ import annotations

WEATHER_SEVERITY_MAP: dict[str, float] = {
    "Clear": 0.0,
    "Cloudy": 0.12,
    "Haze": 0.25,
    "Fog": 0.62,
    "Rain": 0.55,
    "Heavy Rain": 0.92,
}

FEATURE_COLUMNS: list[str] = [
    "prior_delay_min",
    "distance_km",
    "scheduled_travel_time_min",
    "train_speed_kmh",
    "weather_severity",
    "congestion_index",
    "speed_restriction_min",
    "operational_delay_min",
    "is_peak_hour",
    "day_of_week",
    "train_priority",
]

FEATURE_LABELS: dict[str, str] = {
    "prior_delay_min": "Current / Prior Delay",
    "distance_km": "Section Distance",
    "scheduled_travel_time_min": "Scheduled Section Time",
    "train_speed_kmh": "Train Speed",
    "weather_severity": "Weather Severity",
    "congestion_index": "Track Congestion",
    "speed_restriction_min": "Speed Restrictions",
    "operational_delay_min": "Operational Hold",
    "is_peak_hour": "Peak-Hour Traffic",
    "day_of_week": "Day of Week",
    "train_priority": "Train Priority Class",
}


def encode_weather(condition: str | None) -> tuple[str, float]:
    """Normalize weather condition string and return (label, severity)."""
    if not condition:
        return "Clear", 0.0
    normalized = condition.strip().title()
    for key, val in WEATHER_SEVERITY_MAP.items():
        if key.lower() == normalized.lower():
            return key, val
    return "Clear", 0.0
