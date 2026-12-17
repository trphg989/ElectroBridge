# ElectroBridge — Changelog

## 1.0.0-rc.4 — Release candidate
- Standardized product name to ElectroBridge, frontend package to electrobridge, and release labels to RC4.
- Integrated Arduino Uno AVR simulation with GPIO, ADC, PWM, serial monitoring, sampled circuit coupling, electrical protection and RC/PWM-RC behavior.
- Added shared sketch and session firmware, project export/import with source, AI debugging, proposed code fixes and engineering reports.
- Retained analog and digital simulation, virtual instruments, component research and guided learning tools.
- Added a unified Windows regression runner and release documentation.

### Recorded validation
RC4 regression: 433 backend and 243 frontend checks passed (676 total), TypeScript and build passed. Subsequent branding build: 333 modules, 211 ms, npm audit reported zero known vulnerabilities. Private commit 8becc4e was synchronized. Full regression was run before the final branding edits. Final Python audit output, browser acceptance and staging security still require explicit verification. No official release tag or production approval is claimed.

## RC4 production readiness

- Added ngspice to the Docker runtime.
- Preserved hosted Arduino compiler restrictions.
- Enabled protected AI debugger access.
- Added five production gateway security tests.
- Backend regression increased to 438 checks.
- All automated validation groups passed.
- Updated repository name to ElectroBridge.
- Completed Python dependency vulnerability remediation.

See RC4_FINAL_ACCEPTANCE.md for final automated results.
