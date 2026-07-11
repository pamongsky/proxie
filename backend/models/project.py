from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from enum import Enum


class ProjectStatus(str, Enum):
    active = "active"
    on_hold = "on_hold"
    completed = "completed"
    cancelled = "cancelled"


class ProjectCreate(BaseModel):
    title: str
    client_name: str
    description: str = ""
    tech_stack: List[str] = []
    rate: Optional[float] = None
    currency: str = "USD"
    deadline: Optional[datetime] = None
    notes: str = ""
    raw_input: Optional[str] = None


class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    client_name: Optional[str] = None
    description: Optional[str] = None
    tech_stack: Optional[List[str]] = None
    rate: Optional[float] = None
    currency: Optional[str] = None
    deadline: Optional[datetime] = None
    status: Optional[ProjectStatus] = None
    notes: Optional[str] = None
    description_summary: Optional[str] = None


class ProjectResponse(BaseModel):
    id: str
    title: str
    client_name: str
    description: str
    tech_stack: List[str]
    rate: Optional[float]
    currency: str
    deadline: Optional[datetime]
    status: ProjectStatus
    health_score: int
    last_contact_at: Optional[datetime]
    notes: str
    description_summary: str = ""
    created_at: datetime
    updated_at: datetime


class ProjectAnalyzeRequest(BaseModel):
    raw_input: str


class ProjectAnalyzeResponse(BaseModel):
    title: str
    client_name: str
    description: str
    tech_stack: List[str]
    rate: Optional[float]
    currency: str
    deadline: Optional[str]
    notes: str
