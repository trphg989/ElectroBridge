# C2 — local sandbox acceptance only

Build from the dedicated sandbox directory, not the repository root:

    docker build --platform linux/amd64 -t electrobridge-arduino-c2:local compiler_service/sandbox
    python -m unittest compiler_service.test_protocol compiler_service.test_sandbox_runner -v
    python -m compiler_service.sandbox_runner

The build uses network access to install a version-pinned Arduino CLI (release checksum checked) and AVR core. The runtime receives only a JSON sketch on stdin, does not listen on a port, and uses no host mounts or application secrets. The runner creates and removes a fresh container per job. A fixed probe checks Linux cgroup v2 limits, capabilities, no-new-privileges, network interfaces, read-only root, and temporary workspace. Smoke tests compile fixed trusted examples and check HEX record lengths/checksums/EOF. These are not exhaustive security tests.

This is not a public compiler service. Keep the existing Render compiler disabled. Docker access is highly privileged; do not expose the host runner or mount its socket in a web application. The current output-size check is after capture; production needs bounded streaming, stronger cleanup/timeout guarantees, abuse controls, a reviewed isolation boundary and an authenticated broker. Docker Desktop is for local development only; production isolation and hosting remain undecided. Toolchain build and runtime probes need to be run on the developer machine. Base image tag is not digest-pinned yet.
