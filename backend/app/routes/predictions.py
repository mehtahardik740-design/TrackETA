"""AI ETA Prediction API route."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.predictor import predictor_service
from app.models import ETAPrediction, Train
from app.schemas import PredictRequest, PredictResponse

router = APIRouter(prefix="/api", tags=["AI ETA Prediction"])


@router.post("/predict", response_model=PredictResponse)
def predict_eta(payload: PredictRequest, db: Session = Depends(get_db)):
    priority = payload.train_priority or 2
    from_station = payload.from_station
    to_station = payload.to_station

    if payload.train_number:
        train = db.query(Train).filter(Train.train_number == payload.train_number.strip()).first()
        if train:
            priority = train.priority
            if train.position:
                from_station = from_station or train.position.last_station_code
                to_station = to_station or train.position.next_station_code

    try:
        result = predictor_service.predict(
            scheduled_arrival=payload.scheduled_arrival,
            current_delay_min=payload.current_delay_min,
            distance_to_next_km=payload.distance_to_next_km,
            train_number=payload.train_number,
            from_station=from_station,
            to_station=to_station,
            historical_section_time_min=payload.historical_section_time_min,
            train_speed_kmh=payload.train_speed_kmh,
            weather_condition=payload.weather_condition,
            congestion_index=payload.congestion_index,
            speed_restriction_min=payload.speed_restriction_min,
            operational_delay_min=payload.operational_delay_min,
            train_priority=priority,
            day_of_week=payload.day_of_week,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Prediction error: {exc}") from exc

    # Persist prediction if train_number matches a known train
    if payload.train_number:
        train = db.query(Train).filter(Train.train_number == payload.train_number.strip()).first()
        if train and (to_station or train.destination_code):
            db.add(ETAPrediction(
                train_number=train.train_number,
                station_code=to_station or train.destination_code,
                scheduled_eta=payload.scheduled_arrival,
                baseline_eta=result["baseline_eta"],
                predicted_eta=result["predicted_eta"],
                baseline_delay_min=result["baseline_delay_min"],
                predicted_delay_min=result["predicted_delay_min"],
                current_delay_input_min=payload.current_delay_min,
                distance_km=payload.distance_to_next_km,
                model_name=result["model_name"],
                factors_json=json.dumps(result["factors"]),
            ))
            db.commit()

    return result
