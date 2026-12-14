"""Worked examples from successful solver output, never from AI guesses."""
import re
from circuit_models import CircuitDefinition, CircuitSimulationResult
from circuit_tutor_models import TutorExplanation


def worked_lesson(circuit: CircuitDefinition, result: CircuitSimulationResult, beginner: bool):
    if not result.success:
        return None
    branches = {x.component_id: x for x in result.component_results}
    steps = ['**Read the circuit.** Ground is the zero-voltage reference. Voltage is measured between two points; current follows the signed terminal order.']
    for index, c in enumerate(circuit.components, 1):
        label = c.id if re.fullmatch(r"[A-Z]{1,5}[-_]?[0-9]+", c.id) else f"Component {index}"
        b = branches.get(c.id)
        if not b or b.voltage is None or b.current is None or b.power is None:
            continue
        v, i, p = b.voltage, b.current, b.power
        if c.type == 'resistor':
            r = c.parameters.resistance
            steps.append(f'**{label} — Resistor.** Resistance opposes current. Here $V_R$ is its signed voltage, $R$ is resistance and $I_R$ is branch current.\n\n$$\nI_R=\\frac{{V_R}}{{R}}=\\frac{{{v:.6g}}}{{{r:.6g}}}\\,\\mathrm{{A}}\\approx {i*1000:.6g}\\,\\mathrm{{mA}}\n$$\n\nThe resistor absorbs {p*1000:.6g} mW in the solved model.')
        elif c.type in ('led','diode'):
            steps.append(f'**{label} — {"LED" if c.type=="led" else "Diode"}.** The idealized diode model limits conduction according to the assumed forward voltage. Solver state: {b.operating_state or "not specified"}. Terminal voltage: {v:.6g} V; signed current: {i*1000:.6g} mA; absorbed power: {p*1000:.6g} mW. Actual brightness and temperature are not calculated.')
        elif c.type == 'dc_source':
            steps.append(f'**{label} — DC source.** It maintains {v:.6g} V between its terminals. Signed current: {i*1000:.6g} mA. Signed power: {p*1000:.6g} mW. Negative power means energy is supplied; positive power means absorbed.')
        else:
            steps.append(f'**{label} — Branch result.** Voltage: {v:.6g} V; signed current: {i*1000:.6g} mA; signed power: {p*1000:.6g} mW.')
        if len(steps)>=8: break
    if not beginner:
        steps.append('**Consistency.** Apply KCL at each node and KVL around closed loops using signed branch values.\n\n$$\n\\sum_k I_k=0,\\qquad \\sum_k V_k=0\n$$\n\nUse the passive sign convention $P=VI$.')
    steps.append('**Interpret power.** The signed branch powers sum to approximately zero in a consistent ideal circuit. Solver total: '+f'{sum(x.power for x in branches.values() if x.power is not None)*1000:.6g} mW.')
    steps.append('**Try an experiment.** Predict how changing one resistor affects its current. Change the value, run simulation again, and compare the signed branch results. Other branches may also change.')
    return TutorExplanation(summary='Worked example from the current successful solver result. This deterministic lesson is not a personalized AI answer.',steps=steps,cautions=(['Solver results are educational, not safety verification.']+[f'{x.severity.upper()}: {x.message}' for x in result.issues]+result.assumptions)[:11],follow_up_questions=['Why does resistance affect current?', 'What assumptions limit this model?'])
