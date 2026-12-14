"""Bounded first-order RC transient data contract. All units are SI."""
from typing import Literal
from pydantic import Field
from circuit_models import CircuitBaseModel, CircuitDefinition


class RCTransientRequest(CircuitBaseModel):
    circuit: CircuitDefinition
    # Voltage of capacitor's non-ground node immediately before the step.
    initial_voltage: float = Field(default=0, ge=-1000, le=1000)
    duration_seconds: float | None = Field(default=None, gt=0, le=1e10)
    samples: int = Field(default=101, ge=2, le=1001, strict=True)


class RCTransientPoint(CircuitBaseModel):
    time_seconds: float
    capacitor_voltage: float
    resistor_voltage: float
    current: float
    capacitor_energy: float
    resistor_power: float


class RCTransientResult(CircuitBaseModel):
    solver_version: Literal['0.1.0'] = '0.1.0'
    mode: Literal['charging', 'discharging', 'steady', 'voltage_step']
    source_voltage: float
    initial_voltage: float
    resistance: float
    capacitance: float
    time_constant: float
    duration_seconds: float
    source_id: str
    resistor_id: str
    capacitor_id: str
    points: list[RCTransientPoint]
    assumptions: list[str]
    warnings: list[str]
