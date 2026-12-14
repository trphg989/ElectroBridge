"""Deterministic educational knowledge, not a circuit solver or safety certification."""
from circuit_models import CircuitDefinition, ComponentType, AnalysisType

KNOWLEDGE_VERSION = '0.1.1'

# Curated concepts; formulas apply only under the stated assumptions.
CONCEPTS = {
    'ohm': ('Ohm\'s law', 'V = I * R', 'For an ideal linear resistor; voltage and current use the same reference direction.'),
    'kcl': ('Kirchhoff current law', 'sum(I) = 0', 'Use signed currents entering and leaving each node.'),
    'kvl': ('Kirchhoff voltage law', 'sum(V) = 0', 'For a lumped circuit loop, use consistent voltage signs.'),
    'power': ('Electrical power', 'P = V * I', 'Passive sign convention: positive power is absorbed, negative is supplied. For resistors P = I^2 * R.'),
    'series': ('Series resistors', 'R_eq = R1 + R2 + ...', 'Resistors carry the same current only when connected in an unbranched path.'),
    'parallel': ('Parallel resistors', '1/R_eq = sum(1/Ri)', 'Resistors must share both electrical nodes.'),
    'divider': ('Voltage divider', 'Vout = Vin * R2 / (R1 + R2)', 'Two series resistors across an ideal voltage source, output across R2, with no additional load.'),
    'diode': ('Fixed forward voltage diode model', 'I = max(0, (Vs - Vf) / R)', 'Only a forward-oriented diode in a simple series circuit with an ideal DC source and positive resistor. Ignores leakage, breakdown, temperature and dynamic resistance.'),
    'capacitor': ('Capacitor', 'I = C * dV/dt', 'Ideal capacitor; a DC steady state is not a transient solution.'),
    'rc': ('RC charging', 'Vc(t) = Vs * (1 - exp(-t/(R*C)))', 'Single ideal R-C series circuit, constant DC step, capacitor initially uncharged; tau = R*C.'),
    'inductor': ('Inductor', 'V = L * dI/dt', 'Ideal inductor; initial current and switching conditions matter.'),
    'switch': ('Ideal switch', 'Open: I = 0; closed: V = 0', 'Idealized model; real switches have resistance and limits.'),
    'ac': ('AC analysis', 'Z_R = R; Z_L = j*w*L; Z_C = 1/(j*w*C)', 'Sinusoidal steady state, angular frequency w > 0; not a DC calculation.'),
}



# Display notation only; the original plain-text formula stays available to clients.
LATEX_FORMULAS = {
    'ohm': r'V=IR',
    'kcl': r'\sum_{k=1}^{n} I_k=0',
    'kvl': r'\sum_{k=1}^{n} V_k=0',
    'power': r'P=VI',
    'series': r'R_{\mathrm{eq}}=\sum_{k=1}^{n}R_k',
    'parallel': r'\frac{1}{R_{\mathrm{eq}}}=\sum_{k=1}^{n}\frac{1}{R_k}',
    'divider': r'V_{\mathrm{out}}=V_{\mathrm{in}}\frac{R_2}{R_1+R_2}',
    'diode': r'I=\max\left(0,\frac{V_s-V_f}{R}\right)',
    'capacitor': r'I=C\frac{\mathrm{d}V}{\mathrm{d}t}',
    'rc': r'V_C(t)=V_s\left(1-e^{-t/(RC)}\right)',
    'inductor': r'V=L\frac{\mathrm{d}I}{\mathrm{d}t}',
    'switch': r'I=0\quad\text{(open)},\qquad V=0\quad\text{(closed)}',
    'ac': r'Z_R=R,\quad Z_L=j\omega L,\quad Z_C=\frac{1}{j\omega C}',
}


def get_concept(key: str) -> dict:
    title, formula, conditions = CONCEPTS[key]
    return dict(id=key, title=title, formula=formula, conditions=conditions, formula_latex=LATEX_FORMULAS[key])


def list_concepts() -> list[dict]:
    return [get_concept(key) for key in CONCEPTS]


