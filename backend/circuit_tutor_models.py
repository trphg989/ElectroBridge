from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

class TutorExplanation(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    summary: str = Field(min_length=1, max_length=4000)
    steps: list[str] = Field(min_length=1, max_length=12)
    cautions: list[str] = Field(max_length=12)
    follow_up_questions: list[str] = Field(max_length=6)

class CircuitTutorResponse(BaseModel):
    model_config = ConfigDict(extra='forbid')
    tutor_version: str = '0.2.2'
    circuit_name: str
    mode: Literal['beginner', 'advanced']
    response_source: Literal['gemini', 'offline']
    model: str | None = None
    fallback_reason: str | None = None
    explanation: TutorExplanation
    knowledge_context: dict
    simulation_performed: bool = False
    passport_context_used: bool = False
    verification_status: Literal['unverified'] = 'unverified'
