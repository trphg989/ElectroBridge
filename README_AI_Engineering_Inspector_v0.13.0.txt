ElectroBridge V2 - AI Engineering Inspector v0.13.0
Baseline: Virtual Instruments v0.12.0 with all preceding V2 updates installed.
Install: extract this archive into ElectroBridge-V2, replacing matching files.
Back up the existing source first, particularly backend/main.py (this update adds one router).
Do NOT extract into ElectroBridge (V1) or the deployed cloud project.
No new npm/pip dependencies are intended. The optional API uses the project's existing google-genai dependency and GEMINI_API_KEY configuration. Never put keys in frontend code or test circuits.

Frontend:
  npm run build
  npm run dev
Backend: restart the existing Uvicorn server after activating its venv and setting ELECTROBRIDGE_NGSPICE.
Testing (frontend working directory, Windows PowerShell with TypeScript supporting --ignoreConfig):
  npx tsc --ignoreConfig --strict --target ES2020 --module commonjs --rootDir src --outDir ".\node_modules\.electrobridge-tests" src/engineeringInspector.ts src/workspaceProject.ts src/instrumentMeasurements.ts src/waveformMeasurements.ts src/sequentialLogic.ts
  node tests/engineeringInspector.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\EngineeringInspector"
  node tests/digitalLogic.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\DigitalLogic"
  node tests/sequentialLogic.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\SequentialLogic"
  node tests/instrumentMeasurements.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\VirtualInstruments"
Backend (activated venv, backend directory):
  python -m unittest test_engineering_inspector_api -v

UI: Results must be enabled. Locate AI Engineering Inspector below the schematic results and above SPICE Analysis. Click Inspect circuit to expand. Findings update with the current schematic. Errors are structural/engine issues; warnings are review prompts, not necessarily faults. Information includes intentional operating states. Run the relevant engine to obtain actual measurement evidence. Select component selects its symbol and opens the existing part inspector. Export inspection JSON exports a diagnostic report, NOT an importable schematic.
Optional Explain with Gemini sends a bounded circuit/diagnostic snapshot to the configured Gemini API through the local backend. The user must explicitly click it. No automatic edits are applied. If AI unavailable, local rules remain functional. Uses current configured model default gemini-3.5-flash-lite or optional ELECTROBRIDGE_INSPECTOR_MODEL server override. No live provider call was tested in the build environment.

Validation performed: TypeScript strict compile (helpers, target ES2020), TSX syntax transpilation (3 files), 23 new frontend tests, 49 combinational, 21 sequential, 23 instrument regression tests, 7 new FastAPI endpoint tests with mocked Gemini. 15 schematic fixtures. The analog measurement tests use synthetic solver response fixtures. Full React production build, real browser, real ngspice, actual Gemini service and full existing backend regression were not run in this environment.
Limitations: topology rules only, no comprehensive ERC, no manufacturer ratings or safety certification, no physical mixed-signal simulation, no automatic rewiring, no guarantee all faults are found. DC/OP evidence is summarized; AC/transient/sweep point counts are shown, not full waveform AI analysis. No waveform arrays are uploaded.
