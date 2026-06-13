from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class BrainData(BaseModel):
    id: Optional[str] = None
    identity_text: str = ""
    persona_rules: List[str] = []
    donts: List[str] = []
    communication_style: str = ""
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class BrainUpdateRequest(BaseModel):
    identity_text: Optional[str] = None
    persona_rules: Optional[List[str]] = None
    donts: Optional[List[str]] = None
    communication_style: Optional[str] = None
