V0.12.0 Virtual Instruments - UI acceptance fixtures
01 Scope RC: SPICE transient 0.01s, 1000Hz. Probe N2 (R2/C3), reference N1 (source). Expected ~0.847 V peak, 1.69 Vpp, 0.599 Vrms, 1000 Hz, -32 degrees. Try extra N1 trace, cursor A/B, export CSV.
02 Meter Divider: Live DC Run DC simulation. DMM DC voltage red N2 black 0 = 2.5 V; reverse = -2.5 V; R2 current 2.5 mA. SPICE DC OP alternative.
03 Meter LED: SPICE DC OP. DMM DC current select D3.A (into terminal), ~2.905 mA; D3.K ~-2.905 mA. Voltage across LED ~2.095 V. Check CSV A units.
04 Meter Switch: Live DC Run DC simulation. Select R2 current: Closed = 5 mA; open = 0 mA. If initial switch open, click to close. After a short recalculation choose reading again if selection resets.
05 Generator RC: Function Generator: select V1, amplitude 2 V peak, frequency 2000 Hz, capture duration 0.005 s. Apply generator settings, then Run SPICE. Scope N1 ~2 V peak, 4 Vpp, 2000 Hz; N2 ~1.245 V peak, phase ~-51.5 deg.
06 Analyzer Clock: Digital Logic, Reset, Step 4 times. Probe sequence 1,0,1,0. Cursor select tick; CSV.
07 Analyzer Counter: Reset, Step 31 times or Run then Pause. At tick31 all four outputs 0; select channels and move cursor.
08 Analyzer High Impedance: Reset then Step. Two outputs Z. CSV preserves Z.
09 Analyzer DFF: Reset, Step 1 Q=1, QN=0; change D to 0, Step2 Q stays 1; Step3 Q=0, QN=1. Compare channels.
Fixtures reuse verified earlier schematics with new test names and one amplitude change. Generator frequency and duration are entered manually because project JSON stores only schematic. Analog values are expected targets, not measured in this environment.
