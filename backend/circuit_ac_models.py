"""Ideal series AC laboratory contract. SI units, RMS cosine phasors."""
from typing import Literal
from pydantic import Field, model_validator
from circuit_models import CircuitBaseModel


class ACSeriesRequest(CircuitBaseModel):
    topology: Literal['r', 'rc', 'rl', 'rlc'] = 'r'
    source_voltage_rms: float = Field(default=5, ge=0, le=1000)
    frequency_hz: float = Field(default=50, ge=0.01, le=1e7)
    resistance: float = Field(default=100, ge=1e-6, le=1e9)
    inductance: float | None = Field(default=None, ge=1e-9, le=1e3)
    capacitance: float | None = Field(default=None, ge=1e-12, le=1)

    @model_validator(mode='after')
    def validate_elements(self):
        if (self.inductance is not None) != ('l' in self.topology):
            raise ValueError('Inductance must be present exactly for RL and RLC.')
        if (self.capacitance is not None) != ('c' in self.topology):
            raise ValueError('Capacitance must be present exactly for RC and RLC.')
        return self


class ACPhasor(CircuitBaseModel):
    real: float
    imaginary: float
    magnitude: float
    phase_degrees: float | None  # Undefined for zero magnitude.


class ACSeriesResult(CircuitBaseModel):
    solver_version: Literal['0.1.0'] = '0.1.0'
    topology: Literal['r', 'rc', 'rl', 'rlc']
    frequency_hz: float
    period_seconds: float
    angular_frequency: float
    inductive_reactance: float
    capacitive_reactance: float
    impedance: ACPhasor
    source_voltage: ACPhasor
    current: ACPhasor
    resistor_voltage: ACPhasor
    inductor_voltage: ACPhasor | None
    capacitor_voltage: ACPhasor | None
    real_power: float
    reactive_power: float
    apparent_power: float
    power_factor: float | None
    resonant_frequency_hz: float | None
    assumptions: list[str]
