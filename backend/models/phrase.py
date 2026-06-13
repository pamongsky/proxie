from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class PhraseCreate(BaseModel):
    label: str
    content_en: str
    content_id: str
    display_order: int = 0


class PhraseUpdate(BaseModel):
    label: Optional[str] = None
    content_en: Optional[str] = None
    content_id: Optional[str] = None
    display_order: Optional[int] = None


class Phrase(BaseModel):
    id: str
    label: str
    content_en: str
    content_id: str
    display_order: int
    created_at: datetime
