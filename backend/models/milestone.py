from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from enum import Enum


class MilestoneStatus(str, Enum):
    pending = "pending"
    completed = "completed"
    overdue = "overdue"


class MilestoneCreate(BaseModel):
    title: str
    description: str = ""
    due_date: datetime


class MilestoneUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    due_date: Optional[datetime] = None
    status: Optional[MilestoneStatus] = None


class MilestoneResponse(BaseModel):
    id: str
    project_id: str
    title: str
    description: str
    due_date: datetime
    status: MilestoneStatus
    completed_at: Optional[datetime]
    created_at: datetime
