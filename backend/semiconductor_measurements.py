"""DC terminal measurements for the fixed educational models."""
from math import isfinite


def terminal_names(kind):
    return {'D': ('A','K'), 'Q': ('C','B','E'), 'M': ('D','G','S')}[kind]


def sensors(req):
    if req.mode=='dc':
        selected=((i,e) for i,e in enumerate(req.elements,1) if e.kind in ('D','Q','M'))
    elif req.measurements and req.mode=='op':
        selected=((i,e) for i,e in enumerate(req.elements,1) if e.kind!='U')
    else:
        return {}
    return {i:[f'vmeas{i}_{j}' for j in range(len(e.nodes))] for i,e in selected}


def describe(kind, model, volts, currents):
    """Currents positive into device. Regions are approximate, model-specific."""
    pins=terminal_names(kind)
    if len(volts)!=len(pins) or len(currents)!=len(pins): raise ValueError('Incomplete terminal measurements.')
    v=dict(zip(pins,volts)); c=dict(zip(pins,currents))
    power=sum((x-volts[-1])*y for x,y in zip(volts,currents))
    if not isfinite(power): raise ValueError('Nonfinite semiconductor power.')
    metrics={}; region='Indeterminate'; conducting=None
    if kind=='D':
        vf=v['A']-v['K']; metrics={'VF (V)':vf,'IF (A)':c['A']}
        if c['A']>1e-6 and vf>0: region='Forward conduction'; conducting=True
        elif c['A']< -1e-6 and vf<0: region='Reverse conduction'; conducting=True
        elif abs(c['A'])<=1e-6: region='Off / leakage'; conducting=False
    elif kind=='Q':
        sign=1 if model=='npn' else -1
        be=sign*(v['B']-v['E']); bc=sign*(v['B']-v['C'])
        metrics={'VBE (V)':v['B']-v['E'],'VCE (V)':v['C']-v['E']}
        if be>.45 and bc>.45 and sign*c['C']>1e-6: region='Saturation'; conducting=True
        elif be>.45 and bc<=.05 and sign*c['C']>1e-6: region='Forward active'; conducting=True
        elif max(abs(x) for x in currents)<=1e-6: region='Cutoff / leakage'; conducting=False
    else:
        sign=1 if model=='nmos' else -1
        gs=sign*(v['G']-v['S']); ds=sign*(v['D']-v['S'])
        metrics={'VGS (V)':v['G']-v['S'],'VDS (V)':v['D']-v['S']}
        if ds>=0 and gs>2 and sign*c['D']>1e-6:
            region='Linear / ohmic' if ds<gs-2 else 'Saturation'; conducting=True
            if region=='Linear / ohmic': metrics['Effective RDS (Ω)']=ds/(sign*c['D'])
        elif ds>=0 and gs<=2 and abs(c['D'])<=1e-6: region='Cutoff / leakage'; conducting=False
        elif ds<0 and abs(c['D'])>1e-6: region='Reverse / body-diode possible'; conducting=True
    return {'model':model,'terminals':[{'pin':p,'voltage':v[p],'current':c[p]} for p in pins], 'power_w':power,'region':region,'conducting':conducting,'metrics':metrics}


def warnings(req):
    """Topology hints, not proof of floating voltages or convergence."""
    counts={}; graph={}
    for e in req.elements:
        for n in e.nodes:
            counts[n]=counts.get(n,0)+1; graph.setdefault(n,set())
        # Capacitors and insulated gates provide no DC path. Junctions can
        # conduct depending on bias; connectivity alone cannot prove a path.
        ns=e.nodes if e.kind!='M' else [e.nodes[0],e.nodes[2]]
        if e.kind=='C': continue
        for n in ns: graph[n].update(ns)
    visited={'0'}; todo=['0']
    while todo:
        for n in graph.get(todo.pop(),set())-visited: visited.add(n); todo.append(n)
    out=[f'{n}: only one component terminal; possible floating or dangling net.' for n,count in sorted(counts.items()) if n!='0' and count==1]
    out += [f'{n}: no potential DC path to ground in topology (capacitors and insulated gates excluded).' for n in sorted(set(graph)-visited) if counts[n]>1]
    return out
