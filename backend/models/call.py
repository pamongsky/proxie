from pydantic import BaseModel
from typing import List, Optional, Any
from datetime import datetime
from enum import Enum


class ToneIndicator(str, Enum):
    positive = "positive"
    neutral = "neutral"
    skeptical = "skeptical"
    frustrated = "frustrated"


class WarningType(str, Enum):
    scope_creep = "scope_creep"
    red_flag = "red_flag"
    rate_negotiation = "rate_negotiation"
    objection = "objection"
    behavior = "behavior"


class Warning(BaseModel):
    type: WarningType
    message: str
    strategy: str


class Suggestion(BaseModel):
    suggestion_id: str
    indonesian: str
    english: str
    tone_indicator: ToneIndicator
    warning: Optional[Warning] = None


class CallSessionResponse(BaseModel):
    id: str
    project_id: str
    started_at: datetime
    ended_at: Optional[datetime]
    status: str
    summary: str
    action_items: List[Any]
    follow_up_email: str
    duration_seconds: Optional[int]


class CallWarningResponse(BaseModel):
    id: str
    session_id: str
    project_id: str
    warning_type: WarningType
    message: str
    strategy: str
    transcript_snippet: Optional[str]
    created_at: datetime
