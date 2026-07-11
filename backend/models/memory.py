from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
from enum import Enum


class ContextType(str, Enum):
    call = "call"
    chat = "chat"
    training = "training"
    manual = "manual"
    import_conv = "import"


class MemoryCreate(BaseModel):
    project_id: Optional[str] = None
    context_type: ContextType
    content: str
    importance_score: float = 0.5


class Memory(BaseModel):
    id: str
    project_id: Optional[str]
    context_type: str
    content: str
    importance_score: float
    created_at: Optional[datetime] = None


class MemorySearchResult(BaseModel):
    id: str
    project_id: Optional[str]
    context_type: str
    content: str
    importance_score: float
    similarity: float
