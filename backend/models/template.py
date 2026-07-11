from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TemplateCreate(BaseModel):
    title: str
    label: str
    content: str


class TemplateUpdate(BaseModel):
    title: Optional[str] = None
    label: Optional[str] = None
    content: Optional[str] = None


class TemplateResponse(BaseModel):
    id: str
    title: str
    label: str
    content: str
    created_at: datetime
    updated_at: datetime
