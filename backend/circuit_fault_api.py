from fastapi import APIRouter, HTTPException
from circuit_fault_models import FaultRequest, FaultResult
from circuit_fault_engine import run_fault
from circuit_templates import get_template

router = APIRouter(prefix='/api/circuit/fault', tags=['Circuit Fault Lab'])
PRESETS = [
    ('overcurrent', 'LED overcurrent', 'led_series', dict(kind='overcurrent',component_id='R1',value=100,observed_component_id='D1')),
    ('open', 'Open resistor', 'ohms_law', dict(kind='open_circuit',component_id='R1')),
    ('short', 'Shorted LED', 'led_series', dict(kind='short_circuit',component_id='D1')),
    ('reverse', 'Reversed LED', 'led_series', dict(kind='reverse_polarity',component_id='D1')),
    ('drift', 'Resistance drift', 'led_series', dict(kind='resistance_drift',component_id='R1',value=440)),
    ('overvoltage', 'Resistor overvoltage', 'ohms_law', dict(kind='overvoltage',component_id='V1',value=8,observed_component_id='R1',voltage_limit=6)),
    ('power', 'Resistor power overload', 'ohms_law', dict(kind='power_overload',component_id='V1',value=20,observed_component_id='R1')),
]

@router.get('/presets')
def presets():
    return {'items':[{'id':i,'name':name,'request':FaultRequest(circuit=get_template(template),fault=fault)} for i,name,template,fault in PRESETS]}

@router.post('/simulate', response_model=FaultResult)
def simulate(request: FaultRequest):
    try:
        return run_fault(request)
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc)) from exc

from circuit_fault_tutor import DiagnosisRequest, DiagnosisResponse, RepairResponse, diagnose, verify_repair

@router.post('/diagnose', response_model=DiagnosisResponse)
def diagnosis(request: DiagnosisRequest):
    try:
        return diagnose(request)
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc)) from exc

@router.post('/repair', response_model=RepairResponse)
def repair(request: FaultRequest):
    try:
        return verify_repair(request)
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc)) from exc
