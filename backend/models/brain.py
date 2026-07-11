from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class DontRule(BaseModel):
    rule: str
    type: str = "never_answer"  # "never_answer" | "ask_first"


class SensitiveField(BaseModel):
    field: str  # nama field yang sensitif, e.g. "status kuliah"
    description: str  # deskripsi detail, e.g. "Masih semester 9, terlambat 1 tahun"


class BrainData(BaseModel):
    id: Optional[str] = None
    identity_text: str = ""
    persona_rules: List[str] = []
    donts: List[DontRule] = []
    communication_style: str = ""
    personal_context: str = ""
    work_style: str = ""
    availability: str = ""
    sensitive_fields: List[SensitiveField] = []
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class BrainUpdateRequest(BaseModel):
    identity_text: Optional[str] = None
    persona_rules: Optional[List[str]] = None
    donts: Optional[List[DontRule]] = None
    communication_style: Optional[str] = None
    personal_context: Optional[str] = None
    work_style: Optional[str] = None
    availability: Optional[str] = None
    sensitive_fields: Optional[List[SensitiveField]] = None
