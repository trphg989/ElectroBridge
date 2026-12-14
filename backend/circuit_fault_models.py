"""Single-fault DC experiments. SI units; ratings are illustrative inputs."""
from typing import Literal
from pydantic import Field, model_validator
from circuit_models import CircuitBaseModel, CircuitDefinition, CircuitSimulationResult

class FaultSpec(CircuitBaseModel):
    kind: Literal['open_circuit','short_circuit','reverse_polarity','resistance_drift','overcurrent','overvoltage','power_overload']
    component_id: str = Field(min_length=1,max_length=80)
    value: float | None = None
    observed_component_id: str | None = Field(default=None,min_length=1,max_length=80)
    voltage_limit: float | None = Field(default=None,gt=0)

    @model_validator(mode='after')
    def check_fields(self):
        stress = self.kind in ('overcurrent','overvoltage','power_overload')
        needs_value = stress or self.kind == 'resistance_drift'
        if needs_value != (self.value is not None):
            raise ValueError('Provide a new parameter value only for drift or stress experiments.')
        if stress != (self.observed_component_id is not None):
            raise ValueError('Stress experiments require an observed component ID.')
        if (self.kind == 'overvoltage') != (self.voltage_limit is not None):
            raise ValueError('Only overvoltage requires an explicit voltage limit.')
        return self

class FaultRequest(CircuitBaseModel):
    circuit: CircuitDefinition
    fault: FaultSpec

class FaultResult(CircuitBaseModel):
    engine_version: str = '0.1.0'
    fault: FaultSpec
    healthy_circuit: CircuitDefinition
    faulty_circuit: CircuitDefinition
    baseline: CircuitSimulationResult
    faulty: CircuitSimulationResult
    repaired: CircuitSimulationResult
    fault_observed: bool | None = None
    repair_verified: bool
    repair_action: str
    notes: list[str]
