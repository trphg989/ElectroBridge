# ElectroBridge — Installation and local development

These instructions target the existing Windows development workflow. Use the repository and branch already configured for your machine. The product name is ElectroBridge; repository and folder names may retain the development suffix.

## Requirements
Git, compatible Python and Node.js/npm, and the repository's pinned dependencies. The RC4 Windows checks used Python 3.14 and Node 26. Install ngspice for SPICE integration and Arduino CLI with the `arduino:avr` core for optional local Uno compilation. Ensure executables are on PATH. Do not assume optional tools are available merely because the application starts.

From repository root, for a new environment only:

```powershell
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
cd frontend
npm.cmd ci
cd ..
```

For the backend, use a dedicated local terminal:

```powershell
cd "$env:USERPROFILE\ElectroBridge-V2"
& .\.venv\Scripts\Activate.ps1
cd backend
$env:ELECTROBRIDGE_ARDUINO_COMPILE = '0'
python -m uvicorn main:app --host 127.0.0.1 --port 8002
```

For optional local AI, configure GEMINI_API_KEY securely in the backend environment; never commit or display it. For trusted local compilation only, set ELECTROBRIDGE_ARDUINO_COMPILE=1 before starting the backend. Keep the backend bound to loopback.

In a separate terminal:

```powershell
cd "$env:USERPROFILE\ElectroBridge-V2\frontend"
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open http://127.0.0.1:5174. Stop each process with Ctrl+C.

## Regression
From repository root, run the reviewed `scripts/ElectroBridge_RC2_Check.ps1` using the project's virtual environment and installed frontend dependencies. The runner requires the tracked TestCircuits fixtures. Review execution policy locally; do not weaken machine-wide policy. Run npm audit and pip-audit separately. A passing build or audit is not a security certification.
