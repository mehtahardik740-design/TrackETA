"""Time, status, and geospatial helpers for TrackETA."""

from __future__ import annotations

import math
import re

HHMM_RE = re.compile(r"^([01]?\d|2[0-3]):([0-5]\d)$")


def parse_hhmm(value: str) -> tuple[int, int]:
    """Parse HH:MM string into (hour, minute)."""
    v = value.strip()
    if not HHMM_RE.match(v):
        raise ValueError(f"Invalid time format '{value}'. Expected HH:MM (24-hour).")
    h, m = v.split(":")
    return int(h), int(m)


def add_minutes_to_hhmm(hhmm: str, minutes: float) -> str:
    """Add minutes to HH:MM and return HH:MM (with (+1d) if crossing midnight)."""
    h, m = parse_hhmm(hhmm)
    total = int(round(h * 60 + m + minutes))
    days = total // 1440
    rem = total % 1440
    base = f"{rem // 60:02d}:{rem % 60:02d}"
    if days > 0:
        return f"{base} (+{days}d)"
    return base


def classify_delay_status(delay_min: float) -> str:
    """Classify train running status from delay minutes.

    - On Time: <= 5 min
    - Minor Delay: 5 < delay <= 20 min
    - Delayed: > 20 min
    """
    if delay_min <= 5.0:
        return "On Time"
    if delay_min <= 20.0:
        return "Minor Delay"
    return "Delayed"


def interpolate_coords(
    lat1: float, lon1: float, lat2: float, lon2: float, progress: float
) -> tuple[float, float]:
    """Linearly interpolate between two station coordinates."""
    t = max(0.0, min(1.0, progress))
    return round(lat1 + (lat2 - lat1) * t, 6), round(lon1 + (lon2 - lon1) * t, 6)


def compute_bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute bearing angle in degrees from point 1 to point 2."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dlon = math.radians(lon2 - lon1)
    y = math.sin(dlon) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlon)
    return round((math.degrees(math.atan2(y, x)) + 360.0) % 360.0, 1)


def is_peak_hour(hhmm: str) -> int:
    h, _ = parse_hhmm(hhmm)
    return 1 if h in (7, 8, 9, 10, 17, 18, 19, 20, 21) else 0
