from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from enum import Enum


class ChatType(str, Enum):
    assistant = "assistant"
    training = "training"


class ChatRole(str, Enum):
    user = "user"
    assistant = "assistant"


class ChatMessageCreate(BaseModel):
    content: str


class ChatMessage(BaseModel):
    id: str
    project_id: Optional[str]
    chat_type: ChatType
    role: ChatRole
    content: str
    created_at: datetime
