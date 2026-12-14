"""Analytical ideal series RC step response. No AI or numerical integration."""
import math
from circuit_models import AnalysisType, ComponentType
from circuit_transient_models import RCTransientRequest, RCTransientResult, RCTransientPoint


class UnsupportedRCError(ValueError):
    """Circuit is outside the supported educational model."""


def solve_rc_transient(request: RCTransientRequest) -> RCTransientResult:
    circuit = request.circuit
    if circuit.analysis_type != AnalysisType.TRANSIENT:
        raise UnsupportedRCError('Select transient analysis for an RC step response.')
    parts = [c for c in circuit.components if c.type != ComponentType.GROUND]
    types = (ComponentType.DC_SOURCE, ComponentType.RESISTOR, ComponentType.CAPACITOR)
    if len(parts) != 3 or any(sum(c.type == kind for c in parts) != 1 for kind in types):
        raise UnsupportedRCError('Expected exactly one DC source, resistor and capacitor.')
    source, resistor, capacitor = (next(c for c in parts if c.type == kind) for kind in types)
    ground = next(n.id for n in circuit.nodes if n.is_ground)
    if ground not in source.terminals or ground not in capacitor.terminals:
        raise UnsupportedRCError('Source and capacitor must each connect to reference ground.')
    src_node = next(n for n in source.terminals if n != ground)
    cap_node = next(n for n in capacitor.terminals if n != ground)
    if (src_node == cap_node or set(resistor.terminals) != {src_node, cap_node}
            or {n.id for n in circuit.nodes} != {ground, src_node, cap_node}):
        raise UnsupportedRCError('Expected a single series RC loop with no floating or extra nodes.')
    vs = source.parameters.voltage
    r = resistor.parameters.resistance
    c = capacitor.parameters.capacitance
    assert vs is not None and r is not None and c is not None
    if source.terminals[0] == ground:
        vs = -vs
    if not (-1000 <= vs <= 1000 and 1e-3 <= r <= 1e9 and 1e-12 <= c <= 1):
        raise UnsupportedRCError('Supported range: source ±1000 V, resistance 0.001–1e9 ohm, capacitance 1e-12–1 F.')
    tau = r*c
    duration = request.duration_seconds if request.duration_seconds is not None else 5*tau
    v0 = request.initial_voltage
    delta = vs-v0
    mode = ('steady' if delta == 0 else 'discharging' if vs == 0 else
            'charging' if v0 == 0 else 'voltage_step')
    points = []
    for i in range(request.samples):
        t = duration*i/(request.samples-1)
        decay = math.exp(-t/tau)
        # expm1 retains precision for times much smaller than tau.
        vc = v0-delta*math.expm1(-t/tau)
        vr = delta*decay
        current = vr/r
        points.append(RCTransientPoint(time_seconds=t, capacitor_voltage=vc,
            resistor_voltage=vr, current=current, capacitor_energy=0.5*c*vc*vc,
            resistor_power=current*current*r))
    warnings = []
    peak_i = abs(delta/r)
    for part in (source,resistor,capacitor):
        limit = part.parameters.max_current
        if limit is not None and peak_i > limit:
            warnings.append(f'{part.id}: peak current exceeds the supplied current rating.')
    limit = resistor.parameters.max_power
    if limit is not None and peak_i**2*r > limit:
        warnings.append(f'{resistor.id}: peak resistor power exceeds the supplied power rating.')
    return RCTransientResult(mode=mode, source_voltage=vs, initial_voltage=v0,
        resistance=r, capacitance=c, time_constant=tau, duration_seconds=duration,
        source_id=source.id, resistor_id=resistor.id, capacitor_id=capacitor.id,
        points=points, warnings=warnings, assumptions=[
            'Ideal constant source after t=0, ideal resistor and ideal capacitor.',
            'Capacitor voltage is measured from its non-ground node to ground.',
            'Positive current flows from the source node through the resistor toward the capacitor node.',
            'Resistor voltage is measured in that same direction.',
            'Discharge uses a zero-volt ideal source, equivalent to a closed discharge path through the resistor.',
            'Ratings are illustrative; capacitor polarity, leakage, ESR and hardware safety are not evaluated.'
        ])
