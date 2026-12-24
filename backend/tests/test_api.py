"""Automated API, DB, ML prediction, and CSV upload tests for TrackETA."""

from __future__ import annotations

import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_ml_ready(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "healthy"
    assert body["data_source"] == "SIMULATED_DEMO"
    assert body["ml_model_ready"] is True
    assert "mae_min" in body["model_metrics"]
    assert "rmse_min" in body["model_metrics"]


def test_list_and_search_trains(client):
    res = client.get("/api/trains")
    assert res.status_code == 200
    data = res.json()
    assert data["count"] >= 8
    nums = [t["train_number"] for t in data["trains"]]
    assert "12951" in nums
    assert "22953" in nums
    assert "12009" in nums

    # Search by name
    res2 = client.get("/api/trains?search=Rajdhani")
    assert res2.status_code == 200
    assert all("Rajdhani" in t["train_name"] for t in res2.json()["trains"])

    # Search by number
    res3 = client.get("/api/trains?search=22953")
    assert res3.status_code == 200
    assert res3.json()["count"] == 1
    assert res3.json()["trains"][0]["train_name"] == "Gujarat Express"


def test_train_detail_route_position_eta_upcoming(client):
    detail = client.get("/api/trains/12951")
    assert detail.status_code == 200
    d_json = detail.json()
    assert d_json["train"]["train_number"] == "12951"
    assert len(d_json["route"]) >= 5
    assert len(d_json["upcoming_stations"]) >= 1

    route = client.get("/api/trains/12951/route")
    assert route.status_code == 200
    assert route.json()["total_distance_km"] == 1384.0

    pos = client.get("/api/trains/12951/position")
    assert pos.status_code == 200
    assert pos.json()["is_simulated"] is True
    assert 18.0 < pos.json()["latitude"] < 30.0

    eta = client.get("/api/trains/12951/eta")
    assert eta.status_code == 200
    eta_json = eta.json()
    assert "predicted_eta" in eta_json
    assert "baseline_eta" in eta_json
    assert len(eta_json["factors"]) >= 4

    upcoming = client.get("/api/trains/12951/upcoming-stations")
    assert upcoming.status_code == 200
    assert upcoming.json()["count"] >= 1


def test_train_not_found_error_handling(client):
    res = client.get("/api/trains/99999")
    assert res.status_code == 404
    assert "not found" in res.json()["detail"].lower()


def test_analytics_and_model_performance(client):
    summary = client.get("/api/analytics/summary")
    assert summary.status_code == 200
    kpis = summary.json()["kpis"]
    assert kpis["total_trains"] >= 8
    assert kpis["on_time_trains"] + kpis["total_delayed"] == kpis["total_trains"]

    delays = client.get("/api/analytics/delays")
    assert delays.status_code == 200
    assert delays.json()["total_historical_records"] >= 1000
    assert len(delays.json()["factor_breakdown"]) == 4

    perf = client.get("/api/analytics/model-performance")
    assert perf.status_code == 200
    rf = perf.json()["active_models"]["random_forest"]
    base = perf.json()["active_models"]["baseline"]
    assert rf["mae_min"] >= 0
    assert rf["rmse_min"] >= rf["mae_min"]
    # Random Forest should outperform simple baseline on our dataset
    assert rf["mae_min"] < base["mae_min"]
    assert len(perf.json()["feature_importances"]) >= 5


def test_predict_endpoint_and_validation(client):
    payload = {
        "train_number": "12951",
        "scheduled_arrival": "22:30",
        "current_delay_min": 12.0,
        "distance_to_next_km": 180.0,
        "train_speed_kmh": 82.0,
        "weather_condition": "Rain",
        "congestion_index": 0.65,
        "speed_restriction_min": 3.0,
        "operational_delay_min": 2.0,
    }
    res = client.post("/api/predict", json=payload)
    assert res.status_code == 200
    out = res.json()
    assert out["predicted_delay_min"] >= 0
    assert out["model_name"] == "RandomForestRegressor"
    source_types = {f["source_type"] for f in out["factors"]}
    assert "OBSERVED_INPUT" in source_types
    assert "SIMULATED_ESTIMATE" in source_types

    # Bad time format should return 400
    bad = dict(payload)
    bad["scheduled_arrival"] = "99:99"
    res_bad = client.post("/api/predict", json=bad)
    assert res_bad.status_code == 400


def test_alerts_and_acknowledge(client):
    res = client.get("/api/alerts")
    assert res.status_code == 200
    alerts = res.json()["alerts"]
    assert len(alerts) >= 1
    first_id = alerts[0]["id"]
    ack = client.patch(f"/api/alerts/{first_id}/acknowledge")
    assert ack.status_code == 200
    assert ack.json()["is_acknowledged"] is True


def test_csv_upload_and_error_handling(client):
    # Invalid extension
    res_bad_ext = client.post(
        "/api/upload-dataset",
        files={"file": ("bad.txt", b"hello", "text/plain")},
    )
    assert res_bad_ext.status_code == 400

    # Invalid schema
    res_bad_schema = client.post(
        "/api/upload-dataset",
        files={"file": ("invalid.csv", b"col_a,col_b\n1,2\n", "text/csv")},
    )
    assert res_bad_schema.status_code == 400

    # Valid historical delays upload (without retrain to keep test fast)
    csv_content = (
        "train_number,from_station,to_station,journey_date,scheduled_arrival,actual_arrival,"
        "distance_km,prior_delay_min,arrival_delay_min,weather_condition,congestion_index\n"
        "12951,BRC,RTM,2026-12-23,2026-12-23 23:00,2026-12-23 23:08,261,5,8,Clear,0.35\n"
    ).encode("utf-8")
    res_ok = client.post(
        "/api/upload-dataset?retrain=false",
        files={"file": ("extra_delays.csv", csv_content, "text/csv")},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["dataset_type"] == "historical_delays"
    assert res_ok.json()["rows_inserted"] == 1


def test_simulation_tick_and_admin_records(client):
    tick = client.post("/api/simulate/tick")
    assert tick.status_code == 200
    assert tick.json()["updated_trains"] >= 8

    recs = client.get("/api/admin/records?table=trains")
    assert recs.status_code == 200
    assert recs.json()["table_counts"]["trains"] >= 8
