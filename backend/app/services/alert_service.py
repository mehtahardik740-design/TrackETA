"""Alert generation service for TrackETA."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Alert, Train, TrainPosition


def regenerate_alerts_for_train(
    db: Session,
    train: Train,
    pos: TrainPosition,
    previous_predicted_delay: float | None = None,
    new_predicted_delay: float | None = None,
) -> list[Alert]:
    """Generate operational alerts when delay, ETA shift, or approaching-station conditions trigger."""
    created: list[Alert] = []

    def _has_open_alert(alert_type: str, station_code: str | None = None) -> bool:
        q = db.query(Alert).filter(
            Alert.train_number == train.train_number,
            Alert.alert_type == alert_type,
            Alert.is_acknowledged.is_(False),
        )
        if station_code:
            q = q.filter(Alert.station_code == station_code)
        return q.first() is not None

    # 1. Delay alerts
    if pos.current_delay_min > 20.0 and not _has_open_alert("DELAY", pos.next_station_code):
        a = Alert(
            train_number=train.train_number,
            alert_type="DELAY",
            severity="critical",
            title=f"Major Delay: {train.train_name} (+{pos.current_delay_min:.0f} min)",
            message=(
                f"Simulated status shows train {train.train_number} running {pos.current_delay_min:.1f} min late "
                f"en route to {pos.next_station_code}. Weather: {pos.weather_condition}; "
                f"Congestion index: {pos.congestion_index:.2f}."
            ),
            station_code=pos.next_station_code,
            delay_min=round(pos.current_delay_min, 1),
            data_source="SIMULATED_DEMO",
        )
        db.add(a)
        created.append(a)
    elif 5.0 < pos.current_delay_min <= 20.0 and not _has_open_alert("DELAY", pos.next_station_code):
        a = Alert(
            train_number=train.train_number,
            alert_type="DELAY",
            severity="warning",
            title=f"Minor Delay: {train.train_name} (+{pos.current_delay_min:.0f} min)",
            message=(
                f"Simulated status shows train {train.train_number} slightly behind schedule by "
                f"{pos.current_delay_min:.1f} min approaching {pos.next_station_code}."
            ),
            station_code=pos.next_station_code,
            delay_min=round(pos.current_delay_min, 1),
            data_source="SIMULATED_DEMO",
        )
        db.add(a)
        created.append(a)

    # 2. Significant ETA shift alert
    if (
        previous_predicted_delay is not None
        and new_predicted_delay is not None
        and abs(new_predicted_delay - previous_predicted_delay) >= 5.0
    ):
        diff = new_predicted_delay - previous_predicted_delay
        direction = "increased" if diff > 0 else "improved"
        a = Alert(
            train_number=train.train_number,
            alert_type="ETA_SHIFT",
            severity="warning" if diff > 0 else "info",
            title=f"ETA Shift ({direction}): {train.train_number} ({diff:+.1f} min)",
            message=(
                f"Predicted arrival delay at {pos.next_station_code} {direction} from "
                f"{previous_predicted_delay:.1f} min to {new_predicted_delay:.1f} min."
            ),
            station_code=pos.next_station_code,
            delay_min=round(new_predicted_delay, 1),
            data_source="SIMULATED_DEMO",
        )
        db.add(a)
        created.append(a)

    # 3. Approaching station alert (<= 55 km remaining)
    if pos.distance_to_next_km <= 55.0 and not _has_open_alert("APPROACHING", pos.next_station_code):
        a = Alert(
            train_number=train.train_number,
            alert_type="APPROACHING",
            severity="info",
            title=f"Approaching {pos.next_station_code}: {train.train_name}",
            message=(
                f"Train {train.train_number} is approximately {pos.distance_to_next_km:.1f} km from "
                f"{pos.next_station_code} at {pos.current_speed_kmh:.0f} km/h (simulated telemetry)."
            ),
            station_code=pos.next_station_code,
            delay_min=round(pos.current_delay_min, 1),
            data_source="SIMULATED_DEMO",
        )
        db.add(a)
        created.append(a)

    return created


def seed_initial_alerts(db: Session) -> None:
    if db.query(Alert).count() > 0:
        return
    trains = db.query(Train).all()
    for train in trains:
        if train.position:
            regenerate_alerts_for_train(db, train, train.position)
    # Add one explicit ETA_SHIFT example so all 3 alert types are visible immediately on demo load
    t_22953 = db.query(Train).filter(Train.train_number == "22953").first()
    if t_22953 and t_22953.position:
        db.add(Alert(
            train_number="22953",
            alert_type="ETA_SHIFT",
            severity="warning",
            title="ETA Shift (increased): 22953 (+7.4 min)",
            message="ML model revised arrival estimate for ST upward by 7.4 min due to elevated rain severity and corridor congestion.",
            station_code=t_22953.position.next_station_code,
            delay_min=round(t_22953.position.current_delay_min + 7.4, 1),
            data_source="SIMULATED_DEMO",
        ))
    db.commit()
