ElectroBridge V2 v0.13.0 Engineering Inspector test circuits
Extract the contents into TestCircuits\EngineeringInspector.
Import JSON with Load / Import. Enable Results. Expand AI Engineering Inspector using Inspect circuit.
The first six cases are schematic checks: do not simulate intentional source shorts or direct-powered LED faults merely to check warnings.

01_Healthy_LED: SPICE, no topology finding. DC OP should yield LED current near 2.905 mA.
02_Missing_Ground: SPICE, Missing ground reference.
03_Unwired_LED: SPICE, R2.2 and D3.A Unwired terminal.
04_Shorted_Source: SPICE, Both terminals on the same net for V1 (error).
05_LED_No_Resistor: SPICE, LED directly across ideal DC source (warning).
06_Invalid_Resistance: SPICE, Invalid component value for R2 (0 ohm).
07_Floating_Logic: Digital Logic, floating input and unknown X probe.
08_Driver_Conflict: Digital Logic, Multiple drivers (error) and X probe.
09_Feedback_Loop: Digital Logic, simulation error for combinational loop.
10_Mixed_Circuit: Digital Logic, mixed-circuit and unsupported model errors.
11_Healthy_AND: Digital Logic, output 0 and no findings.
12_LED_Off: SPICE DC operating point, LED not conducting (info).
13_Open_Switch: Live DC, Run DC simulation, Open switch (info), zero current. Close switch to remove observation.
14_Unsupported_NE555: select SPICE, unsupported model plus unwired terminals. Do not run.
15_Intentional_High_Impedance: Digital Logic, Reset then Step, Z probes; warnings, not errors. OE is intentionally disabled.

Repair test: import 06, select R2 and change 0 ohm to 1 kOhm using the existing Inspector. Invalid value error should disappear without reloading.
Filter test: choose Errors, Warnings, Observations, All findings.
Select component test: select the relevant component from a finding.
Report export: Export inspection JSON, inspect downloaded file. This report is not a schematic.
AI test: optionally click Explain with Gemini; expected evidence-based English review, or clear service error with local report still visible. Do not send sensitive information in component labels.
