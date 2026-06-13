from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from enum import Enum


class DemoRecommendation(str, Enum):
    ready = "ready"
    caution = "caution"
    not_ready = "not_ready"


class DemoPlanStage(BaseModel):
    stage: str
    content: str


class DemoPlanResponse(BaseModel):
    id: str
    project_id: str
    stage: str
    content: str
    readiness_score: Optional[int]
    recommendation: Optional[DemoRecommendation]
    created_at: datetime


class DemoGenerateRequest(BaseModel):
    project_id: str


class DemoPlanGroup(BaseModel):
    """Semua stages dari satu sesi generate, dikelompokkan."""
    generated_at: datetime
    readiness_score: Optional[int]
    recommendation: Optional[DemoRecommendation]
    stages: list[DemoPlanStage]
