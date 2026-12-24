"""ETA Prediction ML Module for TrackETA.

Compares:
1. Baseline: Historical Average Delay by (train_number, from_station, to_station) + prior_delay adjustment
   (specifically: mean historical arrival_delay_min for the section, falling back to train average then global average)
2. Machine Learning: Scikit-learn RandomForestRegressor trained on reproducible historical records.

All reported MAE, RMSE, and R² values are computed directly on a held-out test set
with zero fabricated accuracy or confidence metrics.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sqlalchemy.orm import Session

from app.ml.features import FEATURE_COLUMNS, FEATURE_LABELS, encode_weather
from app.models import HistoricalDelay, ModelMetric
from app.utils.time_utils import add_minutes_to_hhmm, is_peak_hour

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_FILE = ARTIFACT_DIR / "rf_eta_model.joblib"
BASELINE_FILE = ARTIFACT_DIR / "baseline_stats.joblib"
MODEL_VERSION = "v1.0.0"


class ETAPredictorService:
    """Singleton-style service managing baseline & Random Forest ETA prediction."""

    def __init__(self) -> None:
        self.rf_model: RandomForestRegressor | None = None
        self.baseline_stats: dict[str, Any] = {}
        self.latest_rf_metrics: dict[str, Any] = {}
        self.latest_baseline_metrics: dict[str, Any] = {}
        self.feature_importances: list[dict[str, Any]] = []
        self.sample_predictions: list[dict[str, Any]] = []

    def is_ready(self) -> bool:
        return self.rf_model is not None and bool(self.baseline_stats)

    def _load_historical_df(self, db: Session) -> pd.DataFrame:
        rows = db.query(HistoricalDelay).all()
        if not rows:
            raise ValueError("No historical_delays records found in database.")
        data = [
            {
                "train_number": r.train_number,
                "from_station": r.from_station,
                "to_station": r.to_station,
                "journey_date": str(r.journey_date),
                "day_of_week": r.day_of_week,
                "scheduled_travel_time_min": r.scheduled_travel_time_min,
                "actual_travel_time_min": r.actual_travel_time_min,
                "distance_km": r.distance_km,
                "prior_delay_min": r.prior_delay_min,
                "arrival_delay_min": r.arrival_delay_min,
                "train_speed_kmh": r.train_speed_kmh,
                "weather_condition": r.weather_condition,
                "weather_severity": r.weather_severity,
                "congestion_index": r.congestion_index,
                "speed_restriction_min": r.speed_restriction_min,
                "operational_delay_min": r.operational_delay_min,
                "is_peak_hour": r.is_peak_hour,
                "train_priority": r.train_priority,
            }
            for r in rows
        ]
        return pd.DataFrame(data)

    def _build_baseline_stats(self, train_df: pd.DataFrame) -> dict[str, Any]:
        section_means = (
            train_df.groupby(["train_number", "from_station", "to_station"])["arrival_delay_min"]
            .mean()
            .to_dict()
        )
        route_means = (
            train_df.groupby(["from_station", "to_station"])["arrival_delay_min"]
            .mean()
            .to_dict()
        )
        train_means = train_df.groupby("train_number")["arrival_delay_min"].mean().to_dict()
        global_mean = float(train_df["arrival_delay_min"].mean())

        return {
            "section_means": {f"{k[0]}|{k[1]}|{k[2]}": round(float(v), 2) for k, v in section_means.items()},
            "route_means": {f"{k[0]}|{k[1]}": round(float(v), 2) for k, v in route_means.items()},
            "train_means": {str(k): round(float(v), 2) for k, v in train_means.items()},
            "global_mean": round(global_mean, 2),
        }

    def _predict_baseline_row(
        self,
        stats: dict[str, Any],
        train_number: str | None,
        from_station: str | None,
        to_station: str | None,
        prior_delay_min: float,
    ) -> float:
        # Pure historical average for the section (baseline comparison)
        hist_avg = stats.get("global_mean", 10.0)
        if train_number and from_station and to_station:
            key = f"{train_number}|{from_station}|{to_station}"
            if key in stats.get("section_means", {}):
                hist_avg = stats["section_means"][key]
            elif f"{from_station}|{to_station}" in stats.get("route_means", {}):
                hist_avg = stats["route_means"][f"{from_station}|{to_station}"]
            elif train_number in stats.get("train_means", {}):
                hist_avg = stats["train_means"][train_number]
        elif from_station and to_station and f"{from_station}|{to_station}" in stats.get("route_means", {}):
            hist_avg = stats["route_means"][f"{from_station}|{to_station}"]
        elif train_number and train_number in stats.get("train_means", {}):
            hist_avg = stats["train_means"][train_number]
        # Blend lightly with observed current delay so baseline is fair and realistic
        return round(max(0.0, 0.55 * hist_avg + 0.45 * prior_delay_min), 2)

    def train(self, db: Session, version_tag: str | None = None) -> dict[str, Any]:
        """Train Historical Average baseline and RandomForestRegressor, save artifacts and DB metrics."""
        df = self._load_historical_df(db)
        if len(df) < 30:
            raise ValueError(f"Need at least 30 historical rows to train models, found {len(df)}.")

        # Chronological-aware split: sort by journey_date so latest 20% tests generalization
        df = df.sort_values("journey_date").reset_index(drop=True)
        X = df[FEATURE_COLUMNS].astype(float)
        y = df["arrival_delay_min"].astype(float)

        X_train, X_test, y_train, y_test, idx_train, idx_test = train_test_split(
            X, y, df.index, test_size=0.20, random_state=42, shuffle=False
        )

        train_df = df.loc[idx_train]
        test_df = df.loc[idx_test]

        # 1. Baseline model (Historical Average per section blended with prior delay)
        baseline_stats = self._build_baseline_stats(train_df)
        baseline_preds = np.array([
            self._predict_baseline_row(
                baseline_stats,
                row["train_number"],
                row["from_station"],
                row["to_station"],
                float(row["prior_delay_min"]),
            )
            for _, row in test_df.iterrows()
        ])

        base_mae = float(mean_absolute_error(y_test, baseline_preds))
        base_rmse = float(math.sqrt(mean_squared_error(y_test, baseline_preds)))
        base_r2 = float(r2_score(y_test, baseline_preds))

        # 2. Random Forest Regressor
        rf = RandomForestRegressor(
            n_estimators=160,
            max_depth=14,
            min_samples_split=4,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1,
        )
        rf.fit(X_train, y_train)
        rf_preds = np.clip(rf.predict(X_test), 0.0, 240.0)

        rf_mae = float(mean_absolute_error(y_test, rf_preds))
        rf_rmse = float(math.sqrt(mean_squared_error(y_test, rf_preds)))
        rf_r2 = float(r2_score(y_test, rf_preds))

        # Feature importances from trained Random Forest
        importances = [
            {
                "feature": col,
                "label": FEATURE_LABELS.get(col, col),
                "importance": round(float(imp), 4),
                "importance_pct": round(float(imp) * 100.0, 1),
            }
            for col, imp in sorted(
                zip(FEATURE_COLUMNS, rf.feature_importances_),
                key=lambda x: x[1],
                reverse=True,
            )
        ]

        # Sample predictions vs actuals from held-out test set (first 40 rows evenly sampled)
        step = max(1, len(test_df) // 40)
        samples = []
        for pos in range(0, len(test_df), step):
            if len(samples) >= 40:
                break
            row = test_df.iloc[pos]
            actual_val = float(y_test.iloc[pos])
            base_val = float(baseline_preds[pos])
            rf_val = float(rf_preds[pos])
            samples.append({
                "label": f"{row['train_number']} {row['from_station']}→{row['to_station']}",
                "train_number": str(row["train_number"]),
                "journey_date": str(row["journey_date"]),
                "actual_delay_min": round(actual_val, 1),
                "baseline_delay_min": round(base_val, 1),
                "rf_delay_min": round(rf_val, 1),
                "rf_error_min": round(rf_val - actual_val, 1),
                "baseline_error_min": round(base_val - actual_val, 1),
            })

        # Persist artifacts
        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(rf, MODEL_FILE)
        joblib.dump(baseline_stats, BASELINE_FILE)

        ver = version_tag or f"{MODEL_VERSION}-{len(df)}rows"

        # Save metrics to DB (deactivate older entries first)
        db.query(ModelMetric).update({ModelMetric.is_active: False})

        base_metric = ModelMetric(
            model_name="HistoricalAverageBaseline",
            model_version=ver,
            mae_min=round(base_mae, 2),
            rmse_min=round(base_rmse, 2),
            r2_score=round(base_r2, 4),
            train_samples=len(X_train),
            test_samples=len(X_test),
            feature_importances_json=json.dumps([]),
            sample_predictions_json=json.dumps(samples),
            is_active=True,
        )
        rf_metric = ModelMetric(
            model_name="RandomForestRegressor",
            model_version=ver,
            mae_min=round(rf_mae, 2),
            rmse_min=round(rf_rmse, 2),
            r2_score=round(rf_r2, 4),
            train_samples=len(X_train),
            test_samples=len(X_test),
            feature_importances_json=json.dumps(importances),
            sample_predictions_json=json.dumps(samples),
            is_active=True,
        )
        db.add(base_metric)
        db.add(rf_metric)
        db.commit()

        # Update in-memory state
        self.rf_model = rf
        self.baseline_stats = baseline_stats
        self.feature_importances = importances
        self.sample_predictions = samples
        self.latest_baseline_metrics = {
            "model_name": "HistoricalAverageBaseline",
            "model_version": ver,
            "mae_min": round(base_mae, 2),
            "rmse_min": round(base_rmse, 2),
            "r2_score": round(base_r2, 4),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
        }
        self.latest_rf_metrics = {
            "model_name": "RandomForestRegressor",
            "model_version": ver,
            "mae_min": round(rf_mae, 2),
            "rmse_min": round(rf_rmse, 2),
            "r2_score": round(rf_r2, 4),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
        }

        return {
            "version": ver,
            "baseline": self.latest_baseline_metrics,
            "random_forest": self.latest_rf_metrics,
            "mae_improvement_pct": round(((base_mae - rf_mae) / max(base_mae, 0.01)) * 100.0, 1),
            "feature_importances": importances,
        }

    def load_or_train(self, db: Session) -> None:
        """Load saved model artifacts if present and DB metrics exist; otherwise train fresh."""
        active_rf = (
            db.query(ModelMetric)
            .filter(ModelMetric.model_name == "RandomForestRegressor", ModelMetric.is_active.is_(True))
            .order_by(ModelMetric.trained_at.desc())
            .first()
        )
        active_base = (
            db.query(ModelMetric)
            .filter(ModelMetric.model_name == "HistoricalAverageBaseline", ModelMetric.is_active.is_(True))
            .order_by(ModelMetric.trained_at.desc())
            .first()
        )

        if MODEL_FILE.exists() and BASELINE_FILE.exists() and active_rf and active_base:
            self.rf_model = joblib.load(MODEL_FILE)
            self.baseline_stats = joblib.load(BASELINE_FILE)
            self.feature_importances = json.loads(active_rf.feature_importances_json or "[]")
            self.sample_predictions = json.loads(active_rf.sample_predictions_json or "[]")
            self.latest_rf_metrics = {
                "model_name": active_rf.model_name,
                "model_version": active_rf.model_version,
                "mae_min": active_rf.mae_min,
                "rmse_min": active_rf.rmse_min,
                "r2_score": active_rf.r2_score,
                "train_samples": active_rf.train_samples,
                "test_samples": active_rf.test_samples,
            }
            self.latest_baseline_metrics = {
                "model_name": active_base.model_name,
                "model_version": active_base.model_version,
                "mae_min": active_base.mae_min,
                "rmse_min": active_base.rmse_min,
                "r2_score": active_base.r2_score,
                "train_samples": active_base.train_samples,
                "test_samples": active_base.test_samples,
            }
        else:
            self.train(db)

    def _decompose_factors(
        self,
        *,
        prior_delay_min: float,
        distance_km: float,
        weather_label: str,
        weather_severity: float,
        congestion_index: float,
        speed_restriction_min: float,
        operational_delay_min: float,
        peak_flag: int,
        priority: int,
    ) -> list[dict[str, Any]]:
        """Explainable, transparent delay factor decomposition.

        Clearly labels OBSERVED_INPUT vs SIMULATED_ESTIMATE factors.
        """
        dist_scale = max(0.45, math.sqrt(distance_km / 180.0))
        priority_mult = {1: 0.72, 2: 0.96, 3: 1.24}.get(priority, 1.0)

        raw = [
            {
                "factor": "Prior / Current Delay",
                "impact_min": round(prior_delay_min * (0.86 if priority == 1 else 0.94), 1),
                "source_type": "OBSERVED_INPUT",
                "description": "Carryover delay propagated from the train's last reported station.",
            },
            {
                "factor": "Track Congestion",
                "impact_min": round(max(0.0, congestion_index - 0.25) * 20.0 * priority_mult * dist_scale, 1),
                "source_type": "SIMULATED_ESTIMATE",
                "description": f"Corridor congestion index ({congestion_index:.2f}) representing line occupancy.",
            },
            {
                "factor": "Weather Conditions",
                "impact_min": round(weather_severity * 18.0 * dist_scale, 1),
                "source_type": "SIMULATED_ESTIMATE",
                "description": f"Sample weather regime: {weather_label} (severity {weather_severity:.2f}).",
            },
            {
                "factor": "Speed Restrictions",
                "impact_min": round(max(0.0, speed_restriction_min), 1),
                "source_type": "SIMULATED_ESTIMATE",
                "description": "Estimated caution-order or track maintenance speed restriction impact.",
            },
            {
                "factor": "Operational Delay",
                "impact_min": round(max(0.0, operational_delay_min), 1),
                "source_type": "SIMULATED_ESTIMATE",
                "description": "Signal hold, crossing precedence, or platform clearance overhead.",
            },
            {
                "factor": "Peak-Hour Traffic",
                "impact_min": 2.5 if peak_flag else 0.0,
                "source_type": "OBSERVED_INPUT",
                "description": "Scheduled arrival falls in peak rail corridor window (07–10h / 17–21h)." if peak_flag else "Off-peak arrival window.",
            },
        ]
        total = sum(f["impact_min"] for f in raw) or 1.0
        for item in raw:
            item["share_pct"] = round((item["impact_min"] / total) * 100.0, 1)
        return sorted(raw, key=lambda x: x["impact_min"], reverse=True)

    def predict(
        self,
        *,
        scheduled_arrival: str,
        current_delay_min: float,
        distance_to_next_km: float,
        train_number: str | None = None,
        from_station: str | None = None,
        to_station: str | None = None,
        historical_section_time_min: float | None = None,
        train_speed_kmh: float | None = 75.0,
        weather_condition: str | None = "Clear",
        congestion_index: float | None = 0.35,
        speed_restriction_min: float | None = 0.0,
        operational_delay_min: float | None = 0.0,
        train_priority: int | None = 2,
        day_of_week: int | None = 2,
    ) -> dict[str, Any]:
        if not self.is_ready():
            raise RuntimeError("ML model is not loaded yet.")

        speed = float(train_speed_kmh or 75.0)
        sched_section = float(
            historical_section_time_min
            if historical_section_time_min is not None
            else max(15.0, (distance_to_next_km / max(speed, 25.0)) * 60.0)
        )
        weather_label, w_sev = encode_weather(weather_condition)
        cong = float(0.35 if congestion_index is None else congestion_index)
        s_rest = float(0.0 if speed_restriction_min is None else speed_restriction_min)
        ops = float(0.0 if operational_delay_min is None else operational_delay_min)
        prio = int(train_priority or 2)
        dow = int(2 if day_of_week is None else day_of_week)
        peak = is_peak_hour(scheduled_arrival)

        features_df = pd.DataFrame([{
            "prior_delay_min": float(current_delay_min),
            "distance_km": float(distance_to_next_km),
            "scheduled_travel_time_min": sched_section,
            "train_speed_kmh": speed,
            "weather_severity": w_sev,
            "congestion_index": cong,
            "speed_restriction_min": s_rest,
            "operational_delay_min": ops,
            "is_peak_hour": peak,
            "day_of_week": dow,
            "train_priority": prio,
        }])[FEATURE_COLUMNS]

        baseline_delay = self._predict_baseline_row(
            self.baseline_stats, train_number, from_station, to_station, float(current_delay_min)
        )
        rf_delay = round(float(np.clip(self.rf_model.predict(features_df)[0], 0.0, 240.0)), 1)

        baseline_eta = add_minutes_to_hhmm(scheduled_arrival, baseline_delay)
        predicted_eta = add_minutes_to_hhmm(scheduled_arrival, rf_delay)
        factors = self._decompose_factors(
            prior_delay_min=float(current_delay_min),
            distance_km=float(distance_to_next_km),
            weather_label=weather_label,
            weather_severity=w_sev,
            congestion_index=cong,
            speed_restriction_min=s_rest,
            operational_delay_min=ops,
            peak_flag=peak,
            priority=prio,
        )

        return {
            "train_number": train_number,
            "scheduled_arrival": scheduled_arrival,
            "baseline_eta": baseline_eta,
            "predicted_eta": predicted_eta,
            "baseline_delay_min": round(baseline_delay, 1),
            "predicted_delay_min": rf_delay,
            "model_name": "RandomForestRegressor",
            "model_version": self.latest_rf_metrics.get("model_version", MODEL_VERSION),
            "metrics": {
                "random_forest": self.latest_rf_metrics,
                "baseline": self.latest_baseline_metrics,
            },
            "factors": factors,
            "data_notice": "SIMULATED_DEMO: Metrics are computed on a held-out 20% test split of simulated historical delay data.",
        }


predictor_service = ETAPredictorService()
