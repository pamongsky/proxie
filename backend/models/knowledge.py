from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from enum import Enum


class KBTab(str, Enum):
    development = "development"
    testing = "testing"
    deployment = "deployment"
    maintenance = "maintenance"
    changelog = "changelog"


class KnowledgeBaseResponse(BaseModel):
    id: str
    project_id: str
    tab: KBTab
    content: str
    overall_confidence_score: Optional[int]
    is_processed: bool
    created_at: datetime
    updated_at: datetime


class KnowledgeBaseUpdate(BaseModel):
    content: str


class KBImageResponse(BaseModel):
    id: str
    project_id: str
    tab: KBTab
    image_url: str
    filename: str
    ai_description: str
    is_processed: bool
    display_order: int
    created_at: datetime


class KBProcessRequest(BaseModel):
    tab: KBTab


class KBImageAnalyzeResponse(BaseModel):
    id: str
    ai_description: str
    is_processed: bool


class KBTabSummary(BaseModel):
    tab: KBTab
    content: str
    is_processed: bool
    image_count: int
    images: list[KBImageResponse] = []
