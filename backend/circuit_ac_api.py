"""HTTP interface for ideal series AC steady-state simulation (SI, RMS)."""
from fastapi import APIRouter
from circuit_ac_models import ACSeriesRequest, ACSeriesResult
from circuit_ac_solver import solve_ac_series

router = APIRouter(prefix='/api/circuit/ac', tags=['AC Simulation'])


@router.post('/simulate', response_model=ACSeriesResult)
def simulate(request: ACSeriesRequest) -> ACSeriesResult:
    return solve_ac_series(request)


from circuit_ac_tutor import ACExplanationRequest, ACExplanationResponse, explain_ac

@router.post('/explain', response_model=ACExplanationResponse)
def explain(request: ACExplanationRequest) -> ACExplanationResponse:
    return explain_ac(request)
