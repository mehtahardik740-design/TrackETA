"""Alerts API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Alert, Train

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.get("")
def list_alerts(
    severity: str | None = Query(default=None),
    alert_type: str | None = Query(default=None),
    include_acknowledged: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    query = db.query(Alert)
    if severity and severity.lower() != "all":
        query = query.filter(Alert.severity == severity.lower())
    if alert_type and alert_type.lower() != "all":
        query = query.filter(Alert.alert_type == alert_type.upper())
    if not include_acknowledged:
        query = query.filter(Alert.is_acknowledged.is_(False))

    alerts = query.order_by(Alert.is_acknowledged.asc(), Alert.created_at.desc()).limit(100).all()
    train_names = {t.train_number: t.train_name for t in db.query(Train).all()}

    return {
        "data_source": "SIMULATED_DEMO",
        "count": len(alerts),
        "unacknowledged_count": sum(1 for a in alerts if not a.is_acknowledged),
        "alerts": [
            {
                "id": a.id,
                "train_number": a.train_number,
                "train_name": train_names.get(a.train_number, a.train_number),
                "alert_type": a.alert_type,
                "severity": a.severity,
                "title": a.title,
                "message": a.message,
                "station_code": a.station_code,
                "delay_min": a.delay_min,
                "is_acknowledged": a.is_acknowledged,
                "data_source": a.data_source,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in alerts
        ],
    }


@router.patch("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found.")
    alert.is_acknowledged = True
    db.commit()
    return {"status": "ok", "id": alert.id, "is_acknowledged": True}
