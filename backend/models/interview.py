from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class InterviewSessionCreate(BaseModel):
    session_name: str = ""  # e.g., "Full Stack Engineer Interview"
    platform: str = "custom"  # micro1 | alignerr | custom
    custom_platform: str = ""  # Custom platform name if platform="custom"
    job_description: str = ""
    interview_mode: str = "technical"  # technical | culture


class InterviewSessionUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None
    converted_to_project_id: Optional[str] = None
    description_summary: Optional[str] = None


class InterviewSession(BaseModel):
    id: str
    session_name: str = ""
    platform: str
    custom_platform: str = ""
    job_description: str
    interview_mode: str
    status: str
    session_data: List[dict] = []
    notes: str = ""
    converted_to_project_id: Optional[str] = None
    description_summary: str = ""
    created_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
