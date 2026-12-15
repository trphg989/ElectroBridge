"""Bounded local ngspice adapter. Never accepts arbitrary SPICE text."""
import os, re, math, shutil, subprocess, tempfile, threading
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from semiconductor_models import model_line
from analog_models import analog_lines, PIN_COUNTS
from semiconductor_measurements import sensors, describe, warnings

router = APIRouter(prefix='/api/spice')
slot = threading.BoundedSemaphore(1)
class Element(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    kind: Literal['R','C','L','V','A','S','D','Q','M','U']
    nodes: list[str] = Field(min_length=2,max_length=8)
    value: float = Field(ge=-1000,le=1e12)
    model: str | None = Field(default=None,max_length=32)
class Request(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    elements: list[Element] = Field(min_length=1,max_length=50)
    mode: Literal['op','tran','ac','dc'] = 'op'
    measurements: bool = False
    sweep_source: int = Field(default=0,ge=0,le=49,strict=True)
    sweep_start: float = Field(default=0,ge=-1000,le=1000)
    sweep_stop: float = Field(default=5,ge=-1000,le=1000)
    sweep_points: int = Field(default=101,ge=2,le=501,strict=True)
    duration: float = Field(default=.01,ge=1e-6,le=10)
    frequency: float = Field(default=1000,ge=.01,le=1e6)
    start_hz: float = Field(default=10,ge=.01,le=1e7)
    stop_hz: float = Field(default=100000,ge=.01,le=1e8)

def executable():
    return shutil.which(os.environ.get('ELECTROBRIDGE_NGSPICE','ngspice'))

@router.get('/status')
def status():
    return {'available': bool(executable()), 'engine':'ngspice'}

def netlist(req):
    lines=['ElectroBridge bounded educational circuit']; nodes=set(); models=set()
    if not any(e.kind in ('V','A') for e in req.elements): raise ValueError('Add a voltage source.')
    if req.mode=='ac' and not any(e.kind=='A' for e in req.elements): raise ValueError('AC analysis requires an AC source.')
    measurement_sensors=sensors(req)
    for i,e in enumerate(req.elements,1):
        if len(e.nodes)!=(PIN_COUNTS.get(e.model,0) if e.kind=='U' else 3 if e.kind in ('Q','M') else 2) or not all(re.fullmatch(r'0|N[1-9][0-9]{0,2}',n) for n in e.nodes): raise ValueError('Invalid terminals.')
        if e.kind=='U':
            lines.extend(analog_lines(e.model,e.nodes,i)); nodes.update(e.nodes); continue
        if e.kind in ('D','Q','M'):
            if len(set(e.nodes))<2 or e.nodes[0]==e.nodes[-1]: raise ValueError('Shorted semiconductor terminals.')
            terminals=e.nodes
            if i in measurement_sensors:
                terminals=[f'ebint{i}_{j}' for j in range(len(e.nodes))]
                for name,external,internal in zip(measurement_sensors[i],e.nodes,terminals):
                    lines.append(f'{name} {external} {internal} 0')
            line,definition=model_line(e.kind,e.model,terminals,i); lines.append(line); models.add(definition); nodes.update(e.nodes); continue
        if e.model is not None: raise ValueError('Unexpected model for passive or source.')
        a,b=e.nodes
        if a==b: raise ValueError('Invalid or shorted terminals.')
        nodes.update((a,b)); v=e.value
        if e.kind in ('R','C','L') and not 1e-15<=v<=1e12: raise ValueError('Passive component value must be positive.')
        if e.kind in ('V','A') and abs(v)>1000: raise ValueError('Source voltage exceeds limit.')
        if e.kind=='S' and v not in (0,1): raise ValueError('Invalid switch state.')
        k=e.kind; val=f'{v:.12g}'
        if k=='A': k='V'; val=f'DC 0 AC {abs(v):.12g} SIN(0 {v:.12g} {req.frequency:.12g})'
        if k=='V' and e.kind=='V': val='DC '+val
        if k=='S': k='R'; val='0.001' if v else '1e12'
        if i in measurement_sensors:
            terminals=[f'ebint{i}_{j}' for j in range(2)]
            for name,external,internal in zip(measurement_sensors[i],(a,b),terminals):
                lines.append(f'{name} {external} {internal} 0')
            a,b=terminals
        lines.append(f'{k}{i} {a} {b} {val}')
    if '0' not in nodes: raise ValueError('Add a ground reference.')
    if req.mode=='ac' and req.stop_hz<=req.start_hz: raise ValueError('Stop frequency must exceed start frequency.')
    analysis={'op':'op','tran':f'tran {req.duration/500:.12g} {req.duration:.12g} 0 {req.duration/500:.12g}', 'ac':f'ac dec 30 {req.start_hz:.12g} {req.stop_hz:.12g}', 'dc':''}[req.mode]
    if req.mode=='dc':
        if req.sweep_source>=len(req.elements) or req.elements[req.sweep_source].kind!='V': raise ValueError('Select a DC voltage source to sweep.')
        step=(req.sweep_stop-req.sweep_start)/(req.sweep_points-1)
        if abs(step)<1e-9: raise ValueError('Sweep voltage step must be at least 1 nV.')
        analysis=f'dc V{req.sweep_source+1} {req.sweep_start:.17g} {req.sweep_stop:.17g} {step:.17g}'
    if len(nodes)>100: raise ValueError('Too many electrical nodes.')
    lines+=sorted(models)
    probes=sorted(nodes-{'0'})
    lines+=['.control','set filetype=ascii',analysis,'write result.raw '+' '.join(['v('+n+')' for n in probes]+['i('+n+')' for group in measurement_sensors.values() for n in group]),'quit','.endc','.end']
    return '\n'.join(lines)+'\n',probes

def parse_raw(text, mode, probes, measurement_sensors=None):
    measurement_sensors=measurement_sensors or {}
    current_names=[f'i({name})' for group in measurement_sensors.values() for name in group]
    header,sep,values=text.partition('Values:')
    if not sep: raise ValueError('No ASCII simulation results.')
    def field(name):
        m=re.search(r'^'+name+r':\s*(\d+)',header,re.M)
        if not m: raise ValueError('Malformed simulation results.')
        return int(m.group(1))
    nv,np=field('No. Variables'),field('No. Points')
    if not 1<=nv<=101+len(current_names) or not 1<=np<=20000: raise ValueError('Result exceeds limits.')
    # ngspice AC raw headers may append attributes (e.g. grid=3)
    # after the variable type. Parse each record independently.
    marker=re.search(r'^Variables:[ \t]*$',header,re.M)
    if not marker: raise ValueError('Malformed variable list.')
    names=[]
    for line in header[marker.end():].splitlines():
        if not line.strip(): continue
        fields=line.split()
        if len(fields)<3 or fields[0]!=str(len(names)):
            raise ValueError('Malformed variable list.')
        name=fields[1].lower()
        if name.endswith('#branch') and f'i({name[:-7]})' in current_names: name=f'i({name[:-7]})'
        names.append(name)
    if len(names)!=nv:
        raise ValueError(f'Malformed variable list: expected {nv} variables, found {len(names)}.')
    duplicates = {name for name in names if names.count(name)>1}
    # An operating-point scale can be the same voltage vector as a probe.
    # Only allow repeated OP voltage vectors, and verify their data below.
    if duplicates and (mode!='op' or any(not (re.fullmatch(r'v\(n[1-9][0-9]{0,2}\)', name) or name in current_names) for name in duplicates)):
        raise ValueError('Malformed variable list: duplicate variable names.')
    tokens=values.split(); rows=[]; at=0
    for i in range(np):
        if at>=len(tokens) or tokens[at]!=str(i): raise ValueError('Incomplete simulation data.')
        at+=1; row=[]
        for _ in range(nv):
            z=complex(*map(float,tokens[at].split(','))); at+=1
            if not math.isfinite(z.real) or not math.isfinite(z.imag): raise ValueError('Nonfinite result.')
            row.append(z)
        rows.append(row)
    if at!=len(tokens): raise ValueError('Unexpected trailing simulation data.')
    if mode=='dc' and not 2<=np<=501: raise ValueError('Unexpected DC sweep point count.')
    if mode=='op' and np!=1: raise ValueError('Unexpected operating point result.')
    for name in duplicates:
        columns=[i for i,n in enumerate(names) if n==name]
        if any(any(row[i]!=row[columns[0]] for i in columns[1:]) for row in rows):
            raise ValueError('Conflicting duplicate operating-point voltage vectors: '+name)

    idx=list(range(np)) if np<=1000 else sorted(set(round(i*(np-1)/999) for i in range(1000)))
    axis_name={'tran':'time','ac':'frequency','dc':next((n for n in names if n in ('v-sweep','v(v-sweep)')), '')}.get(mode,'')
    if mode!='op' and axis_name not in names: raise ValueError('Missing simulation axis.')
    axis=[] if mode=='op' else [rows[i][names.index(axis_name)].real for i in idx]
    if mode=='dc' and any(z.imag!=0 for row in rows for z in row): raise ValueError('Unexpected complex DC sweep data.')
    series=[]
    for node in probes:
        col=names.index('v('+node.lower()+')'); data=[rows[i][col] for i in idx]
        series.append({'node':node,'values':[abs(z) if mode=='ac' else z.real for z in data], 'phase_deg':[math.degrees(math.atan2(z.imag,z.real)) for z in data] if mode=='ac' else None})
    result={'mode':mode,'axis':axis,'series':series,'points':np}
    if measurement_sensors:
        currents={}
        for i,group in measurement_sensors.items():
            if any(f'i({n})' not in names for n in group): raise ValueError('Missing terminal current vector.')
            samples=[]
            for row_index in idx:
                values=[rows[row_index][names.index(f'i({n})')] for n in group]
                if any(z.imag!=0 for z in values): raise ValueError('Unexpected complex DC terminal current.')
                real=[z.real for z in values]
                if abs(sum(real))>1e-9+sum(abs(x) for x in real)*1e-6: raise ValueError('Terminal currents fail KCL.')
                samples.append(real)
            currents[i]=samples[0] if mode=='op' else samples
        result['terminal_currents']=currents
    return result

def populate_sweep(req,result):
    axis=result['axis']
    step=(req.sweep_stop-req.sweep_start)/(req.sweep_points-1)
    if len(axis)!=req.sweep_points or any(not math.isclose(v,req.sweep_start+i*step,rel_tol=1e-8,abs_tol=abs(step)*1e-6) for i,v in enumerate(axis)):
        raise ValueError('Incomplete or unexpected DC sweep axis.')
    currents=result.pop('terminal_currents',{})
    nodes={s['node']:s['values'] for s in result['series']}
    result['sweep_source']=req.sweep_source
    result['sweep_devices']=[]
    for i,samples in currents.items():
        e=req.elements[i-1]
        if e.kind not in ('D','Q','M'): continue
        result['sweep_devices'].append({'element_index':i-1,'samples':[
            {'element_index':i-1,**describe(e.kind,e.model,[0.0 if n=='0' else nodes[n][j] for n in e.nodes],c)}
            for j,c in enumerate(samples)]})
    result['warnings']=warnings(req)

@router.post('/simulate')
def simulate(req:Request):
    try: circuit,probes=netlist(req)
    except ValueError as e: raise HTTPException(422,str(e)) from e
    exe=executable()
    if not exe: raise HTTPException(503,'ngspice console executable not found. Set ELECTROBRIDGE_NGSPICE and restart backend.')
    if not slot.acquire(blocking=False): raise HTTPException(429,'SPICE engine busy.')
    try:
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp); (p/'circuit.cir').write_text(circuit,encoding='ascii')
            with (p/'run.log').open('wb') as log:
                proc=subprocess.run([exe,'-b','-n','circuit.cir'],cwd=tmp,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT,timeout=15, shell=False)
            raw=p/'result.raw'; logtext=(p/'run.log').read_bytes()[:100000].decode(errors='replace')
            if proc.returncode or not raw.exists() or raw.stat().st_size>20_000_000 or re.search(r'(?im)^\s*(?:error|fatal|singular matrix|warning: singular matrix|doanalyses:)',logtext): raise ValueError('ngspice did not produce a valid solution. Check topology and values.')
            result=parse_raw(raw.read_text(encoding='ascii'),req.mode,probes,sensors(req))
            if req.measurements and req.mode=='op':
                voltages={'0':0.0, **{s['node']:s['values'][0] for s in result['series']}}
                result['measurements']=[]
                result['element_currents']=[]
                for i,currents in result.pop('terminal_currents',{}).items():
                    e=req.elements[i-1]
                    result['element_currents'].append({'element_index':i-1,'currents':currents})
                    if e.kind in ('D','Q','M'):
                        item=describe(e.kind,e.model,[voltages[n] for n in e.nodes],currents)
                        result['measurements'].append({'element_index':i-1,**item})
                result['warnings']=warnings(req)
            if req.mode=='dc':
                populate_sweep(req,result)
            return result
    except subprocess.TimeoutExpired: raise HTTPException(504,'SPICE simulation timed out.')
    except (ValueError, OSError, IndexError) as e: raise HTTPException(422,'SPICE simulation failed: '+str(e)) from e
    finally: slot.release()
