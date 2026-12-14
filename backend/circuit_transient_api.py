"""Offline first-order RC simulation API; all quantities use SI units."""
from fastapi import APIRouter, HTTPException
from circuit_transient_models import RCTransientRequest, RCTransientResult
from circuit_transient_solver import solve_rc_transient, UnsupportedRCError

router = APIRouter(prefix='/api/circuit/transient', tags=['Physics Simulation'])

@router.post('/simulate', response_model=RCTransientResult)
def simulate(request: RCTransientRequest) -> RCTransientResult:
    try:
        return solve_rc_transient(request)
    except UnsupportedRCError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None

from circuit_transient_tutor import RCExplanationRequest, RCExplanationResponse, explain_rc

@router.post('/explain', response_model=RCExplanationResponse)
def explain(request: RCExplanationRequest) -> RCExplanationResponse:
    try:
        return explain_rc(request)
    except (UnsupportedRCError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
