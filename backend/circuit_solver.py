"""Educational DC MNA solver. SI units; current flows terminal 0 -> 1."""
from itertools import product
import numpy as np
from circuit_models import CircuitDefinition, CircuitSimulationResult, CircuitIssue, ComponentSimulationResult

SOLVER_VERSION = '0.1.0'
ASSUMPTIONS = [
    'Ideal DC sources, linear resistors and ideal wires/switches.',
    'Diodes use a fixed forward voltage with zero reverse current; no breakdown, leakage or thermal effects.',
    'Ratings are user inputs, not independently verified. Results are educational, not safety certification.',
]

def solve_circuit(circuit: CircuitDefinition) -> CircuitSimulationResult:
    base = dict(circuit_name=circuit.name, analysis_type=circuit.analysis_type,
                solver_name='DC Modified Nodal Analysis', solver_version=SOLVER_VERSION,
                assumptions=ASSUMPTIONS.copy())
    def fail(code, message, supported=True):
        return CircuitSimulationResult(**base, success=False, supported=supported,
            issues=[CircuitIssue(code=code, severity='high', message=message)])
    if circuit.analysis_type != 'dc':
        return fail('unsupported_analysis', 'Only DC analysis is implemented.', False)
    allowed = {'dc_source','resistor','led','diode','switch','ground','wire'}
    if any(c.type not in allowed for c in circuit.components):
        return fail('unsupported_component', 'Capacitors and inductors are not implemented.', False)
    ground = next(n.id for n in circuit.nodes if n.is_ground)
    nodes = [n.id for n in circuit.nodes if not n.is_ground]
    idx = {n:i for i,n in enumerate(nodes)}
    comps = [c for c in circuit.components if c.type != 'ground']
    diodes = [c for c in comps if c.type in ('led','diode')]
    if len(diodes) > 6:
        return fail('diode_limit', 'At most six diodes are supported in this solver.', False)
    # Bound numerical inputs to the educational solver's working range.
    for c in comps:
        p=c.parameters
        if c.type == 'resistor' and not 1e-3 <= p.resistance <= 1e9:
            return fail('parameter_range', f'{c.id}: resistance outside 0.001 to 1e9 ohms.', False)
        if c.type == 'dc_source' and abs(p.voltage)>1e4:
            return fail('parameter_range', f'{c.id}: voltage outside +/-10000 V.', False)
        if c.type in ('diode','led') and p.forward_voltage>1e4:
            return fail('parameter_range', f'{c.id}: forward voltage exceeds 10000 V.', False)
    solutions=[]
    singular=False
    for bits in product((False,True), repeat=len(diodes)):
        states=dict(zip((c.id for c in diodes),bits))
        branches=[]
        for c in comps:
            p=c.parameters
            if c.type=='dc_source': branches.append((c,p.voltage))
            elif c.type=='wire' or (c.type=='switch' and p.switch_closed): branches.append((c,0.0))
            elif states.get(c.id,False): branches.append((c,p.forward_voltage))
        n=len(nodes); size=n+len(branches)
        A=np.zeros((size,size)); b=np.zeros(size)
        def incidence(c):
            v=np.zeros(n)
            a,z=c.terminals
            if a!=ground: v[idx[a]]+=1
            if z!=ground: v[idx[z]]-=1
            return v
        for c in comps:
            if c.type=='resistor':
                v=incidence(c); A[:n,:n]+=np.outer(v,v)/c.parameters.resistance
        for k,(c,value) in enumerate(branches,n):
            v=incidence(c); A[:n,k]=v; A[k,:n]=v; b[k]=value
        try:
            x=np.linalg.solve(A,b)
        except np.linalg.LinAlgError:
            singular=True; continue
        if not np.all(np.isfinite(x)) or not np.allclose(A@x,b,rtol=1e-8,atol=1e-9): continue
        volts={ground:0.0,**{node:float(x[j]) for node,j in idx.items()}}
        currents={c.id:float(x[k]) for k,(c,_) in enumerate(branches,n)}
        valid=True; results=[]; issues=[]; balance={node:0.0 for node in volts}
        for c in comps:
            a,z=c.terminals; v=volts[a]-volts[z]; p=c.parameters
            state=None
            if c.type=='resistor': i=v/p.resistance
            elif c.type in ('led','diode'):
                on=states[c.id]; i=currents.get(c.id,0.0); state='conducting' if on else 'off'
                if (on and i < -1e-10) or (not on and v>p.forward_voltage+1e-9): valid=False; break
            else:
                i=currents.get(c.id,0.0)
                if c.type=='switch': state='closed' if p.switch_closed else 'open'
            power=v*i
            balance[a]+=i; balance[z]-=i
            if p.max_current is not None and abs(i)>p.max_current+1e-10:
                issues.append(CircuitIssue(code='current_rating_exceeded',severity='high',message='Current exceeds supplied rating.',component_id=c.id))
            if p.max_power is not None and abs(power)>p.max_power+1e-10:
                issues.append(CircuitIssue(code='power_rating_exceeded',severity='high',message='Power magnitude exceeds supplied rating.',component_id=c.id))
            results.append(ComponentSimulationResult(component_id=c.id,voltage=v,current=i,power=power,operating_state=state))
        if not valid: continue
        if any(not np.isfinite(r.power) for r in results): continue
        if max(abs(i) for i in balance.values())>1e-7: continue
        powers=[r.power for r in results]
        if abs(sum(powers))>1e-8+1e-8*sum(abs(p) for p in powers): continue
        for c in circuit.components:
            if c.type=='ground': results.append(ComponentSimulationResult(component_id=c.id,operating_state='reference'))
        solutions.append((volts,results,issues))
    if not solutions:
        return fail('singular_or_inconsistent' if singular else 'no_valid_solution', 'No unique valid DC solution found. Check floating nodes, ideal source conflicts, redundant ideal branches and diode constraints.')
    volts,results,issues=solutions[0]
    for other_v,other_r,_ in solutions[1:]:
        if not np.allclose(list(volts.values()),list(other_v.values()),atol=1e-9,rtol=1e-8) or not np.allclose([r.current or 0 for r in results],[r.current or 0 for r in other_r],atol=1e-10,rtol=1e-8):
            return fail('ambiguous_solution','Multiple distinct operating points found.')
    if singular and diodes:
        issues.append(CircuitIssue(code='singular_candidate',severity='medium',message='Some diode states were singular; uniqueness across degenerate states is not guaranteed.'))
    return CircuitSimulationResult(**base,success=True,node_voltages=volts,component_results=results,issues=issues)
