"""CSV dataset validation helpers for Admin dataset upload."""

from __future__ import annotations

import pandas as pd

REQUIRED_HISTORICAL_COLUMNS = {
    "train_number",
    "from_station",
    "to_station",
    "journey_date",
    "scheduled_arrival",
    "actual_arrival",
    "distance_km",
    "prior_delay_min",
    "arrival_delay_min",
}

REQUIRED_STATION_COLUMNS = {
    "station_code",
    "station_name",
    "city",
    "state",
    "latitude",
    "longitude",
}


def detect_dataset_type(df: pd.DataFrame) -> str:
    cols = {c.strip() for c in df.columns}
    if REQUIRED_HISTORICAL_COLUMNS.issubset(cols):
        return "historical_delays"
    if REQUIRED_STATION_COLUMNS.issubset(cols):
        return "stations"
    raise ValueError(
        "Unrecognized CSV schema. Supported uploads: "
        f"historical_delays (requires {sorted(REQUIRED_HISTORICAL_COLUMNS)}) "
        f"or stations (requires {sorted(REQUIRED_STATION_COLUMNS)})."
    )
