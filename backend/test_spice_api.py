import unittest
from spice_api import Request,netlist,parse_raw,executable,simulate
class SpiceTests(unittest.TestCase):
 def request(self,mode='op'):
  return Request(mode=mode,elements=[{'kind':'V','nodes':['N1','0'],'value':5},{'kind':'R','nodes':['N1','0'],'value':1000}])
 def test_op(self):
  text,probes=netlist(self.request());self.assertIn('V1 N1 0 DC 5',text);self.assertEqual(probes,['N1'])
 def test_injection(self):
  r=self.request();r.elements[0].nodes[0]='N1\n.end';self.assertRaises(ValueError,netlist,r)
 def test_short(self):
  r=self.request();r.elements[0].nodes=['0','0'];self.assertRaises(ValueError,netlist,r)
 def test_ac_requires_source(self): self.assertRaises(ValueError,netlist,self.request('ac'))
 def test_transient(self): self.assertIn('tran ',netlist(self.request('tran'))[0])
 def test_raw(self):
  text='No. Variables: 1\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\nValues:\n0 5.0\n';self.assertEqual(parse_raw(text,'op',['N1'])['series'][0]['values'],[5])
 def test_complex(self):
  text='No. Variables: 2\nNo. Points: 1\nVariables:\n 0 frequency frequency\n 1 v(n1) voltage\nValues:\n0 1000,0\n 3,4\n';self.assertEqual(parse_raw(text,'ac',['N1'])['series'][0]['values'],[5])
 def test_ac_variable_attributes(self):
  text='No. Variables: 2\nNo. Points: 2\nVariables:\n 0 frequency frequency grid=3\n 1 v(n1) voltage\nValues:\n0 10,0\n 3,4\n1 100,0\n 0,-2\n'
  r=parse_raw(text,'ac',['N1']);self.assertEqual(r['axis'],[10,100]);self.assertEqual(r['series'][0]['values'],[5,2]);self.assertAlmostEqual(r['series'][0]['phase_deg'][1],-90)
 def test_invalid_variable_index(self):
  text='No. Variables: 2\nNo. Points: 1\nVariables:\n 0 frequency frequency grid=3\n 0 v(n1) voltage\nValues:\n0 10,0\n 3,4\n'
  self.assertRaises(ValueError,parse_raw,text,'ac',['N1'])
 def test_duplicate_variable_name(self):
  text='No. Variables: 2\nNo. Points: 1\nVariables:\n 0 frequency frequency\n 1 frequency frequency\nValues:\n0 10,0\n 3,4\n'
  self.assertRaises(ValueError,parse_raw,text,'ac',['N1'])
 def test_op_duplicate_scale_same_value(self):
  text='No. Variables: 2\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\n 1 v(n1) voltage\nValues:\n0 5\n 5\n'
  self.assertEqual(parse_raw(text,'op',['N1'])['series'][0]['values'],[5])
 def test_op_duplicate_scale_conflict(self):
  text='No. Variables: 2\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\n 1 v(n1) voltage\nValues:\n0 5\n 4\n'
  self.assertRaisesRegex(ValueError,'Conflicting duplicate',parse_raw,text,'op',['N1'])
 def test_variable_count_diagnostic(self):
  text='No. Variables: 2\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\nValues:\n0 5\n'
  self.assertRaisesRegex(ValueError,'expected 2 variables, found 1',parse_raw,text,'op',['N1'])
 def test_trailing_data_rejected(self):
  text='No. Variables: 1\nNo. Points: 1\nVariables:\n 0 v(n1) voltage\nValues:\n0 5\n 6\n'
  self.assertRaisesRegex(ValueError,'trailing',parse_raw,text,'op',['N1'])
 def test_incomplete(self): self.assertRaises(ValueError,parse_raw,'','op',['N1'])
 @unittest.skipUnless(executable(),'ngspice executable not installed')
 def test_real_operating_point(self):
  r=simulate(self.request());self.assertAlmostEqual(r['series'][0]['values'][0],5,places=5)
 @unittest.skipUnless(executable(),'ngspice executable not installed')
 def test_real_ac(self):
  r=simulate(Request(mode='ac',elements=[{'kind':'A','nodes':['N1','0'],'value':1},{'kind':'R','nodes':['N1','N2'],'value':1000},{'kind':'C','nodes':['N2','0'],'value':1e-6}]));self.assertGreater(len(r['axis']),10);self.assertGreater(r['series'][1]['values'][0],.9);self.assertLess(r['series'][1]['values'][-1],.01)
 @unittest.skipUnless(executable(),'ngspice executable not installed')
 def test_real_transient(self):
  r=simulate(Request(mode='tran',elements=[{'kind':'A','nodes':['N1','0'],'value':1},{'kind':'R','nodes':['N1','0'],'value':1000}]));self.assertGreater(len(r['axis']),10);self.assertGreater(max(r['series'][0]['values']),.9)
if __name__=='__main__':unittest.main()
