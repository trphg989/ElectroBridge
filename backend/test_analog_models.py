import unittest
from spice_api import Request, netlist, simulate, executable
from analog_models import PIN_COUNTS, analog_lines
from semiconductor_measurements import sensors


def e(kind,nodes,value=0,model=None):
    return dict(kind=kind,nodes=nodes,value=value,**({'model':model} if model else {}))


def follower(model='opamp',vin=2):
    pins=['N1','N3','N3','N2','0']
    if model=='lm358': pins=['N1','N3','N3','N1','N4','N4','N2','0']
    return Request(measurements=True,elements=[e('V',['N1','0'],vin),e('V',['N2','0'],12),e('U',pins,model=model),e('R',['N3','0'],10000)])


def comparator(high):
    return Request(measurements=True,elements=[e('V',['N1','0'],3 if high else 1),e('V',['N2','0'],2),e('V',['N3','0'],5),e('U',['N1','N2','N4','N2','N1','N5','N3','0'],model='lm393'),e('R',['N3','N4'],10000),e('R',['N3','N5'],10000)])


def regulator(model,vin=9):
    if model=='lm7805': return Request(measurements=True,elements=[e('V',['N1','0'],vin),e('U',['N1','0','N2'],model=model),e('R',['N2','0'],1000)])
    return Request(measurements=True,elements=[e('V',['N1','0'],vin),e('U',['N1','N3','N2'],model=model),e('R',['N2','N3'],240),e('R',['N3','0'],720),e('R',['N2','0'],1000)])


class AnalogTests(unittest.TestCase):
    def test_model_count(self): self.assertEqual(len(PIN_COUNTS),6)
    def test_unknown_model(self): self.assertRaises(ValueError,analog_lines,'ne555',['N1','N2','0'],1)
    def test_invalid_pin_count(self): self.assertRaises(ValueError,analog_lines,'opamp',['N1','0'],1)
    def test_injection(self): self.assertRaises(ValueError,analog_lines,'lm7805',['N1\n.end','0','N2'],1)
    def test_tied_inputs_allowed(self): self.assertIn('Eebic3again',netlist(follower())[0])
    def test_shorted_supply(self): self.assertRaises(ValueError,analog_lines,'opamp',['N1','N2','N3','0','0'],1)
    def test_dual(self):
        text,_=netlist(follower('lm358')); self.assertIn('Eebic3again',text);self.assertIn('Eebic3bgain',text)
    def test_comparator(self):
        text,_=netlist(comparator(True));self.assertIn('Bebic4asink N4 0 I=',text);self.assertIn('Bebic4bsink N5 0 I=',text)
    def test_regulator(self): self.assertIn('V=min(5,max(0,v(N1,0)-2))',netlist(regulator('lm7805'))[0])
    def test_adjustable(self): self.assertIn('V=max(2,v(N1,N3)-1.25)',netlist(regulator('lm317'))[0])
    def test_no_unverified_ic_current(self): self.assertNotIn(3,sensors(follower()))
    def test_dc_sweep(self):
        r=follower();r.mode='dc';r.sweep_source=0; self.assertIn('dc V1 0 5',netlist(r)[0])
    def test_no_same_node_input_resistor(self): self.assertFalse(any(line.startswith('R') and line.split()[1]==line.split()[2] for line in analog_lines('opamp',['0','N2','N3','N4','0'],1)))

    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_follower(self): self.assertAlmostEqual(self.voltage(follower(),'N3'),2,delta=.01)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_dual(self):
        result=simulate(follower('lm358')); self.assertAlmostEqual(next(s['values'][0] for s in result['series'] if s['node']=='N4'),2,delta=.01)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_741(self):
        # use a dual supply; shift negative rail to -5 V.
        r=follower('lm741');r.elements.append(type(r.elements[0])(**e('V',['N5','0'],-5)));r.elements[2].nodes[-1]='N5';self.assertAlmostEqual(self.voltage(r,'N3'),2,delta=.01)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_comparator_high(self): self.assertGreater(self.voltage(comparator(True),'N4'),4.9)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_comparator_low(self): self.assertLess(self.voltage(comparator(False),'N4'),.02)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_7805(self): self.assertAlmostEqual(self.voltage(regulator('lm7805'),'N2'),5,delta=.01)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_dropout(self): self.assertAlmostEqual(self.voltage(regulator('lm7805',6),'N2'),4,delta=.01)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_317(self): self.assertAlmostEqual(self.voltage(regulator('lm317'),'N2'),5,delta=.02)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_sweep(self):
        r=follower();r.mode='dc';r.sweep_stop=3;r.sweep_points=31;result=simulate(r);self.assertEqual(len(result['axis']),31);self.assertAlmostEqual(next(s['values'][-1] for s in result['series'] if s['node']=='N3'),3,delta=.01)
    def voltage(self,r,node): return next(s['values'][0] for s in simulate(r)['series'] if s['node']==node)
