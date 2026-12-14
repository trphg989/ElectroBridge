"""Analytical sinusoidal steady-state solver for ideal series R/RC/RL/RLC."""
import cmath
import math
from circuit_ac_models import ACPhasor, ACSeriesRequest, ACSeriesResult


def phasor(value: complex) -> ACPhasor:
    magnitude = abs(value)
    return ACPhasor(real=value.real, imaginary=value.imag, magnitude=magnitude,
                    phase_degrees=math.degrees(cmath.phase(value)) if magnitude else None)


def solve_ac_series(request: ACSeriesRequest) -> ACSeriesResult:
    w = 2 * math.pi * request.frequency_hz
    r = request.resistance
    l, c = request.inductance, request.capacitance
    xl = w*l if l is not None else 0.0
    xc = 1/(w*c) if c is not None else 0.0
    z = complex(r, xl-xc)
    v = complex(request.source_voltage_rms, 0)
    i = v/z
    s = v*i.conjugate()
    return ACSeriesResult(
        topology=request.topology, frequency_hz=request.frequency_hz,
        period_seconds=1/request.frequency_hz, angular_frequency=w,
        inductive_reactance=xl, capacitive_reactance=xc,
        impedance=phasor(z), source_voltage=phasor(v), current=phasor(i),
        resistor_voltage=phasor(i*r),
        inductor_voltage=phasor(i*complex(0,xl)) if l is not None else None,
        capacitor_voltage=phasor(i*complex(0,-xc)) if c is not None else None,
        real_power=s.real, reactive_power=s.imag, apparent_power=abs(s),
        power_factor=r/abs(z) if abs(s) else None,
        resonant_frequency_hz=1/(2*math.pi*math.sqrt(l*c)) if l is not None and c is not None else None,
        assumptions=['Ideal linear series circuit in sinusoidal steady state.',
                     'All voltage and current phasor magnitudes are RMS.',
                     'Cosine reference: source phase is zero; positive reactive power is inductive.',
                     'No parasitics, transient effects, or component rating validation.'])
