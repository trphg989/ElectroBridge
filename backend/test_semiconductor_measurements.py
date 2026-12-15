import unittest
from unittest.mock import patch
from pathlib import Path
from types import SimpleNamespace
from spice_api import Request,netlist,parse_raw,simulate,executable
from semiconductor_measurements import describe,sensors,warnings
from test_semiconductor_models import e,req,volt


def measured(*elements):
    r=req(*elements);r.measurements=True;return r


def point(kind,model,values,currents):
    return describe(kind,model,values,currents)


class MeasurementTests(unittest.TestCase):
    def test_sensor_order_and_bulk(self):
        r=measured(e('V',['N1','0'],5),e('M',['N1','N2','0'],model='nmos'))
        text,_=netlist(r)
        self.assertIn('vmeas2_0 N1 ebint2_0 0',text)
        self.assertIn('vmeas2_1 N2 ebint2_1 0',text)
        self.assertIn('M2 ebint2_0 ebint2_1 ebint2_2 ebint2_2 EB_NMOS',text)
        self.assertIn('i(vmeas2_2)',text)
        self.assertIn('V1 ebint1_0 ebint1_1 DC 5',text)
    def test_no_sensors_in_ac_or_transient(self):
        for mode in ('ac','tran'):
            r=measured(e('A',['N1','0'],1),e('R',['N1','0'],1000));r.mode=mode
            self.assertEqual(sensors(r),{});self.assertNotIn('vmeas',netlist(r)[0])
    def test_raw_currents_and_duplicate_voltage(self):
        raw='No. Variables: 4\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\n 1 v(n1) voltage\n 2 i(vmeas1_0) current\n 3 vmeas1_1#branch current\nValues:\n0 5\n5\n.004\n-.004\n'
        result=parse_raw(raw,'op',['N1'],{1:['vmeas1_0','vmeas1_1']})
        self.assertEqual(result['terminal_currents'][1],[.004,-.004]);self.assertEqual(volt(result,'N1'),5)
    def test_raw_invalid_kcl(self):
        raw='No. Variables: 3\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\n 1 i(vmeas1_0) current\n 2 i(vmeas1_1) current\nValues:\n0 5\n.004\n-.003\n'
        with self.assertRaisesRegex(ValueError,'KCL'):parse_raw(raw,'op',['N1'],{1:['vmeas1_0','vmeas1_1']})
    def test_raw_missing_current(self):
        raw='No. Variables: 1\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\nValues:\n0 5\n'
        with self.assertRaisesRegex(ValueError,'Missing terminal'):parse_raw(raw,'op',['N1'],{1:['vmeas1_0','vmeas1_1']})
    def test_npn_power_and_region(self):
        m=point('Q','npn',[.0706151,.700212,0],[.0049293849,.0004299788,-.0053593637]);self.assertEqual(m['region'],'Saturation');self.assertAlmostEqual(m['power_w'],.0006491,places=6)
        self.assertEqual(point('Q','npn',[5,0,0],[1e-12,0,-1e-12])['region'],'Cutoff / leakage')
        self.assertEqual(point('Q','npn',[2,.7,0],[.002,.00002,-.00202])['region'],'Forward active')
    def test_pnp_signed(self):
        m=point('Q','pnp',[4.96973,4.27784,5],[-.00496973,-.00427784,.00924757]);self.assertEqual(m['region'],'Saturation');self.assertGreater(m['power_w'],0);self.assertLess(m['metrics']['VBE (V)'],0)
    def test_mos_polarity_and_regions(self):
        for model,volts,c in [('nmos',[.033274,5,0],[.004966726,0,-.004966726]),('pmos',[4.966726,0,5],[-.004966726,0,.004966726])]:
            m=point('M',model,volts,c);self.assertEqual(m['region'],'Linear / ohmic');self.assertAlmostEqual(m['metrics']['Effective RDS (Ω)'],6.7,places=2);self.assertGreater(m['power_w'],0)
        self.assertEqual(point('M','nmos',[5,3,0],[.025,0,-.025])['region'],'Saturation')
        self.assertFalse(point('M','pmos',[0,5,5],[-1e-12,0,1e-12])['conducting'])
    def test_diode_forward_reverse_and_led_power(self):
        m=point('D','led',[2.09463,0],[.00290537,-.00290537]);self.assertTrue(m['conducting']);self.assertAlmostEqual(m['power_w'],.0060857,places=6)
        self.assertEqual(point('D','zener',[-5.1,0],[-.005,.005])['region'],'Reverse conduction')
        self.assertFalse(point('D','diode',[-1,0],[-1e-12,1e-12])['conducting'])
    def test_dangling_control_reference(self):
        r=measured(e('V',['N1','N2'],0),e('R',['N1','N3'],1000),e('Q',['N4','N3','N5'],model='pnp'),e('V',['N5','0'],5),e('R',['N4','0'],1000))
        self.assertTrue(any('N2:' in w for w in warnings(r)))
    def test_insulated_gate_path_hint(self):
        r=measured(e('V',['N1','0'],5),e('C',['N1','N2'],1e-6),e('M',['N1','N2','0'],model='nmos'))
        self.assertTrue(any('N2: no potential DC path' in w for w in warnings(r)))
    def test_mocked_api_measurements(self):
        r=measured(e('V',['N1','0'],5),e('D',['N1','0'],model='diode'))
        raw='No. Variables: 5\nNo. Points: 1\nVariables:\n0 v(n1) voltage\n1 i(vmeas1_0) current\n2 i(vmeas1_1) current\n3 i(vmeas2_0) current\n4 i(vmeas2_1) current\nValues:\n0 5\n-.01\n.01\n.01\n-.01\n'
        def fake(*args,**kwargs):
            (Path(kwargs['cwd'])/'result.raw').write_text(raw,encoding='ascii');return SimpleNamespace(returncode=0)
        with patch('spice_api.executable',return_value='mock'),patch('spice_api.subprocess.run',side_effect=fake):
            result=simulate(r)
        self.assertEqual(result['element_currents'][0]['currents'],[-.01,.01]);self.assertEqual(result['measurements'][0]['element_index'],1);self.assertAlmostEqual(result['measurements'][0]['power_w'],.05)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_diode_and_led_currents(self):
        for model in ('diode','led'):
            r=measured(e('V',['N1','0'],5),e('R',['N1','N2'],1000),e('D',['N2','0'],model=model));result=simulate(r);m=result['measurements'][0]
            self.assertAlmostEqual(m['terminals'][0]['current'],(5-volt(result,'N2'))/1000,places=7);self.assertGreater(m['power_w'],0);self.assertTrue(m['conducting'])
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_npn_currents(self):
        for bias in (0,5):
            r=measured(e('V',['N1','0'],5),e('V',['N2','0'],bias),e('R',['N1','N3'],1000),e('R',['N2','N4'],10000),e('Q',['N3','N4','0'],model='npn'));result=simulate(r);m=result['measurements'][0]
            self.assertAlmostEqual(m['terminals'][0]['current'],(5-volt(result,'N3'))/1000,places=7);self.assertEqual(m['conducting'],bias==5)
            r.measurements=False;self.assertAlmostEqual(volt(simulate(r),'N3'),volt(result,'N3'),places=5)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_pnp_currents(self):
        for bias in (0,5):
            r=measured(e('V',['N1','0'],5),e('V',['N2','0'],bias),e('R',['N3','0'],1000),e('R',['N2','N4'],10000),e('Q',['N3','N4','N1'],model='pnp'));result=simulate(r);m=result['measurements'][0]
            self.assertAlmostEqual(m['terminals'][0]['current'],-volt(result,'N3')/1000,places=7);self.assertEqual(m['conducting'],bias==0)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_nmos_pmos_currents(self):
        for model in ('nmos','pmos'):
            for bias in (0,5):
                high=model=='pmos';r=measured(e('V',['N1','0'],5),e('V',['N2','0'],bias),e('R',['N3','0' if high else 'N1'],1000),e('M',['N3','N2','N1' if high else '0'],model=model));result=simulate(r);m=result['measurements'][0]
                self.assertAlmostEqual(m['terminals'][0]['current'],((0 if high else 5)-volt(result,'N3'))/1000,places=7);self.assertEqual(m['conducting'],bias==(0 if high else 5));self.assertAlmostEqual(m['terminals'][1]['current'],0,places=9)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_passive_measurements(self):
        result=simulate(measured(e('V',['N1','0'],5),e('R',['N1','N2'],1000),e('L',['N2','0'],.001),e('C',['N1','0'],1e-6)))
        by_index={x['element_index']:x['currents'] for x in result['element_currents']};self.assertAlmostEqual(by_index[1][0],.005,places=7);self.assertAlmostEqual(by_index[2][0],.005,places=7);self.assertAlmostEqual(by_index[3][0],0,places=7)
