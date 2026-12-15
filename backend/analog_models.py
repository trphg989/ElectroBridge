"""Fixed educational analog IC models, not manufacturer macromodels.
All expressions are authored here; no arbitrary user SPICE input.
"""
import re

PIN_COUNTS = {'opamp':5,'lm358':8,'lm741':5,'lm393':8,'lm7805':3,'lm317':3}


def analog_lines(model, nodes, index):
    if model not in PIN_COUNTS or len(nodes)!=PIN_COUNTS[model]:
        raise ValueError('Unknown analog IC model or incorrect terminal count.')
    if not all(re.fullmatch(r'0|N[1-9][0-9]{0,2}', n) for n in nodes):
        raise ValueError('Invalid analog IC terminals.')
    tag=f'ebic{index}'
    lines=[]
    def amp(p,m,out,hi,lo,channel,margin_lo,margin_hi,pole):
        if hi==lo or out in (hi,lo): raise ValueError('Shorted op-amp supply or output.')
        t=tag+channel
        # A=10000, dominant pole, ideal behavioral output driver with 1 ohm series resistance.
        lines.extend([f'R{t}ip {p} {lo} 1e9',f'R{t}im {m} {lo} 1e9',
            f'E{t}gain {t}raw {lo} {p} {m} 10000',
            f'R{t}pole {t}raw {t}pole 1000',f'C{t}pole {t}pole {lo} {1/(2*3.141592653589793*1000*pole):.12g}',
            f'B{t}clip {t}drive {lo} V=min(max(v({t}pole,{lo}),min({margin_lo},max(0,v({hi},{lo})-{margin_hi}))),max(0,v({hi},{lo})-{margin_hi}))',
            f'R{t}out {t}drive {out} 1'])
    def comparator(p,m,out,hi,lo,channel):
        if hi==lo or out in (hi,lo): raise ValueError('Shorted comparator supply or output.')
        t=tag+channel
        # Open collector: sink only, external pull-up required. Smooth threshold ~2mV.
        lines.extend([f'R{t}ip {p} {lo} 1e9',f'R{t}im {m} {lo} 1e9',
            f'B{t}sink {out} {lo} I=v({out},{lo})*(1e-9+0.05*(1-tanh(v({p},{m})/0.002))*0.5*min(1,max(0,v({hi},{lo})/2)))'])
    if model in ('opamp','lm741'):
        p,m,out,hi,lo=nodes
        amp(p,m,out,hi,lo,'a',0 if model=='opamp' else 2,0 if model=='opamp' else 2,100)
    elif model in ('lm358','lm393'):
        p,m,out,p2,m2,out2,hi,lo=nodes
        if model=='lm358':
            amp(p,m,out,hi,lo,'a',0.02,1.5,100);amp(p2,m2,out2,hi,lo,'b',0.02,1.5,100)
        else:
            comparator(p,m,out,hi,lo,'a');comparator(p2,m2,out2,hi,lo,'b')
    elif model=='lm7805':
        inp,gnd,out=nodes
        if len(set(nodes))!=3: raise ValueError('Shorted regulator terminals.')
        lines.extend([f'B{tag}reg {tag}drive {gnd} V=min(5,max(0,v({inp},{gnd})-2))',f'R{tag}out {tag}drive {out} 0.1',f'R{tag}in {inp} {gnd} 1e6'])
    elif model=='lm317':
        inp,adj,out=nodes
        if len(set(nodes))!=3: raise ValueError('Shorted regulator terminals.')
        # Floating regulator maintains OUT-ADJ=1.25 V when input headroom permits.
        lines.extend([f'B{tag}reg {inp} {tag}drive V=max(2,v({inp},{adj})-1.25)',f'R{tag}out {tag}drive {out} 0.1',f'R{tag}adj {adj} {out} 1e9'])
    # Avoid stamping a resistor whose two terminals are intentionally tied.
    return [line for line in lines if not (line.startswith('R') and line.split()[1]==line.split()[2])]
