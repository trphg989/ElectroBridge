"""Circuit API v0.1.0. Solver results are authoritative, AI prose is unverified."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict
from circuit_models import CircuitDefinition, CircuitSimulationResult, CircuitTutorRequest
from circuit_templates import list_templates, get_template
from circuit_knowledge import build_knowledge_context
from circuit_solver import solve_circuit
from circuit_tutor import explain_circuit
from circuit_tutor_models import CircuitTutorResponse

router = APIRouter(prefix='/api/circuit', tags=['Circuit Tutor'])
CIRCUIT_API_VERSION = '0.1.0'

class CircuitAnalysisResponse(BaseModel):
    model_config = ConfigDict(extra='forbid')
    api_version: str = CIRCUIT_API_VERSION
    simulation: CircuitSimulationResult
    tutor: CircuitTutorResponse

@router.get('/templates')
def templates():
    return {'items': list_templates()}

@router.get('/templates/{template_id}', response_model=CircuitDefinition)
def template(template_id: str):
    try:
        return get_template(template_id)
    except KeyError:
        raise HTTPException(status_code=404, detail='Circuit template not found.') from None

@router.post('/knowledge')
def knowledge(circuit: CircuitDefinition):
    return build_knowledge_context(circuit)

@router.post('/simulate', response_model=CircuitSimulationResult)
def simulate(circuit: CircuitDefinition):
    return solve_circuit(circuit)

@router.post('/explain', response_model=CircuitTutorResponse)
def explain(request: CircuitTutorRequest):
    return explain_circuit(request)

@router.post('/analyze', response_model=CircuitAnalysisResponse)
def analyze(request: CircuitTutorRequest):
    simulation = solve_circuit(request.circuit)
    tutor = explain_circuit(request, simulation=simulation)
    return CircuitAnalysisResponse(simulation=simulation, tutor=tutor)
