"""Simulated telemetry advancement service for TrackETA live map and WebSockets."""

from __future__ import annotations

import json
import random
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.ml.predictor import predictor_service
from app.models import ETAPrediction, Train, TrainPosition
from app.services.alert_service import regenerate_alerts_for_train
from app.services.data_provider import data_provider
from app.utils.time_utils import classify_delay_status, compute_bearing_deg, interpolate_coords

WEATHER_STATES = ["Clear", "Cloudy", "Haze", "Fog", "Rain", "Heavy Rain"]
_RNG = random.Random(2026)


def advance_simulation_tick(db: Session) -> list[dict]:
    """Move each simulated train forward along its route and update ETA predictions/alerts."""
    trains = db.query(Train).order_by(Train.train_number.asc()).all()
    updates = []

    for train in trains:
        pos = train.position
        if not pos:
            continue
        stops = data_provider.get_route_and_schedule(db, train.train_number)
        if len(stops) < 2:
            continue

        seg_idx = pos.current_segment_index
        prog = pos.segment_progress + _RNG.uniform(0.05, 0.11)

        if prog >= 1.0:
            prog -= 1.0
            seg_idx += 1
            if seg_idx >= len(stops) - 1:
                # Loop back to start of corridor for continuous demo playback
                seg_idx = 0
                prog = 0.08

        rt_from, sc_from, st_from = stops[seg_idx]
        rt_to, sc_to, st_to = stops[seg_idx + 1]

        lat, lon = interpolate_coords(st_from.latitude, st_from.longitude, st_to.latitude, st_to.longitude, prog)
        heading = compute_bearing_deg(st_from.latitude, st_from.longitude, st_to.latitude, st_to.longitude)
        d_from = rt_from.distance_from_source_km
        d_to = rt_to.distance_from_source_km
        total_d = train.total_distance_km or 1.0
        covered = d_from + (d_to - d_from) * prog
        rem_km = max(1.0, d_to - covered)

        # Gentle drift in simulated congestion and delay
        cong = round(max(0.10, min(0.96, pos.congestion_index + _RNG.uniform(-0.06, 0.06))), 2)
        if _RNG.random() < 0.08:
            weather = _RNG.choice(WEATHER_STATES[:4]) if train.priority == 1 else _RNG.choice(WEATHER_STATES)
        else:
            weather = pos.weather_condition

        # Delay drifts realistically with gentle mean reversion around target range
        prev_delay = pos.current_delay_min
        target = (4.0 if train.priority == 1 else 14.0 if train.priority == 2 else 28.0) + (
            12.0 if cong > 0.72 else 0.0
        ) + (10.0 if weather in ("Fog", "Heavy Rain") else 3.0 if weather == "Rain" else 0.0)
        mean_revert = (target - prev_delay) * 0.14
        drift = mean_revert + _RNG.uniform(-2.2, 2.2)
        new_delay = round(max(0.0, min(68.0, prev_delay + drift)), 1)

        speed_mult = max(0.55, 1.0 - cong * 0.25 - (0.16 if weather in ("Fog", "Heavy Rain") else 0.05 if weather == "Rain" else 0.0))
        new_speed = round(max(32.0, min(128.0, train.avg_speed_kmh * speed_mult + _RNG.uniform(-3.0, 3.0))), 1)

        pos.latitude = lat
        pos.longitude = lon
        pos.current_speed_kmh = new_speed
        pos.heading_deg = heading
        pos.last_station_code = st_from.station_code
        pos.next_station_code = st_to.station_code
        pos.current_segment_index = seg_idx
        pos.segment_progress = round(prog, 3)
        pos.overall_progress_pct = round((covered / total_d) * 100.0, 1)
        pos.distance_covered_km = round(covered, 1)
        pos.distance_to_next_km = round(rem_km, 1)
        pos.current_delay_min = new_delay
        pos.status = classify_delay_status(new_delay)
        pos.weather_condition = weather
        pos.congestion_index = cong
        pos.speed_restriction_min = round(max(0.0, (cong - 0.5) * 10.0) if new_delay > 12 else 0.0, 1)
        pos.operational_delay_min = round(max(0.0, (cong - 0.45) * 8.0) if new_delay > 15 else 0.5, 1)
        pos.updated_at = datetime.now(timezone.utc)

        # Predict ETA for next station & record snapshot
        prev_pred_delay = None
        new_pred_delay = None
        if predictor_service.is_ready():
            last_pred = (
                db.query(ETAPrediction)
                .filter(ETAPrediction.train_number == train.train_number, ETAPrediction.station_code == st_to.station_code)
                .order_by(ETAPrediction.created_at.desc())
                .first()
            )
            if last_pred:
                prev_pred_delay = last_pred.predicted_delay_min

            pred = predictor_service.predict(
                scheduled_arrival=sc_to.scheduled_arrival,
                current_delay_min=new_delay,
                distance_to_next_km=rem_km,
                train_number=train.train_number,
                from_station=st_from.station_code,
                to_station=st_to.station_code,
                train_speed_kmh=new_speed,
                weather_condition=weather,
                congestion_index=cong,
                speed_restriction_min=pos.speed_restriction_min,
                operational_delay_min=pos.operational_delay_min,
                train_priority=train.priority,
            )
            new_pred_delay = pred["predicted_delay_min"]
            db.add(ETAPrediction(
                train_number=train.train_number,
                station_code=st_to.station_code,
                scheduled_eta=sc_to.scheduled_arrival,
                baseline_eta=pred["baseline_eta"],
                predicted_eta=pred["predicted_eta"],
                baseline_delay_min=pred["baseline_delay_min"],
                predicted_delay_min=pred["predicted_delay_min"],
                current_delay_input_min=new_delay,
                distance_km=round(rem_km, 1),
                model_name=pred["model_name"],
                factors_json=json.dumps(pred["factors"]),
            ))

        regenerate_alerts_for_train(db, train, pos, prev_pred_delay, new_pred_delay)

        updates.append({
            "train_number": train.train_number,
            "train_name": train.train_name,
            "latitude": pos.latitude,
            "longitude": pos.longitude,
            "current_speed_kmh": pos.current_speed_kmh,
            "current_delay_min": pos.current_delay_min,
            "status": pos.status,
            "overall_progress_pct": pos.overall_progress_pct,
            "last_station_code": pos.last_station_code,
            "next_station_code": pos.next_station_code,
            "distance_to_next_km": pos.distance_to_next_km,
            "weather_condition": pos.weather_condition,
            "congestion_index": pos.congestion_index,
            "predicted_delay_min": new_pred_delay,
        })

    db.commit()
    return updates
