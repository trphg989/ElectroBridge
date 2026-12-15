import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from pydantic import ValidationError
from fastapi import HTTPException
from spice_api import Element, Request, netlist, parse_raw, populate_sweep, simulate, executable
from semiconductor_measurements import sensors
from test_semiconductor_models import e


def circuit(**kwargs):
    return Request(elements=[e('V',['N1','0'],5),e('R',['N1','N2'],1000),e('D',['N2','0'],model='diode')],mode='dc',**kwargs)


def raw(axis=(0,2.5,5), bad=False, axis_name='v(v-sweep)'):
    rows=[(v,v,d,(v-d)/1000,-(v-d)/1000) for v,d in zip(axis,(0,.8,.86))]
    if bad: rows[-1]=(*rows[-1][:-1],0)
    return f'No. Variables: 5\nNo. Points: {len(rows)}\nVariables:\n0 {axis_name} voltage\n1 v(n1) voltage\n2 v(n2) voltage\n3 i(vmeas3_0) current\n4 vmeas3_1#branch current\nValues:\n'+''.join(str(i)+' '+'\n'.join(map(str,row))+'\n' for i,row in enumerate(rows))

class SweepTests(unittest.TestCase):
    def test_netlist_and_sensors(self):
        r=circuit(sweep_points=3);text,probes=netlist(r)
        self.assertIn('dc V1 0 5 2.5',text);self.assertEqual(probes,['N1','N2']);self.assertEqual(list(sensors(r)),[3]);self.assertIn('i(vmeas3_0)',text)
    def test_reverse_and_selected_source(self):
        r=circuit(sweep_start=5,sweep_stop=0,sweep_points=3);r.elements.insert(0,Element(**e('V',['N3','0'],7)));r.sweep_source=1
        text,_=netlist(r);self.assertIn('dc V2 5 0 -2.5',text);self.assertIn('V1 N3 0 DC 7',text)
    def test_reject_wrong_source(self):
        for i in (1,2,49):
            with self.assertRaisesRegex(ValueError,'DC voltage source'):netlist(circuit(sweep_source=i))
    def test_reject_bounds(self):
        for kw in ({'sweep_points':1},{'sweep_points':502},{'sweep_points':2.5},{'sweep_start':1001},{'sweep_stop':float('nan')}):
            with self.assertRaises(ValidationError):circuit(**kw)
        with self.assertRaisesRegex(ValueError,'step'):netlist(circuit(sweep_start=5,sweep_stop=5))
    def test_parse_each_sample_and_measurement(self):
        r=circuit(sweep_points=3);result=parse_raw(raw(),'dc',['N1','N2'],sensors(r));populate_sweep(r,result)
        self.assertEqual(result['axis'],[0,2.5,5]);d=result['sweep_devices'][0];self.assertEqual(d['element_index'],2);self.assertFalse(d['samples'][0]['conducting']);self.assertTrue(d['samples'][-1]['conducting']);self.assertAlmostEqual(d['samples'][-1]['power_w'],.86*.00414)
    def test_alternate_axis_and_reverse(self):
        r=circuit(sweep_start=5,sweep_stop=0,sweep_points=3);result=parse_raw(raw((5,2.5,0),axis_name='v-sweep'),'dc',['N1','N2'],sensors(r));populate_sweep(r,result);self.assertEqual(result['axis'],[5,2.5,0])
    def test_bad_sample_kcl(self):
        with self.assertRaisesRegex(ValueError,'KCL'):parse_raw(raw(bad=True),'dc',['N1','N2'],sensors(circuit()))
    def test_incomplete_axis(self):
        r=circuit(sweep_points=4);result=parse_raw(raw(),'dc',['N1','N2'],sensors(r))
        with self.assertRaisesRegex(ValueError,'axis'):populate_sweep(r,result)
    def test_mocked_api(self):
        def fake(*args,**kwargs):
            (Path(kwargs['cwd'])/'result.raw').write_text(raw());return SimpleNamespace(returncode=0)
        with patch('spice_api.executable',return_value='mock'),patch('spice_api.subprocess.run',side_effect=fake):
            result=simulate(circuit(sweep_points=3));self.assertEqual(len(result['sweep_devices'][0]['samples']),3)
            with self.assertRaises(HTTPException) as err:simulate(circuit(sweep_points=4))
            self.assertEqual(err.exception.status_code,422)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_diode_led(self):
        for model in ('diode','led'):
            r=circuit();r.elements[2].model=model;result=simulate(r);samples=result['sweep_devices'][0]['samples'];self.assertEqual(len(samples),101)
            self.assertFalse(samples[0]['conducting']);self.assertTrue(samples[-1]['conducting'])
            for v,s in zip(result['axis'],samples):self.assertAlmostEqual(s['terminals'][0]['current'],(v-s['metrics']['VF (V)'])/1000,places=7)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_divider_reverse(self):
        r=Request(mode='dc',elements=[e('V',['N1','0'],5),e('R',['N1','N2'],1000),e('R',['N2','0'],1000)],sweep_start=10,sweep_stop=0,sweep_points=101)
        result=simulate(r);self.assertEqual(len(result['axis']),101);self.assertEqual(result['sweep_devices'],[])
        for x,y in zip(result['axis'],next(s['values'] for s in result['series'] if s['node']=='N2')):self.assertAlmostEqual(y,x/2,places=7)
    @unittest.skipUnless(executable(),'ngspice executable not installed')
    def test_real_transistor_control_sweeps(self):
        for model in ('npn','pnp','nmos','pmos'):
            high=model in ('pnp','pmos');bjt=model in ('npn','pnp');elements=[e('V',['N1','0'],5),e('V',['N2','0'],0),e('R',['N3','0' if high else 'N1'],1000)]
            if bjt:elements.append(e('R',['N2','N4'],10000))
            elements.append(e('Q' if bjt else 'M',['N3','N4' if bjt else 'N2','N1' if high else '0'],model=model))
            result=simulate(Request(mode='dc',elements=elements,sweep_source=1,sweep_start=5 if high else 0,sweep_stop=0 if high else 5,sweep_points=101));samples=result['sweep_devices'][0]['samples']
            self.assertFalse(samples[0]['conducting']);self.assertTrue(samples[-1]['conducting']);self.assertAlmostEqual(abs(samples[-1]['terminals'][0]['current']),.005,delta=.0003)
