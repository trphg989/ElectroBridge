# ElectroBridge — User guide

Release candidate 1.0.0-rc.4

## Getting started
Open the application and choose Virtual Electronics Lab for schematic design, Arduino Lab for firmware experiments, or Circuit Tutor for guided physics. Component Finder, Component Passport, Datasheet Decoder and Component Alternatives support component research. Verify component identities, pinouts and ratings against manufacturer documentation.

## Virtual Electronics Lab
1. Select a component in the library, place it on the canvas and edit its value in Inspector.
2. Use Draw wire to connect terminals. Click empty canvas to add bends. Add explicit junctions to branch; crossing wires alone do not connect.
3. Include a ground reference for analog circuits. Use Check connectivity before simulation.
4. Choose Automatic, Live DC, SPICE, Digital Logic or Arduino MCU as appropriate. Run or configure the selected engine.
5. Review voltage, current, power and warnings. Current is signed; ambiguous wire currents are not animated. Current-flow animation is illustrative.

Use the virtual multimeter, oscilloscope, signal generator and logic analyzer where supported by the selected circuit/engine. Use the AC laboratory for sinusoidal steady-state series circuit analysis. Digital X and Z represent unknown and high-impedance states, not physical voltages.

## Arduino workflow
Place an Uno, connect its GND to a Ground symbol, and wire D9 through a 330 ohm resistor and LED to ground (correct LED polarity). Select Arduino MCU. In the Arduino C++ Editor, enter:

```cpp
void setup() { pinMode(9, OUTPUT); }
void loop() {
  digitalWrite(9, HIGH); delay(750);
  digitalWrite(9, LOW); delay(750);
}
```

Compile using the local opt-in compiler or load compatible application HEX firmware where supported. Run the simulation and inspect GPIO, ADC, PWM and serial data. The expected simulated period is 1.5 s; wall-clock speed may differ. Stop before changing firmware. Editing source invalidates the shared compiled artifact; compile again. Only supported MCU circuit topologies are simulated. GPIO protection warnings are educational, not hardware safety certification.

## AI engineering assistance
Inspect circuit findings and compiler diagnostics. AI Engineering Copilot can explain evidence and propose code repair. Review a proposed change before applying it, compile again, then verify circuit behavior. Optional Gemini requests may send selected circuit/code context to the provider. Do not submit secrets or confidential material. Provider availability and quota can affect results; local findings remain useful without AI.

## Save and restore
Use Save for local schematic storage, Export JSON for a schematic backup, and Export Project + Code for a portable schematic and sketch. Load / Import accepts supported JSON formats. Keep a backup before clearing a workspace or browser storage. Firmware must be compiled or loaded again when necessary; a project is not a running CPU snapshot. Browser storage is not cloud synchronization.

## Acceptance checklist (manual; not yet signed off)
- Import the LED example, compile and observe blinking.
- Export Project + Code, alter resistor and sketch, import and verify both restored.
- Save, reload, and check schematic and sketch persistence; switch between labs and confirm shared sketch.
- Confirm stale firmware is not reused after source edit; check error handling for invalid project JSON.
- Run a representative MCU circuit for 5 minutes, stop, and observe CPU/memory recovery in browser task manager; repeat on a second browser/device if available.
- Verify AI offline fallback, warning visibility and absence of unexpected console errors.

## Limitations
Educational idealized models and sampled MCU coupling do not replace physical measurement, device datasheets or professional safety analysis. Unsupported models must not be treated as validated simulation results.
