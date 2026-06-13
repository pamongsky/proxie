from datetime import datetime
from typing import Optional


def format_timestamp(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    return dt.isoformat()


def truncate_text(text: str, max_length: int = 200) -> str:
    if len(text) <= max_length:
        return text
    return text[:max_length] + "..."


def format_tech_stack(tech_stack: list) -> str:
    if not tech_stack:
        return "Not specified"
    return ", ".join(tech_stack)
