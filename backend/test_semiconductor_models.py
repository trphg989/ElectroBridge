import unittest
from spice_api import Request, netlist, simulate, executable
from semiconductor_models import MODELS

def e(kind,nodes,value=0,model=None):
    return dict(kind=kind,nodes=nodes,value=value,model=model)
def req(*elements,mode='op'):
    return Request(elements=list(elements),mode=mode)
def volt(result,node):
    return next(s['values'][0] for s in result['series'] if s['node']==node)
class SemiconductorTests(unittest.TestCase):
    def test_all_models(self):
        for name,(kind,definition) in MODELS.items():
            nodes=['N1','0'] if kind=='D' else ['N1','N2','0']
            text,_=netlist(req(e('V',['N1','0'],5),e(kind,nodes,model=name)))
            self.assertIn(definition,text)
    def test_model_injection(self):
        with self.assertRaises(ValueError):netlist(req(e('V',['N1','0'],5),e('D',['N1','0'],model='diode\n.end')))
    def test_wrong_family(self):
        with self.assertRaises(ValueError):netlist(req(e('V',['N1','0'],5),e('D',['N1','0'],model='npn')))
    def test_missing_model(self):
        with self.assertRaises(ValueError):netlist(req(e('V',['N1','0'],5),e('D',['N1','0'])))
    def test_wrong_terminal_count(self):
        with self.assertRaises(ValueError):netlist(req(e('V',['N1','0'],5),e('Q',['N1','0'],model='npn')))
    def test_bjt_order(self):
        text,_=netlist(req(e('V',['N1','0'],5),e('Q',['N1','N2','0'],model='npn')));self.assertIn('Q2 N1 N2 0 EB_NPN',text)
    def test_mos_bulk(self):
        text,_=netlist(req(e('V',['N1','0'],5),e('M',['N1','N2','0'],model='nmos')));self.assertIn('M2 N1 N2 0 0 EB_NMOS',text)
    def test_shared_base_collector(self):
        netlist(req(e('V',['N1','0'],5),e('Q',['N1','N1','0'],model='npn')))
    def test_model_dedup(self):
        text,_=netlist(req(e('V',['N1','0'],5),e('D',['N1','0'],model='diode'),e('D',['N1','0'],model='diode')));self.assertEqual(text.count('.model EB_D '),1)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_diode(self):
        r=simulate(req(e('V',['N1','0'],5),e('R',['N1','N2'],1000),e('D',['N2','0'],model='diode')));self.assertTrue(.4<volt(r,'N2')<1.2)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_npn(self):
        for bias in (0,5):
            r=simulate(req(e('V',['N1','0'],5),e('V',['N2','0'],bias),e('R',['N1','N3'],1000),e('R',['N2','N4'],10000),e('Q',['N3','N4','0'],model='npn')));self.assertTrue(volt(r,'N3')>4.9 if bias==0 else volt(r,'N3')<.5)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_nmos(self):
        for bias in (0,5):
            r=simulate(req(e('V',['N1','0'],5),e('V',['N2','0'],bias),e('R',['N1','N3'],1000),e('M',['N3','N2','0'],model='nmos')));self.assertTrue(volt(r,'N3')>4.9 if bias==0 else volt(r,'N3')<.5)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_pnp(self):
        r=simulate(req(e('V',['N1','0'],5),e('R',['N2','0'],1000),e('R',['N3','0'],10000),e('Q',['N2','N3','N1'],model='pnp')));self.assertGreater(volt(r,'N2'),4.5)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_pmos(self):
        r=simulate(req(e('V',['N1','0'],5),e('R',['N2','0'],1000),e('M',['N2','0','N1'],model='pmos')));self.assertGreater(volt(r,'N2'),4.5)
