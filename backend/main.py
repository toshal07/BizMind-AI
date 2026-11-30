from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
import math

app = FastAPI(
    title="BizMind AI — Python FastAPI ML & Data Science Service",
    version="1.0.0",
    description="Deterministic forecasting, anomaly detection, and Monte Carlo analytics microservice.",
)


class ForecastRequest(BaseModel):
    series: List[float] = Field(..., min_length=6)
    horizon: int = Field(default=6, ge=1, le=24)
    algorithm: str = Field(default="Holt-Winters")


class AnomalyRequest(BaseModel):
    values: List[float] = Field(..., min_length=3)
    threshold_z: float = Field(default=1.65, ge=1.0, le=5.0)


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "service": "bizmind-fastapi-ml"}


@app.post("/api/v1/ml/forecast")
def compute_forecast(req: ForecastRequest) -> Dict[str, Any]:
    y = req.series
    n = len(y)
    split = max(4, n - 3)
    train = y[:split]
    test = y[split:]

    def holt_linear(arr: List[float], steps: int) -> List[float]:
        level = arr[0]
        trend = arr[1] - arr[0] if len(arr) > 1 else 0.0
        alpha, beta = 0.45, 0.25
        for i in range(1, len(arr)):
            prev = level
            level = alpha * arr[i] + (1 - alpha) * (level + trend)
            trend = beta * (level - prev) + (1 - beta) * trend
        return [max(0.0, level + (k + 1) * trend) for k in range(steps)]

    test_preds = holt_linear(train, len(test))
    mae = sum(abs(a - p) for a, p in zip(test, test_preds)) / len(test)
    rmse = math.sqrt(sum((a - p) ** 2 for a, p in zip(test, test_preds)) / len(test))
    mape = sum(abs((a - p) / a) for a, p in zip(test, test_preds) if a != 0) / len(test) * 100.0

    future = holt_linear(y, req.horizon)
    return {
        "algorithm": req.algorithm,
        "metrics": {"mae": round(mae, 2), "rmse": round(rmse, 2), "mape_pct": round(mape, 2)},
        "predictions": [round(v, 2) for v in future],
    }


@app.post("/api/v1/ml/anomalies")
def detect_anomalies(req: AnomalyRequest) -> Dict[str, Any]:
    vals = req.values
    mean = sum(vals) / len(vals)
    std = math.sqrt(sum((v - mean) ** 2 for v in vals) / len(vals)) or 1.0
    flagged = []
    for idx, v in enumerate(vals):
        z = (v - mean) / std
        if abs(z) >= req.threshold_z:
            flagged.append({"index": idx, "value": v, "expected": round(mean, 2), "z_score": round(z, 2)})
    return {"mean": round(mean, 2), "std": round(std, 2), "anomalies": flagged}
