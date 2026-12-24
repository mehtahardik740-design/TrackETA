"""Train search, tracking, route, position, ETA, and upcoming stations API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.predictor import predictor_service
from app.models import Station, Train
from app.services.data_provider import data_provider
from app.services.simulation_service import advance_simulation_tick
from app.utils.time_utils import add_minutes_to_hhmm, classify_delay_status

router = APIRouter(prefix="/api", tags=["Trains & Tracking"])


def _station_names(db: Session) -> dict[str, str]:
    return {s.station_code: s.station_name for s in db.query(Station).all()}


def _build_upcoming_for_train(db: Session, train: Train) -> list[dict]:
    pos = train.position
    stops = data_provider.get_route_and_schedule(db, train.train_number)
    if not pos or not stops:
        return []

    upcoming = []
    running_delay = pos.current_delay_min
    prev_code = pos.last_station_code
    prev_covered = pos.distance_covered_km
    total_stops = len(stops)

    for idx, (rt, sc, st) in enumerate(stops):
        if idx <= pos.current_segment_index:
            continue
        seg_dist = max(1.0, rt.distance_from_source_km - prev_covered)
        is_next = idx == pos.current_segment_index + 1
        if predictor_service.is_ready():
            pred = predictor_service.predict(
                scheduled_arrival=sc.scheduled_arrival,
                current_delay_min=running_delay,
                distance_to_next_km=min(seg_dist, 600.0),
                train_number=train.train_number,
                from_station=prev_code,
                to_station=st.station_code,
                train_speed_kmh=pos.current_speed_kmh,
                weather_condition=pos.weather_condition,
                congestion_index=pos.congestion_index if is_next else max(0.22, pos.congestion_index * 0.85),
                speed_restriction_min=pos.speed_restriction_min if is_next else 0.0,
                operational_delay_min=pos.operational_delay_min if is_next else 0.5,
                train_priority=train.priority,
            )
            pred_delay = pred["predicted_delay_min"]
            base_delay = pred["baseline_delay_min"]
            pred_eta = pred["predicted_eta"]
            base_eta = pred["baseline_eta"]
        else:
            pred_delay = round(running_delay, 1)
            base_delay = round(running_delay, 1)
            pred_eta = add_minutes_to_hhmm(sc.scheduled_arrival, pred_delay)
            base_eta = pred_eta

        upcoming.append({
            "station_sequence": rt.station_sequence,
            "station_code": st.station_code,
            "station_name": st.station_name,
            "city": st.city,
            "latitude": st.latitude,
            "longitude": st.longitude,
            "platform": sc.platform,
            "distance_from_current_km": round(max(0.0, rt.distance_from_source_km - pos.distance_covered_km), 1),
            "scheduled_arrival": sc.scheduled_arrival,
            "scheduled_departure": sc.scheduled_departure,
            "baseline_eta": base_eta,
            "predicted_eta": pred_eta,
            "baseline_delay_min": base_delay,
            "predicted_delay_min": pred_delay,
            "delay_min": pred_delay,
            "status": classify_delay_status(pred_delay),
            "is_next": is_next,
            "is_destination": idx == total_stops - 1,
        })
        running_delay = pred_delay
        prev_code = st.station_code
        prev_covered = rt.distance_from_source_km

    return upcoming


def _serialize_train_summary(train: Train, st_names: dict[str, str], db: Session) -> dict:
    pos = train.position
    next_sched = None
    next_pred = None
    if pos:
        stops = data_provider.get_route_and_schedule(db, train.train_number)
        if pos.current_segment_index + 1 < len(stops):
            rt_next, sc_next, st_next = stops[pos.current_segment_index + 1]
            next_sched = sc_next.scheduled_arrival
            if predictor_service.is_ready():
                p = predictor_service.predict(
                    scheduled_arrival=sc_next.scheduled_arrival,
                    current_delay_min=pos.current_delay_min,
                    distance_to_next_km=max(1.0, pos.distance_to_next_km),
                    train_number=train.train_number,
                    from_station=pos.last_station_code,
                    to_station=st_next.station_code,
                    train_speed_kmh=pos.current_speed_kmh,
                    weather_condition=pos.weather_condition,
                    congestion_index=pos.congestion_index,
                    speed_restriction_min=pos.speed_restriction_min,
                    operational_delay_min=pos.operational_delay_min,
                    train_priority=train.priority,
                )
                next_pred = p["predicted_eta"]
            else:
                next_pred = add_minutes_to_hhmm(sc_next.scheduled_arrival, pos.current_delay_min)

    return {
        "train_number": train.train_number,
        "train_name": train.train_name,
        "train_type": train.train_type,
        "source_code": train.source_code,
        "source_name": st_names.get(train.source_code, train.source_code),
        "destination_code": train.destination_code,
        "destination_name": st_names.get(train.destination_code, train.destination_code),
        "departure_time": train.departure_time,
        "avg_speed_kmh": train.avg_speed_kmh,
        "priority": train.priority,
        "total_distance_km": train.total_distance_km,
        "data_source": train.data_source,
        "status": pos.status if pos else "Unknown",
        "current_delay_min": round(pos.current_delay_min, 1) if pos else 0.0,
        "current_speed_kmh": round(pos.current_speed_kmh, 1) if pos else 0.0,
        "overall_progress_pct": round(pos.overall_progress_pct, 1) if pos else 0.0,
        "last_station_code": pos.last_station_code if pos else train.source_code,
        "last_station_name": st_names.get(pos.last_station_code, pos.last_station_code) if pos else train.source_code,
        "next_station_code": pos.next_station_code if pos else train.destination_code,
        "next_station_name": st_names.get(pos.next_station_code, pos.next_station_code) if pos else train.destination_code,
        "distance_to_next_km": round(pos.distance_to_next_km, 1) if pos else 0.0,
        "weather_condition": pos.weather_condition if pos else "Clear",
        "congestion_index": round(pos.congestion_index, 2) if pos else 0.3,
        "latitude": pos.latitude if pos else 22.0,
        "longitude": pos.longitude if pos else 74.0,
        "next_scheduled_eta": next_sched,
        "next_predicted_eta": next_pred,
        "updated_at": pos.updated_at.isoformat() if pos and pos.updated_at else None,
    }


def _get_train_or_404(db: Session, train_number: str) -> Train:
    train = db.query(Train).filter(Train.train_number == train_number.strip()).first()
    if not train:
        raise HTTPException(status_code=404, detail=f"Train '{train_number}' not found in demo dataset.")
    return train


@router.get("/stations")
def list_stations(db: Session = Depends(get_db)):
    stations = db.query(Station).order_by(Station.station_name.asc()).all()
    return {
        "data_source": "SIMULATED_DEMO",
        "count": len(stations),
        "stations": [
            {
                "station_code": s.station_code,
                "station_name": s.station_name,
                "city": s.city,
                "state": s.state,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "zone": s.zone,
            }
            for s in stations
        ],
    }


@router.get("/trains")
def list_trains(
    search: str | None = Query(default=None, description="Filter by train number or name"),
    status: str | None = Query(default=None, description="Filter by status: On Time, Minor Delay, Delayed"),
    db: Session = Depends(get_db),
):
    st_names = _station_names(db)
    trains = data_provider.get_trains(db, search=search, status=status)
    items = [_serialize_train_summary(t, st_names, db) for t in trains]
    return {
        "data_source": data_provider.source_label,
        "count": len(items),
        "trains": items,
    }


@router.get("/trains/{train_number}")
def get_train_detail(train_number: str, db: Session = Depends(get_db)):
    train = _get_train_or_404(db, train_number)
    st_names = _station_names(db)
    summary = _serialize_train_summary(train, st_names, db)
    stops = data_provider.get_route_and_schedule(db, train.train_number)
    pos = train.position
    route = [
        {
            "station_sequence": rt.station_sequence,
            "station_code": st.station_code,
            "station_name": st.station_name,
            "city": st.city,
            "latitude": st.latitude,
            "longitude": st.longitude,
            "distance_from_source_km": rt.distance_from_source_km,
            "distance_from_prev_km": rt.distance_from_prev_km,
            "scheduled_arrival": sc.scheduled_arrival,
            "scheduled_departure": sc.scheduled_departure,
            "day_offset": sc.day_offset,
            "halt_minutes": sc.halt_minutes,
            "platform": sc.platform,
            "is_passed": bool(pos and idx <= pos.current_segment_index),
            "is_next": bool(pos and idx == pos.current_segment_index + 1),
        }
        for idx, (rt, sc, st) in enumerate(stops)
    ]
    upcoming = _build_upcoming_for_train(db, train)
    return {
        "data_source": data_provider.source_label,
        "train": summary,
        "route": route,
        "upcoming_stations": upcoming,
    }


@router.get("/trains/{train_number}/route")
def get_train_route(train_number: str, db: Session = Depends(get_db)):
    train = _get_train_or_404(db, train_number)
    pos = train.position
    stops = data_provider.get_route_and_schedule(db, train.train_number)
    return {
        "data_source": data_provider.source_label,
        "train_number": train.train_number,
        "train_name": train.train_name,
        "total_distance_km": train.total_distance_km,
        "stops": [
            {
                "station_sequence": rt.station_sequence,
                "station_code": st.station_code,
                "station_name": st.station_name,
                "city": st.city,
                "latitude": st.latitude,
                "longitude": st.longitude,
                "distance_from_source_km": rt.distance_from_source_km,
                "distance_from_prev_km": rt.distance_from_prev_km,
                "scheduled_arrival": sc.scheduled_arrival,
                "scheduled_departure": sc.scheduled_departure,
                "day_offset": sc.day_offset,
                "halt_minutes": sc.halt_minutes,
                "platform": sc.platform,
                "is_passed": bool(pos and idx <= pos.current_segment_index),
                "is_next": bool(pos and idx == pos.current_segment_index + 1),
            }
            for idx, (rt, sc, st) in enumerate(stops)
        ],
    }


@router.get("/trains/{train_number}/position")
def get_train_position(train_number: str, db: Session = Depends(get_db)):
    train = _get_train_or_404(db, train_number)
    pos = data_provider.get_position(db, train.train_number)
    if not pos:
        raise HTTPException(status_code=404, detail=f"Position not available for train '{train_number}'.")
    st_names = _station_names(db)
    return {
        "data_source": data_provider.source_label,
        "train_number": pos.train_number,
        "train_name": train.train_name,
        "latitude": pos.latitude,
        "longitude": pos.longitude,
        "current_speed_kmh": pos.current_speed_kmh,
        "heading_deg": pos.heading_deg,
        "last_station_code": pos.last_station_code,
        "last_station_name": st_names.get(pos.last_station_code, pos.last_station_code),
        "next_station_code": pos.next_station_code,
        "next_station_name": st_names.get(pos.next_station_code, pos.next_station_code),
        "current_segment_index": pos.current_segment_index,
        "segment_progress": pos.segment_progress,
        "overall_progress_pct": pos.overall_progress_pct,
        "distance_covered_km": pos.distance_covered_km,
        "distance_to_next_km": pos.distance_to_next_km,
        "current_delay_min": pos.current_delay_min,
        "status": pos.status,
        "weather_condition": pos.weather_condition,
        "congestion_index": pos.congestion_index,
        "speed_restriction_min": pos.speed_restriction_min,
        "operational_delay_min": pos.operational_delay_min,
        "is_simulated": pos.is_simulated,
        "updated_at": pos.updated_at.isoformat() if pos.updated_at else None,
    }


@router.get("/trains/{train_number}/eta")
def get_train_eta(train_number: str, db: Session = Depends(get_db)):
    train = _get_train_or_404(db, train_number)
    pos = train.position
    stops = data_provider.get_route_and_schedule(db, train.train_number)
    if not pos or pos.current_segment_index + 1 >= len(stops):
        raise HTTPException(status_code=404, detail="No upcoming station ETA available for this train.")
    rt_next, sc_next, st_next = stops[pos.current_segment_index + 1]
    prediction = predictor_service.predict(
        scheduled_arrival=sc_next.scheduled_arrival,
        current_delay_min=pos.current_delay_min,
        distance_to_next_km=max(1.0, pos.distance_to_next_km),
        train_number=train.train_number,
        from_station=pos.last_station_code,
        to_station=st_next.station_code,
        train_speed_kmh=pos.current_speed_kmh,
        weather_condition=pos.weather_condition,
        congestion_index=pos.congestion_index,
        speed_restriction_min=pos.speed_restriction_min,
        operational_delay_min=pos.operational_delay_min,
        train_priority=train.priority,
    )
    return {
        "data_source": data_provider.source_label,
        "train_number": train.train_number,
        "train_name": train.train_name,
        "next_station_code": st_next.station_code,
        "next_station_name": st_next.station_name,
        "distance_to_next_km": pos.distance_to_next_km,
        "current_delay_min": pos.current_delay_min,
        "weather_condition": pos.weather_condition,
        "congestion_index": pos.congestion_index,
        **prediction,
    }


@router.get("/trains/{train_number}/upcoming-stations")
def get_upcoming_stations(train_number: str, db: Session = Depends(get_db)):
    train = _get_train_or_404(db, train_number)
    upcoming = _build_upcoming_for_train(db, train)
    return {
        "data_source": data_provider.source_label,
        "train_number": train.train_number,
        "train_name": train.train_name,
        "current_delay_min": train.position.current_delay_min if train.position else 0.0,
        "count": len(upcoming),
        "upcoming_stations": upcoming,
    }


@router.post("/simulate/tick")
def trigger_simulation_tick(db: Session = Depends(get_db)):
    updates = advance_simulation_tick(db)
    return {
        "status": "ok",
        "data_source": "SIMULATED_DEMO",
        "updated_trains": len(updates),
        "trains": updates,
    }
