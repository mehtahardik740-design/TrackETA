"""Admin and Data Management API routes (CSV upload, record viewer, retrain, reset)."""

from __future__ import annotations

import io
from datetime import datetime

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.features import encode_weather
from app.ml.predictor import predictor_service
from app.models import Alert, ETAPrediction, HistoricalDelay, Station, Train
from app.schemas import DatasetUploadResponse
from app.services.seed_service import seed_database
from app.utils.csv_validator import detect_dataset_type

router = APIRouter(prefix="/api", tags=["Admin & Data Management"])


@router.post("/upload-dataset", response_model=DatasetUploadResponse)
async def upload_dataset(
    file: UploadFile = File(...),
    retrain: bool = Query(default=True, description="Automatically retrain ML model after historical_delays upload"),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are supported.")

    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large. Maximum allowed size is 10 MB.")

    try:
        df = pd.read_csv(io.BytesIO(raw))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV file: {exc}") from exc

    if df.empty:
        raise HTTPException(status_code=400, detail="Uploaded CSV file contains no data rows.")

    try:
        dataset_type = detect_dataset_type(df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    inserted = 0
    skipped = 0
    warnings: list[str] = []
    model_retrained = False
    latest_metrics = None

    if dataset_type == "historical_delays":
        batch = []
        for idx, row in df.iterrows():
            try:
                j_date = pd.to_datetime(row["journey_date"]).date()
                weather_lbl, w_sev = encode_weather(str(row.get("weather_condition", "Clear")))
                sched_tt = float(row.get("scheduled_travel_time_min", max(15.0, float(row["distance_km"]) / 1.2)))
                actual_tt = float(row.get("actual_travel_time_min", sched_tt + float(row["arrival_delay_min"])))
                batch.append(HistoricalDelay(
                    train_number=str(row["train_number"]).strip(),
                    from_station=str(row["from_station"]).strip().upper(),
                    to_station=str(row["to_station"]).strip().upper(),
                    journey_date=j_date,
                    day_of_week=int(row.get("day_of_week", j_date.weekday())),
                    scheduled_arrival=str(row["scheduled_arrival"]).strip(),
                    actual_arrival=str(row["actual_arrival"]).strip(),
                    scheduled_travel_time_min=sched_tt,
                    actual_travel_time_min=actual_tt,
                    distance_km=float(row["distance_km"]),
                    prior_delay_min=float(row["prior_delay_min"]),
                    arrival_delay_min=float(row["arrival_delay_min"]),
                    train_speed_kmh=float(row.get("train_speed_kmh", 72.0)),
                    weather_condition=weather_lbl,
                    weather_severity=float(row.get("weather_severity", w_sev)),
                    congestion_index=float(row.get("congestion_index", 0.40)),
                    speed_restriction_min=float(row.get("speed_restriction_min", 0.0)),
                    operational_delay_min=float(row.get("operational_delay_min", 0.0)),
                    is_peak_hour=int(row.get("is_peak_hour", 0)),
                    train_priority=int(row.get("train_priority", 2)),
                    data_source=str(row.get("data_source", "UPLOADED_CSV")),
                ))
                inserted += 1
            except Exception as exc:
                skipped += 1
                if len(warnings) < 5:
                    warnings.append(f"Row {idx + 2} skipped: {exc}")

        if batch:
            db.bulk_save_objects(batch)
            db.commit()

        if retrain and inserted > 0:
            train_res = predictor_service.train(db)
            model_retrained = True
            latest_metrics = train_res["random_forest"]

    elif dataset_type == "stations":
        existing_codes = {s.station_code for s in db.query(Station).all()}
        for idx, row in df.iterrows():
            code = str(row["station_code"]).strip().upper()
            if code in existing_codes:
                skipped += 1
                continue
            try:
                db.add(Station(
                    station_code=code,
                    station_name=str(row["station_name"]).strip(),
                    city=str(row["city"]).strip(),
                    state=str(row["state"]).strip(),
                    latitude=float(row["latitude"]),
                    longitude=float(row["longitude"]),
                    zone=str(row.get("zone", "")).strip() or None,
                ))
                existing_codes.add(code)
                inserted += 1
            except Exception as exc:
                skipped += 1
                if len(warnings) < 5:
                    warnings.append(f"Row {idx + 2} skipped: {exc}")
        db.commit()

    return DatasetUploadResponse(
        status="ok",
        dataset_type=dataset_type,
        filename=file.filename,
        rows_inserted=inserted,
        rows_skipped=skipped,
        warnings=warnings,
        model_retrained=model_retrained,
        latest_metrics=latest_metrics,
    )


@router.get("/admin/records")
def get_admin_records(
    table: str = Query(default="trains", description="trains | stations | historical_delays | eta_predictions | alerts"),
    limit: int = Query(default=40, ge=1, le=200),
    db: Session = Depends(get_db),
):
    counts = {
        "trains": db.query(Train).count(),
        "stations": db.query(Station).count(),
        "historical_delays": db.query(HistoricalDelay).count(),
        "eta_predictions": db.query(ETAPrediction).count(),
        "alerts": db.query(Alert).count(),
    }

    if table == "trains":
        rows = [
            {
                "train_number": t.train_number,
                "train_name": t.train_name,
                "train_type": t.train_type,
                "source": t.source_code,
                "destination": t.destination_code,
                "distance_km": t.total_distance_km,
                "avg_speed_kmh": t.avg_speed_kmh,
                "delay_min": t.position.current_delay_min if t.position else 0,
                "status": t.position.status if t.position else "Unknown",
                "source_label": t.data_source,
            }
            for t in db.query(Train).limit(limit).all()
        ]
    elif table == "stations":
        rows = [
            {
                "station_code": s.station_code,
                "station_name": s.station_name,
                "city": s.city,
                "state": s.state,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "zone": s.zone,
            }
            for s in db.query(Station).limit(limit).all()
        ]
    elif table == "historical_delays":
        rows = [
            {
                "id": r.id,
                "train_number": r.train_number,
                "section": f"{r.from_station}→{r.to_station}",
                "journey_date": str(r.journey_date),
                "prior_delay_min": r.prior_delay_min,
                "arrival_delay_min": r.arrival_delay_min,
                "weather": r.weather_condition,
                "congestion": r.congestion_index,
                "speed_kmh": r.train_speed_kmh,
                "source": r.data_source,
            }
            for r in db.query(HistoricalDelay).order_by(HistoricalDelay.id.desc()).limit(limit).all()
        ]
    elif table == "eta_predictions":
        rows = [
            {
                "id": p.id,
                "train_number": p.train_number,
                "station": p.station_code,
                "scheduled_eta": p.scheduled_eta,
                "baseline_eta": p.baseline_eta,
                "predicted_eta": p.predicted_eta,
                "predicted_delay_min": p.predicted_delay_min,
                "model": p.model_name,
                "created_at": p.created_at.strftime("%Y-%m-%d %H:%M") if p.created_at else "",
            }
            for p in db.query(ETAPrediction).order_by(ETAPrediction.id.desc()).limit(limit).all()
        ]
    elif table == "alerts":
        rows = [
            {
                "id": a.id,
                "train_number": a.train_number,
                "type": a.alert_type,
                "severity": a.severity,
                "title": a.title,
                "acknowledged": a.is_acknowledged,
                "created_at": a.created_at.strftime("%Y-%m-%d %H:%M") if a.created_at else "",
            }
            for a in db.query(Alert).order_by(Alert.id.desc()).limit(limit).all()
        ]
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported table '{table}'.")

    return {"data_source": "SIMULATED_DEMO", "table": table, "table_counts": counts, "rows": rows}


@router.post("/admin/retrain")
def retrain_model(db: Session = Depends(get_db)):
    try:
        result = predictor_service.train(db)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Model retraining failed: {exc}") from exc
    return {"status": "ok", "retrained_at": datetime.utcnow().isoformat(), **result}


@router.post("/admin/reset-demo")
def reset_demo_data(db: Session = Depends(get_db)):
    counts = seed_database(db, force_reset=True)
    result = predictor_service.train(db)
    return {"status": "ok", "seeded": counts, "model": result["random_forest"]}
