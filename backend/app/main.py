"""TrackETA — FastAPI Application Entrypoint.

Serves REST APIs and a WebSocket live telemetry stream backed by
SQLite + SQLAlchemy + Scikit-learn RandomForestRegressor (SIMULATED DEMO DATA).
"""

from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.database import SessionLocal, init_db
from app.ml.predictor import predictor_service
from app.routes import admin, alerts, analytics, predictions, trains
from app.services.seed_service import seed_database
from app.services.simulation_service import advance_simulation_tick


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
        predictor_service.load_or_train(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="TrackETA — Railway Train ETA Prediction API",
    description=(
        "Hackathon MVP REST & WebSocket API for railway ETA prediction using "
        "simulated demo data, historical delay regression (Baseline + Random Forest), "
        "and SQLite storage. **All telemetry is SIMULATED DEMO DATA, not live Indian Railways feeds.**"
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(trains.router)
app.include_router(analytics.router)
app.include_router(alerts.router)
app.include_router(predictions.router)
app.include_router(admin.router)


@app.get("/", tags=["Health"])
def root():
    return {
        "service": "TrackETA",
        "version": "1.0.0",
        "data_source": "SIMULATED_DEMO",
        "docs": "/docs",
        "notice": "Simulated railway demonstration data only.",
    }


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "data_source": "SIMULATED_DEMO",
        "ml_model_ready": predictor_service.is_ready(),
        "model_metrics": predictor_service.latest_rf_metrics,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.websocket("/ws/live")
async def websocket_live_feed(websocket: WebSocket):
    """Push simulated train telemetry updates every 6 seconds."""
    await websocket.accept()
    try:
        while True:
            await asyncio.sleep(12)
            db = SessionLocal()
            try:
                updates = advance_simulation_tick(db)
                payload = {
                    "type": "TELEMETRY_TICK",
                    "data_source": "SIMULATED_DEMO",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "trains": updates,
                }
            finally:
                db.close()
            await websocket.send_text(json.dumps(payload))
    except WebSocketDisconnect:
        return
    except Exception:
        return
