"""Deterministic fault injection, comparison and nominal restoration."""
from circuit_models import CircuitDefinition, CircuitIssue
from circuit_fault_models import FaultRequest, FaultResult
from circuit_solver import solve_circuit


def run_fault(request: FaultRequest) -> FaultResult:
    nominal = CircuitDefinition.model_validate(request.circuit.model_dump())
    f = request.fault
    if nominal.analysis_type != 'dc':
        raise ValueError('Fault experiments currently support DC only.')
    by_id = {c.id: c for c in nominal.components}
    target = by_id.get(f.component_id)
    if target is None or target.type == 'ground':
        raise ValueError('Select an existing two-terminal component.')
    data = nominal.model_dump(mode='json')
    changed = next(c for c in data['components'] if c['id'] == target.id)
    p = changed['parameters']
    notes = ['Single injected fault; ideal DC model. No thermal damage, breakdown or real-world safety prediction.',
             'Repair restores the supplied nominal circuit, not a certified hardware repair.']
    stress = f.kind in ('overcurrent','overvoltage','power_overload')
    if f.kind in ('open_circuit','short_circuit'):
        changed['type'] = 'switch' if f.kind == 'open_circuit' else 'wire'
        changed['parameters'] = {'switch_closed': False} if f.kind == 'open_circuit' else {}
        changed['part_number'] = None
        changed['passport_id'] = None
        notes.append('Target branch is replaced by an ideal open or short; floating nodes or conflicting ideal sources can prevent a unique solution.')
    elif f.kind == 'reverse_polarity':
        if target.type not in ('dc_source','diode','led'):
            raise ValueError('Reverse polarity requires a source, diode or LED.')
        changed['terminals'].reverse()
        notes.append('Reversed branch measurements use the new terminal order; compare signs with care.')
    else:
        if target.type == 'resistor':
            if not 0.001 <= f.value <= 1e9:
                raise ValueError('Resistance must be within 0.001 to 1e9 ohms.')
            key = 'resistance'
        elif stress and target.type == 'dc_source':
            if abs(f.value) > 1e4:
                raise ValueError('Source voltage must be within +/-10000 V.')
            key = 'voltage'
        else:
            raise ValueError('Select a resistor for drift; a resistor or DC source for stress.')
        if p[key] == f.value:
            raise ValueError('Fault value must differ from nominal.')
        p[key] = f.value
    observed = by_id.get(f.observed_component_id) if stress else None
    limit = None
    if stress:
        if observed is None or observed.type == 'ground':
            raise ValueError('Select an existing observed branch.')
        limit = {'overcurrent': observed.parameters.max_current,
                 'overvoltage': f.voltage_limit,
                 'power_overload': observed.parameters.max_power}[f.kind]
        if limit is None:
            raise ValueError('The observed branch requires an explicit rating.')
    faulty_circuit = CircuitDefinition.model_validate(data)
    baseline = solve_circuit(nominal)
    faulty = solve_circuit(faulty_circuit)
    repaired = solve_circuit(nominal)
    def exceeds(result):
        if not result.success:
            return None
        row = next((r for r in result.component_results if r.component_id == f.observed_component_id),None)
        if row is None:
            return None
        metric = {'overcurrent':'current','overvoltage':'voltage','power_overload':'power'}[f.kind]
        value = getattr(row, metric)
        return None if value is None else abs(value) > limit + 1e-10
    detected = exceeds(faulty) if stress else None
    if stress and f.kind == 'overvoltage':
        for result in (baseline,faulty,repaired):
            if exceeds(result):
                result.issues.append(CircuitIssue(code='voltage_rating_exceeded',severity='high',component_id=observed.id,message='Voltage magnitude exceeds supplied experiment limit.'))
    if stress and detected is False:
        notes.append('The requested stress was not observed at the supplied rating.')
    if any(issue.code == 'singular_candidate' for issue in faulty.issues):
        notes.append('A diode state is singular; reported node potentials may not be unique.')
    if not faulty.success:
        notes.append('Faulty circuit has no unique supported solution; missing measurements must not be treated as zero.')
    def clean(result):
        return result.success and not any(issue.severity.lower() in ('high','critical','error') or issue.code == 'singular_candidate' for issue in result.issues)
    verified = clean(baseline) and clean(repaired) and (not stress or exceeds(repaired) is False)
    if not verified:
        notes.append('Nominal restoration is not verified: baseline or restored circuit has unresolved issues.')
    return FaultResult(fault=f,healthy_circuit=nominal,faulty_circuit=faulty_circuit,baseline=baseline,
                       faulty=faulty,repaired=repaired,fault_observed=detected,repair_verified=verified,
                       repair_action=f'Restore the original definition of {target.id} and solve again.',notes=notes)
