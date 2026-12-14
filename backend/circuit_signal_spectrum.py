"""Exact Fourier coefficients and coherent sampled FFT for ideal voltage sources.
Convention: v(t)=DC+sum(a_n cos(n*w*t)+b_n sin(n*w*t)).
"""
import math
import numpy as np
from pydantic import BaseModel, ConfigDict, Field
from circuit_signal_models import SignalRequest
from circuit_signal_solver import generate_signal

class SpectrumRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    signal: SignalRequest
    harmonics: int = Field(default=25, ge=1, le=100, strict=True)

class Harmonic(BaseModel):
    order: int
    frequency_hz: float
    cosine: float
    sine: float
    peak_voltage: float
    rms_voltage: float
    phase_deg: float | None

class FFTBin(BaseModel):
    frequency_hz: float
    peak_voltage: float

class SpectrumResult(BaseModel):
    solver_version: str = '0.1.0'
    request: SpectrumRequest
    dc_voltage: float
    harmonics: list[Harmonic]
    reconstruction: list[float]
    time_seconds: list[float]
    fft: list[FFTBin]
    fft_dc_voltage: float
    frequency_resolution_hz: float
    nyquist_hz: float
    sample_count: int
    harmonic_rms_voltage: float
    truncated_thd: float | None
    assumptions: list[str]

def coefficients(signal: SignalRequest, n: int) -> tuple[float,float]:
    a = signal.amplitude
    kind = signal.waveform
    if kind == 'sine': return (0., a if n == 1 else 0.)
    if kind == 'square': return (0., 4*a/(math.pi*n) if n%2 else 0.)
    if kind == 'triangle': return (-8*a/(math.pi*n)**2 if n%2 else 0., 0.)
    if kind == 'sawtooth': return (0., -2*a/(math.pi*n))
    # Integrate the pulse on [0,D) over one period.
    d = signal.duty_cycle
    s = math.sin(math.pi*n*d)
    if abs(s) < 1e-13: return (0.,0.)
    factor = 2*a*s/(math.pi*n)
    return factor*math.cos(math.pi*n*d), factor*s

def analyze_spectrum(request: SpectrumRequest) -> SpectrumResult:
    s = request.signal
    result = generate_signal(s)
    # Endpoint repeats the first point and is excluded from the DFT.
    y = np.asarray([p.voltage for p in result.samples[:-1]], dtype=float)
    count = len(y)
    fft = np.fft.rfft(y)/count
    peaks = np.abs(fft)
    peaks[1:] *= 2
    if count%2 == 0: peaks[-1] /= 2
    frequencies = np.fft.rfftfreq(count, d=1/result.sample_rate_hz)
    # Reconstruct on the same time grid, including the endpoint for display.
    turns = np.arange(count+1, dtype=float)/s.samples_per_cycle
    reconstructed = np.full(count+1, result.average_voltage)
    harmonics = []
    for n in range(1,request.harmonics+1):
        a,b = coefficients(s,n)
        peak = math.hypot(a,b)
        harmonics.append(Harmonic(order=n, frequency_hz=n*s.frequency_hz, cosine=a, sine=b,
            peak_voltage=peak, rms_voltage=peak/math.sqrt(2),
            phase_deg=math.degrees(math.atan2(-b,a)) if peak else None))
        reconstructed += a*np.cos(math.tau*n*turns)+b*np.sin(math.tau*n*turns)
    fundamental = harmonics[0].rms_voltage
    higher = math.sqrt(sum(h.rms_voltage**2 for h in harmonics[1:]))
    return SpectrumResult(request=request, dc_voltage=result.average_voltage, harmonics=harmonics,
        reconstruction=reconstructed.tolist(), time_seconds=[p.time_seconds for p in result.samples],
        fft=[FFTBin(frequency_hz=float(f),peak_voltage=float(p)) for f,p in zip(frequencies,peaks)],
        fft_dc_voltage=float(fft[0].real), frequency_resolution_hz=result.sample_rate_hz/count,
        nyquist_hz=result.sample_rate_hz/2, sample_count=count,
        harmonic_rms_voltage=math.hypot(fundamental,higher), truncated_thd=higher/fundamental if fundamental else None,
        assumptions=['Ideal analytical Fourier coefficients; phase uses cosine reference.',
            'FFT is a one-sided peak-amplitude spectrum of uniformly sampled integer periods, no window.',
            'DC bin magnitude is absolute; signed DC is reported separately. Nyquist bin is not doubled.',
            'Finite sampling aliases high harmonics and can miss narrow pulses. Analytical harmonics above Nyquist are not resolvable by FFT.',
            'Finite Fourier reconstruction may ring at discontinuities (Gibbs phenomenon).',
            'THD is truncated to the selected harmonic count and excludes DC. Reconstruction is sampled for display.'])
