from pydantic import BaseModel
from typing import Optional, Any
from enum import Enum


class WSMessageType(str, Enum):
    transcript = "transcript"
    suggestion = "suggestion"
    warning = "warning"
    error = "error"
    session_ended = "session_ended"
    pre_call_briefing = "pre_call_briefing"
    chat_stream = "chat_stream"
    chat_done = "chat_done"


class TranscriptMessage(BaseModel):
    type: str = "transcript"
    text: str
    is_final: bool


class SuggestionMessage(BaseModel):
    type: str = "suggestion"
    suggestion_id: str
    indonesian: str
    english: str
    tone_indicator: str
    warning: Optional[Any] = None


class ErrorMessage(BaseModel):
    type: str = "error"
    message: str


class ChatStreamMessage(BaseModel):
    type: str = "chat_stream"
    delta: str


class ChatDoneMessage(BaseModel):
    type: str = "chat_done"
    full_response: str
