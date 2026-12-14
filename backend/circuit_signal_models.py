"""Ideal periodic voltage signals; SI units, explicit amplitude conventions."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

class SignalRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False, frozen=True)
    waveform: Literal['sine', 'square', 'triangle', 'sawtooth', 'pwm'] = 'sine'
    amplitude: float = Field(default=5, ge=0, le=1e4)
    frequency_hz: float = Field(default=50, ge=0.01, le=1e6)
    dc_offset: float = Field(default=0, ge=-1e4, le=1e4)
    duty_cycle: float = Field(default=0.5, ge=0.01, le=0.99)
    cycles: int = Field(default=2, ge=1, le=10, strict=True)
    samples_per_cycle: int = Field(default=400, ge=100, le=2000, strict=True)

class SignalSample(BaseModel):
    time_seconds: float
    voltage: float

class SignalResult(BaseModel):
    solver_version: str = '0.1.0'
    request: SignalRequest
    period_seconds: float
    duration_seconds: float
    sample_rate_hz: float
    average_voltage: float
    rms_voltage: float
    ac_rms_voltage: float
    minimum_voltage: float
    maximum_voltage: float
    peak_absolute_voltage: float
    peak_to_peak_voltage: float
    pulse_width_seconds: float | None = None
    samples: list[SignalSample]
    assumptions: list[str]
