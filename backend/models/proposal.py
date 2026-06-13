from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class ProposalCreate(BaseModel):
    additional_instructions: str = ""


class Proposal(BaseModel):
    id: str
    project_id: str
    content: str
    version: int
    created_at: datetime