def build_knowledge_context(circuit: CircuitDefinition) -> dict:
    """Select applicable background concepts and conservative topology observations.

    No computed node voltages, currents, rating decisions, or AI-generated facts.
    Topology patterns are deliberately restricted to exact educational shapes.
    """
    types = {c.type for c in circuit.components}
    active = [c for c in circuit.components if c.type != ComponentType.GROUND]
    resistors = [c for c in active if c.type == ComponentType.RESISTOR]
    sources = [c for c in active if c.type == ComponentType.DC_SOURCE]
    ground = next(n.id for n in circuit.nodes if n.is_ground)
    keys = ['kcl', 'kvl', 'power']
    patterns = []
    notices = []
    if resistors:
        keys.append('ohm')
    if types & {ComponentType.LED, ComponentType.DIODE}:
        keys.append('diode')
    for kind, key in [(ComponentType.CAPACITOR,'capacitor'), (ComponentType.INDUCTOR,'inductor'), (ComponentType.SWITCH,'switch')]:
        if kind in types:
            keys.append(key)
    if circuit.analysis_type == AnalysisType.AC:
        keys.append('ac')
    # Recognize parallel resistor branches by exact shared node pair.
    groups = {}
    for r in resistors:
        groups.setdefault(tuple(sorted(r.terminals)), []).append(r.id)
    for pair, ids in groups.items():
        if len(ids) >= 2:
            keys.append('parallel')
            patterns.append(dict(type='parallel_resistors', component_ids=ids, nodes=list(pair)))
    # Exact unloaded two-resistor divider / RC / LED series shapes.
    if len(active) == 3 and len(sources) == 1 and len(circuit.nodes) == 3:
        source = sources[0]
        high, low = source.terminals
        middle = next((n.id for n in circuit.nodes if n.id not in source.terminals), None)
        others = [c for c in active if c.id != source.id]
        top = next((c for c in others if set(c.terminals) == {high, middle}), None)
        bottom = next((c for c in others if set(c.terminals) == {middle, low}), None)
        if low == ground and top and bottom and top.type == ComponentType.RESISTOR:
            if bottom.type == ComponentType.RESISTOR and circuit.analysis_type == AnalysisType.DC:
                keys.extend(['series', 'divider'])
                patterns.append(dict(type='unloaded_voltage_divider', component_ids=[source.id, top.id, bottom.id], output_node=middle))
            elif bottom.type in {ComponentType.LED, ComponentType.DIODE} and bottom.terminals == [middle, low] and circuit.analysis_type == AnalysisType.DC and source.parameters.voltage >= 0:
                patterns.append(dict(type='forward_oriented_diode_series', component_ids=[source.id, top.id, bottom.id]))
            elif bottom.type == ComponentType.CAPACITOR and circuit.analysis_type == AnalysisType.TRANSIENT:
                keys.append('rc')
                patterns.append(dict(type='rc_series', component_ids=[source.id, top.id, bottom.id], output_node=middle))
    if not sources:
        notices.append('No independent DC source is declared; do not assume a powered circuit.')
    if any(c.passport_id for c in active):
        notices.append('Passport IDs are references only; stored evidence has not been retrieved or verified.')
    if circuit.analysis_type != AnalysisType.DC:
        notices.append('Non-DC analysis requires a suitable solver and additional analysis settings.')
    if any(c.type in {ComponentType.WIRE, ComponentType.SWITCH, ComponentType.INDUCTOR} for c in active):
        notices.append('Ideal connections and switching states require solver-level topology checks.')
    return dict(knowledge_version=KNOWLEDGE_VERSION, circuit_name=circuit.name,
                analysis_type=circuit.analysis_type.value,
                concepts=[get_concept(k) for k in dict.fromkeys(keys)],
                patterns=patterns, notices=notices,
                assumptions=['Educational ideal component models; ratings are supplied inputs, not verified datasheet values.',
                             'Pattern recognition is not a solvability or safety check.'],
                simulation_performed=False)
