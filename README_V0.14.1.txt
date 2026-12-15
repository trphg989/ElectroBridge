ElectroBridge V0.14.1 — Arduino C++ Editor & Compiler
Base: fc307805e1cb5e7f8478d08b90f8dbb1200d3d4c (V0.14.0)

Apply patch to project root. No new npm or Python packages.
Install Arduino CLI from https://arduino.github.io/arduino-cli/latest/installation/
Ensure arduino-cli.exe is on PATH, then in PowerShell:
  arduino-cli version
  arduino-cli core update-index
  arduino-cli core install arduino:avr
  arduino-cli core list

LOCAL ONLY. Stop the previous backend; in a local PowerShell with the existing venv activated:
  cd backend
  $env:ELECTROBRIDGE_ARDUINO_COMPILE = '1'
  python -m uvicorn main:app --host 127.0.0.1 --port 8001
Do not expose the compiler through a tunnel, reverse proxy or public server. It is disabled by default
and blocked in the hosted DemoGateway. Compile only trusted sketches. The CLI is NOT a security sandbox.
There is no hardware upload. Board is fixed to arduino:avr:uno. A build is limited to 90 seconds,
32,000 characters of source, and one concurrent compile per backend process. The subprocess timeout
is not a guarantee that every child tool will terminate. Disable the compiler when not in use.

Frontend (another terminal in frontend):
  npm run build
  node --test tests/arduinoEngine.test.cjs
  npm run dev
Open http://127.0.0.1:5174/ (not a remote URL). Stop old Vite before starting another.
Backend test (in backend): python -m unittest test_arduino_compile_api -v

Acceptance checks:
1. C++ Blink example, line numbers and syntax colours.
2. Compile -> application HEX loaded, not running; Run -> D13 toggles.
3. Stop; C++ Digital Input -> Compile & Run -> D2 toggles D13.
4. Stop; remove a required semicolon -> Compile -> compiler diagnostic with line number;
   previous loaded firmware preserved, no automatic execution.
5. Export .ino and import it again. Existing native HEX examples still work.
6. Stop backend or disable compiler -> error shown, native examples still available.
7. Existing Virtual Electronics Lab works.

Validation here: 8 mocked compiler API tests passed; Python syntax checked;
TypeScript syntax transpile checked. Real Arduino CLI compilation, React type-check/build,
browser interaction and Windows integration NOT executed in the authoring environment.
ADC, UART, circuit co-simulation and arbitrary peripheral libraries remain outside scope.
