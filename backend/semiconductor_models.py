"""Original illustrative SPICE models, not manufacturer models or ratings."""
# Fixed allowlist. Never interpolate user-supplied model text.
MODELS = {
    'diode': ('D', '.model EB_D D(IS=1e-12 N=1.5 RS=0.2 CJO=10p)'),
    'led': ('D', '.model EB_LED D(IS=1e-20 N=2 RS=5 CJO=10p)'),
    'rectifier': ('D', '.model EB_RECT D(IS=1e-9 N=1.8 RS=0.1 CJO=20p TT=2u)'),
    'signal': ('D', '.model EB_SIG D(IS=2e-12 N=1.5 RS=0.5 CJO=4p TT=4n)'),
    'zener': ('D', '.model EB_Z D(IS=1e-12 N=1.5 RS=2 BV=5.1 IBV=5m)'),
    'schottky': ('D', '.model EB_SCH D(IS=1e-7 N=1.1 RS=0.2 CJO=30p)'),
    'npn': ('Q', '.model EB_NPN NPN(IS=1e-14 BF=100 VAF=80 CJE=10p CJC=5p TF=0.5n)'),
    'pnp': ('Q', '.model EB_PNP PNP(IS=1e-14 BF=100 VAF=80 CJE=10p CJC=5p TF=0.5n)'),
    'nmos': ('M', '.model EB_NMOS NMOS(LEVEL=1 VTO=2 KP=0.05 LAMBDA=0.02)'),
    'pmos': ('M', '.model EB_PMOS PMOS(LEVEL=1 VTO=-2 KP=0.05 LAMBDA=0.02)'),
}

def model_line(kind, model, nodes, index):
    if model not in MODELS or MODELS[model][0] != kind:
        raise ValueError('Unknown or incompatible educational semiconductor model.')
    definition = MODELS[model][1]
    name = definition.split()[1]
    # API terminal order D: A,K; Q: C,B,E; M: D,G,S. Bulk tied to source.
    terminals = [*nodes, nodes[2]] if kind == 'M' else nodes
    return f'{kind}{index} '+ ' '.join(terminals) + ' ' + name + (' W=10u L=10u' if kind=='M' else ''), definition
