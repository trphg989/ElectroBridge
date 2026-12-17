# ElectroBridge

**AI-Powered Electronics Learning & Simulation Platform**

Design | Simulate | Program | Analyze | Learn

Current version: **1.0.0-rc.4**
Created by: Phuong Nguyen, Lam Tran, Thanh Pham, and Bao Tran

## Overview

ElectroBridge is an integrated educational electronics
workspace combining circuit design, deterministic simulation,
embedded programming, virtual instruments and AI-assisted
engineering analysis.

## Core Features

- Virtual Electronics Lab
- DC and AC circuit simulation
- SPICE operating point, transient and sweep analysis
- Semiconductor simulation
- Digital and sequential logic
- Virtual multimeter, oscilloscope and logic analyzer
- Signal generator
- Arduino Uno firmware simulation
- GPIO, ADC, PWM and serial monitoring
- AI Engineering Inspector
- AI Engineering Copilot
- AI-assisted Arduino code repair
- Component Finder and Component Passport
- Datasheet Decoder and Component Alternatives
- Integrated schematic and source-code projects

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| Circuit simulation | Deterministic solvers, ngspice |
| MCU simulation | AVR8js |
| Local compiler | Arduino CLI |
| Artificial intelligence | Google Gemini |
| Deployment | Docker, Render |

## Validation

- Backend: 438 passing tests
- Frontend: 243 checks in the established test inventory
- Total regression inventory: 681 checks
- All 11 automated validation groups passed
- TypeScript and production build passed
- Python and npm audits reported no known vulnerabilities
  in the tested environments

Cloud deployment and browser acceptance remain separate
release gates.

## Documentation

- [Product overview](docs/PRODUCT_OVERVIEW.md)
- [User guide](docs/USER_GUIDE.md)
- [Installation](docs/INSTALLATION.md)
- [Deployment and security](docs/DEPLOYMENT_SECURITY.md)
- [Changelog](docs/CHANGELOG_1.0.md)

## Local Development

Follow the installation guide to configure Python, Node.js,
ngspice and optional Arduino CLI.

Run the backend and frontend in separate terminals.
Keep development services bound to loopback.

The unified Windows regression runner is available at
scripts/ElectroBridge_RC2_Check.ps1.

## Hosted Demo

The repository includes a Dockerfile and Render configuration.

Connect the private ElectroBridge repository to a staging
Docker Web Service and select the develop-v2 branch.

Configure GEMINI_API_KEY and ELECTROBRIDGE_DEMO_PASSWORD
as server-side secrets. Use a dedicated, quota-limited AI key
and a unique password of at least 16 characters.

Render supplies PORT and RENDER_EXTERNAL_URL.
Use /healthz for the public liveness check.

Sign in using username demo and the configured password.

The hosted Arduino compiler is disabled.
Authenticated AI debugging remains available subject to
origin checks, request limits and provider availability.

The Dockerfile includes ngspice, but actual cloud operation
must be verified during staging.

## Security and Limitations

ElectroBridge is an educational platform, not a certified
electrical safety or engineering verification tool.

AI recommendations require independent review.
Simulation models have documented limitations.

The hosted demo uses a shared password, one worker and
in-memory sessions. Component Passport data is shared
between authenticated demo users and is not private
per-user storage. Free hosting storage may be ephemeral.

Never submit confidential data or expose API keys.
Do not enable arbitrary hosted compilation without
appropriate operating-system isolation.

## Repository

https://github.com/trphg989/ElectroBridge
