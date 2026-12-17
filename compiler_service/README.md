# ElectroBridge C1 — compiler protocol prototype

C1 is a local-only protocol test, not a deployable sandbox. It uses the existing trusted local compiler adapter only in an explicit smoke test. The default factory has no execution runner. No changes to the production gateway or frontend are made. Do not expose this app or the adapter to a network. The existing local compiler does not isolate untrusted source. Authentication is not a sandbox; request body limits, network isolation, process-tree limits, filesystem restrictions and resource enforcement are required before cloud use.

From the repository root with the existing virtual environment:

    python -m unittest compiler_service.test_protocol -v
    python -m compiler_service.local_dev

The second command compiles two fixed, trusted sketches via an in-process HTTP test client; no listening port is opened. It requires Arduino CLI and the installed Uno core. The first command uses mock results, not real compilation. Existing dependencies are reused. No API keys are needed. Do not use the adapter for untrusted source. The next stage replaces the adapter with an isolated executor and adds ingress size and timeout limits before connecting the hosted gateway.
