# ElectroBridge — Cloud Release Candidate

AI-powered electronics learning workspace: identify components, interpret datasheets, collect evidence, simulate ideal circuits, diagnose simulated faults, and compare manually entered component specifications.

## Deploy on Render

1. Create a new private GitHub repository and push this clean source snapshot. No `.env`, personal SQLite data, or Git history is included.
2. In Render, create a Blueprint connected to that repository (`render.yaml`), or a Docker Web Service from the repository root. Select Free for initial testing; verify current limits before upgrading.
3. Enter `GEMINI_API_KEY` (prefer a dedicated demo project/key with a quota/budget) and `ELECTROBRIDGE_DEMO_PASSWORD` (a unique random password of at least 16 characters) as secret environment variables. Do not publish them in the repository, video, or project description.
4. Render sets `PORT` and `RENDER_EXTERNAL_URL`; the gateway uses the HTTPS origin automatically. Health check: `/healthz` (only liveness), not the authenticated `/api/health`.
5. When deployed, open the actual Render HTTPS URL, username `demo`, then the demo password. Test from a phone with Tailscale disconnected. Use Logout to end the session.

## Local checks

With the original project virtual environment activated, in `backend`: `python -m unittest discover -s . -p "test_*.py" -v` and `python -m pip check`. In `frontend`: `npm ci`, `npm run build`, `npm audit`. The upload lacked the original ESLint configuration, so run lint in the original project or restore that config before running lint here.

Optional local Docker check: `docker build -t electrobridge-demo .` and run using an untracked env file with demo credentials, mapping localhost port 8000 to container port 10000. For this local check use `http://127.0.0.1:8000`.

## Limits

This is a shared-password demo with one worker and in-memory sessions, not a multi-user production service. All signed-in users share the demo Passport database and can modify it. Use only non-sensitive demo data; it starts empty, and Free storage is ephemeral. Free instances may cold start and have constrained memory. The educational solvers use idealized circuit models; AI identification and compatibility results require verification. No real-world safety or replacement certification is implied. Limit who receives the password and monitor AI usage. No deployment, dependency installation on Render, or real Gemini request is guaranteed by this bundle alone.
