ElectroBridge V2 v0.11.1 — Sequential logic test projects
Import each JSON with Load / Import. Engine Digital Logic. Reset, then Step.
Each Step toggles all Clock generators; first step is rising, second falling.
01 DFF: Q=1 QN=0 on step 1. Toggle D to 0, step 2 holds, step 3 Q=0.
02 JK: J=K=1; Q=1 on step 1, holds on 2, Q=0 on 3.
03 Counter: Q0..Q3 = 1000 on step 1, 0100 on step 3, 0000 on step 31.
04 74HC595: SER=1, SRCLK=clock, RCLK=I4 initially 0. Step three times, toggle I4 to 1, step once. Q0,Q1=1. QH' is shift stage 7.
05 CD4017: Q1=1 after step 1; Q0=1 after step 19; CARRY high for counts 0..4.
06 DFF reset asserted: Q=0 QN=1.
07 Counter disabled: all Q=0.
08 74HC595 OE high: probes Z after Step.
09 CD4017 inhibit: Q0=1 Q1=0.
10 Clock: probe 1,0,1,0 on successive steps.
Timing Diagram records last 128 steps of connected probes. Add a probe to clock for clock trace.
Run/Pause uses approximately 350 ms wall-clock per simulation step. No physical timing.
Shift-click logic input in Select/Move mode to toggle (ordinary click/drag selects/moves).
Reset initializes educational zero state; control inputs sampled on Step, not continuously. Save/Load stores schematic, not runtime state/history. Structural edits reset runtime. 74HC595 simultaneous rising shift and latch captures previous shift register. All models abstract, not manufacturer timing models.
