"""Deterministic ideal waveform generation and exact full-period statistics."""
import math
from circuit_signal_models import SignalRequest, SignalResult, SignalSample


def generate_signal(request: SignalRequest) -> SignalResult:
    a, o, d, f = request.amplitude, request.dc_offset, request.duty_cycle, request.frequency_hz
    kind = request.waveform
    n = request.samples_per_cycle
    def voltage(k: int) -> float:
        u = (k % n) / n
        if kind == 'sine': y = math.sin(math.tau * u)
        elif kind == 'square': y = 1 if u < .5 else -1
        elif kind == 'triangle': y = 1 - 4 * abs(u - .5)
        elif kind == 'sawtooth': y = 2*u - 1
        else: y = 1 if u < d else 0
        return o + a*y
    if kind == 'pwm':
        mean = o + a*d
        ac_rms = a*math.sqrt(d*(1-d))
        low, high = o, o+a
    else:
        mean = o
        ac_rms = a*math.sqrt({'sine': .5, 'square': 1, 'triangle': 1/3, 'sawtooth': 1/3}[kind])
        low, high = o-a, o+a
    return SignalResult(request=request, period_seconds=1/f,
        duration_seconds=request.cycles/f, sample_rate_hz=n*f,
        average_voltage=mean, rms_voltage=math.hypot(mean, ac_rms), ac_rms_voltage=ac_rms,
        minimum_voltage=low, maximum_voltage=high,
        peak_absolute_voltage=max(abs(low),abs(high)), peak_to_peak_voltage=high-low,
        pulse_width_seconds=d/f if kind == 'pwm' else None,
        samples=[SignalSample(time_seconds=k/(n*f), voltage=voltage(k)) for k in range(n*request.cycles+1)],
        assumptions=['Ideal periodic voltage source, not a loaded circuit simulation.',
            'Amplitude is peak excursion for bipolar signals and pulse height for PWM.',
            'Statistics are analytical over a complete period, not estimates from sampled points.',
            'Sawtooth maximum is its upper limiting value.',
            'Samples include a repeated final endpoint for display; omit it for FFT.',
            'Discontinuous signals have ideal instantaneous edges; sampling may miss narrow pulses.'])
