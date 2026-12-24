"""Idempotent database seeding service for TrackETA SIMULATED DEMO DATA."""

from __future__ import annotations

import csv
import importlib.util
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.models import (
    Alert,
    ETAPrediction,
    HistoricalDelay,
    ModelMetric,
    Station,
    Train,
    TrainPosition,
    TrainRoute,
    TrainSchedule,
)
from app.services.alert_service import seed_initial_alerts
from app.utils.time_utils import classify_delay_status, compute_bearing_deg, interpolate_coords

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent
DATA_DIR = PROJECT_ROOT / "data"


def _load_generator_module():
    gen_path = DATA_DIR / "generate_data.py"
    spec = importlib.util.spec_from_file_location("generate_data", gen_path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


def _ensure_csv_files() -> None:
    stations_csv = DATA_DIR / "sample_stations.csv"
    trains_csv = DATA_DIR / "sample_trains.csv"
    delays_csv = DATA_DIR / "historical_delays.csv"
    if not (stations_csv.exists() and trains_csv.exists() and delays_csv.exists()):
        mod = _load_generator_module()
        mod.main()


def seed_database(db: Session, force_reset: bool = False) -> dict[str, int]:
    """Seed SQLite database from CSV files. If force_reset=True, wipe and reseed."""
    _ensure_csv_files()

    if force_reset:
        for model in (Alert, ETAPrediction, TrainPosition, TrainSchedule, TrainRoute, HistoricalDelay, ModelMetric, Train, Station):
            db.query(model).delete()
        db.commit()

    counts = {"stations": 0, "trains": 0, "historical_delays": 0}

    # 1. Stations
    if db.query(Station).count() == 0:
        with (DATA_DIR / "sample_stations.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                db.add(Station(
                    station_code=row["station_code"],
                    station_name=row["station_name"],
                    city=row["city"],
                    state=row["state"],
                    latitude=float(row["latitude"]),
                    longitude=float(row["longitude"]),
                    zone=row.get("zone") or None,
                ))
                counts["stations"] += 1
        db.commit()

    station_lookup = {s.station_code: s for s in db.query(Station).all()}

    # 2. Trains, routes, schedules, and initial simulated positions
    if db.query(Train).count() == 0:
        gen_mod = _load_generator_module()
        meta_by_num: dict[str, dict[str, Any]] = {t["train_number"]: t for t in gen_mod.TRAINS}

        grouped_rows: dict[str, list[dict[str, str]]] = {}
        with (DATA_DIR / "sample_trains.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                grouped_rows.setdefault(row["train_number"], []).append(row)

        for train_num, rows in grouped_rows.items():
            rows.sort(key=lambda r: int(r["station_sequence"]))
            first, last = rows[0], rows[-1]
            meta = meta_by_num.get(train_num, {})

            train = Train(
                train_number=train_num,
                train_name=first["train_name"],
                train_type=first["train_type"],
                source_code=first["source_code"],
                destination_code=first["destination_code"],
                departure_time=first["scheduled_departure"],
                avg_speed_kmh=float(first["avg_speed_kmh"]),
                priority=int(first["priority"]),
                total_distance_km=float(last["distance_from_source_km"]),
                data_source="SIMULATED_DEMO",
            )
            db.add(train)
            db.flush()

            prev_dist = 0.0
            for r in rows:
                seq = int(r["station_sequence"])
                dist = float(r["distance_from_source_km"])
                db.add(TrainRoute(
                    train_number=train_num,
                    station_code=r["station_code"],
                    station_sequence=seq,
                    distance_from_source_km=dist,
                    distance_from_prev_km=round(max(0.0, dist - prev_dist), 1),
                ))
                db.add(TrainSchedule(
                    train_number=train_num,
                    station_code=r["station_code"],
                    station_sequence=seq,
                    scheduled_arrival=r["scheduled_arrival"],
                    scheduled_departure=r["scheduled_departure"],
                    day_offset=int(r["day_offset"]),
                    halt_minutes=int(r["halt_minutes"]),
                    platform=r.get("platform") or "1",
                ))
                prev_dist = dist

            # Initial simulated position
            seg_idx = min(int(meta.get("initial_segment_idx", 0)), len(rows) - 2)
            seg_prog = float(meta.get("initial_progress", 0.45))
            r_from = rows[seg_idx]
            r_to = rows[seg_idx + 1]
            st_from = station_lookup[r_from["station_code"]]
            st_to = station_lookup[r_to["station_code"]]

            lat, lon = interpolate_coords(st_from.latitude, st_from.longitude, st_to.latitude, st_to.longitude, seg_prog)
            heading = compute_bearing_deg(st_from.latitude, st_from.longitude, st_to.latitude, st_to.longitude)
            d_from = float(r_from["distance_from_source_km"])
            d_to = float(r_to["distance_from_source_km"])
            total_d = float(last["distance_from_source_km"]) or 1.0
            covered = d_from + (d_to - d_from) * seg_prog
            delay_min = float(meta.get("initial_delay_min", 4.0))
            weather = str(meta.get("initial_weather", "Clear"))
            cong = float(meta.get("initial_congestion", 0.35))
            speed_factor = max(0.58, 1.0 - cong * 0.25 - (0.18 if weather in ("Fog", "Heavy Rain") else 0.08 if weather == "Rain" else 0.0))
            cur_speed = round(float(first["avg_speed_kmh"]) * speed_factor, 1)

            db.add(TrainPosition(
                train_number=train_num,
                latitude=lat,
                longitude=lon,
                current_speed_kmh=cur_speed,
                heading_deg=heading,
                last_station_code=st_from.station_code,
                next_station_code=st_to.station_code,
                current_segment_index=seg_idx,
                segment_progress=round(seg_prog, 3),
                overall_progress_pct=round((covered / total_d) * 100.0, 1),
                distance_covered_km=round(covered, 1),
                distance_to_next_km=round(max(1.0, d_to - covered), 1),
                current_delay_min=delay_min,
                status=classify_delay_status(delay_min),
                weather_condition=weather,
                congestion_index=cong,
                speed_restriction_min=round(6.0 if delay_min > 30 else 2.5 if delay_min > 12 else 0.0, 1),
                operational_delay_min=round(5.0 if delay_min > 30 else 2.0 if delay_min > 12 else 0.5, 1),
                is_simulated=True,
            ))
            counts["trains"] += 1
        db.commit()

    # 3. Historical delays
    if db.query(HistoricalDelay).count() == 0:
        batch = []
        with (DATA_DIR / "historical_delays.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                batch.append(HistoricalDelay(
                    train_number=row["train_number"],
                    from_station=row["from_station"],
                    to_station=row["to_station"],
                    journey_date=datetime.strptime(row["journey_date"], "%Y-%m-%d").date(),
                    day_of_week=int(row["day_of_week"]),
                    scheduled_arrival=row["scheduled_arrival"],
                    actual_arrival=row["actual_arrival"],
                    scheduled_travel_time_min=float(row["scheduled_travel_time_min"]),
                    actual_travel_time_min=float(row["actual_travel_time_min"]),
                    distance_km=float(row["distance_km"]),
                    prior_delay_min=float(row["prior_delay_min"]),
                    arrival_delay_min=float(row["arrival_delay_min"]),
                    train_speed_kmh=float(row["train_speed_kmh"]),
                    weather_condition=row["weather_condition"],
                    weather_severity=float(row["weather_severity"]),
                    congestion_index=float(row["congestion_index"]),
                    speed_restriction_min=float(row["speed_restriction_min"]),
                    operational_delay_min=float(row["operational_delay_min"]),
                    is_peak_hour=int(row["is_peak_hour"]),
                    train_priority=int(row["train_priority"]),
                    data_source=row.get("data_source", "SIMULATED_DEMO"),
                ))
        db.bulk_save_objects(batch)
        db.commit()
        counts["historical_delays"] = len(batch)

    seed_initial_alerts(db)
    return counts
