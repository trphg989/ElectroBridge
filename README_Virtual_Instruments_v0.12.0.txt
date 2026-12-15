ElectroBridge V2 V0.12.0 Virtual Instruments (panel-based)
Install: extract this archive at C:\Users\Vito Corleone\ElectroBridge-V2, overwrite existing files.
Requires V0.11.1 and existing backend. No dependencies or backend edits.
Extract test archive into TestCircuits\VirtualInstruments.
From frontend: npm run build
npx tsc --ignoreConfig --strict --target ES2020 --module commonjs --rootDir src --outDir ".\node_modules\.electrobridge-tests" src/instrumentMeasurements.ts src/workspaceProject.ts src/waveformMeasurements.ts src/virtualLabNetlist.ts src/sequentialLogic.ts
node tests/instrumentMeasurements.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\VirtualInstruments"
node tests/digitalLogic.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\DigitalLogic"
node tests/sequentialLogic.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\SequentialLogic"

Implementation: DMM uses live DC or SPICE DC op readings; differential voltage and signed current; no loading. Scope uses returned transient samples, up to 6 channels, two cursors A/B and CSV. Logic analyzer uses sampled history (128 ticks, up to 8 selected probes), cursor and CSV. Function Generator edits an existing AC source amplitude (peak), shared transient frequency and capture duration. Apply then Run SPICE. Sine only, zero offset; no physical real-time generator.
No new library models, no electrically active instrument symbols; existing instrument symbols remain schematic-only. Analog IC currents intentionally unavailable; no resistance/continuity or AC multimeter mode. Settings/captures are session-only apart from the source amplitude (saved in circuit). Existing schematic JSON format unchanged.
Verification here: 23 instrument tests (9 JSON topology, measurement algorithms with synthetic data, actual digital capture simulation), 49 combinational and 21 sequential tests, strict TS helper compilation, 5 TSX transpilation checks. No full React production build, browser test or real ngspice invocation in this environment.
