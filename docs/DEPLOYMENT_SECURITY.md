# ElectroBridge — Deployment and security gates

Status: pending staging validation. Do not treat this document as production approval.

The earlier repository snapshot includes Dockerfile, render.yaml and a production gateway. Verify the actual RC4 files before using them. In that snapshot the gateway uses a shared demo password, one worker and in-memory sessions, and the Docker image did not install ngspice. Check actual SPICE availability in staging rather than assuming local tests transfer to cloud.

- Keep ELECTROBRIDGE_ARDUINO_COMPILE disabled on Internet-facing deployments. Loopback/origin/header checks are not a sandbox. Require OS isolation, resource limits and abuse controls before exposing arbitrary compilation.
- Store GEMINI_API_KEY and ELECTROBRIDGE_DEMO_PASSWORD as server-side secrets; use a dedicated quota-limited AI key. Never embed secrets in frontend bundles, logs or repository files. Scan tracked content and history; rotate exposed keys.
- Verify HTTPS, trusted proxy configuration, authenticated API access, cookie security, origin validation, rate limits, request size limits and logout. Test unauthenticated requests and authenticated denial of compilation on the actual staging server.
- Verify SPICE process constraints, timeouts, generated netlist validation and server availability. Disable or clearly label unavailable functions.
- Run dependency audits on the actual deployed versions, including OS image dependencies. Do not use forced dependency upgrades without regression testing.
- Shared demo storage is not per-user private storage. Use non-sensitive data and communicate retention limits. Do not distribute a shared password publicly.
- Run browser acceptance, check resource usage and server logs without collecting secrets, and verify rollback to the previous deployment.

## Release decision
Keep the current private branch separate from the public deployment repository. Create an official release tag only after staging and remaining acceptance gates pass. Do not expose the development server directly to the Internet.

## RC4 production readiness update

The Dockerfile now includes ngspice and disables the
hosted Arduino compiler by default.

The production gateway permits authenticated POST
requests to the exact AI debugger endpoint while
blocking hosted compilation.

All 42 gateway tests passed. The Python audit reported
no known vulnerabilities after upgrading pip to 26.3.1.

Docker build and hosted functionality remain unverified.
See RC4_FINAL_ACCEPTANCE.md for the acceptance status.
