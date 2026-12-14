"""Bounded, deterministic signal laboratory endpoints."""
from fastapi import APIRouter
from circuit_signal_models import SignalRequest, SignalResult
from circuit_signal_solver import generate_signal
from circuit_signal_spectrum import SpectrumRequest, SpectrumResult, analyze_spectrum

router = APIRouter(prefix='/api/circuit/signal', tags=['Signal laboratory'])

@router.post('/simulate', response_model=SignalResult)
def simulate(request: SignalRequest) -> SignalResult:
    return generate_signal(request)

@router.post('/spectrum', response_model=SpectrumResult)
def spectrum(request: SpectrumRequest) -> SpectrumResult:
    return analyze_spectrum(request)

from circuit_signal_tutor import SignalExplanationRequest, explain_signal
from circuit_ac_tutor import ACExplanationResponse

@router.post('/explain', response_model=ACExplanationResponse)
def explain(request: SignalExplanationRequest) -> ACExplanationResponse:
    return explain_signal(request)
