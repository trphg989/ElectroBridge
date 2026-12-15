ElectroBridge-V2 V0.13.1 – Engineering Studio Polish
PATCH ONLY. Apply to the exact V0.13.0 source provided on 2026-12-15.
Back up the project before extracting. Extract into ElectroBridge-V2 (not V1 or cloud deployment), replacing matching files. Existing .env, database, node_modules, schematic fixtures and simulation engines are not included or changed.
No new dependencies. Markdown uses existing ReactMarkdown/remark-math/rehype-katex. Standard Markdown headings, lists, emphasis and code are supported; GFM tables are not enabled. Gemini is asked to emit dollar-delimited math; the inspector additionally normalizes backslash-delimited math outside common code spans/fences. Untrusted HTML, images and links remain disabled by the existing renderer.
The existing local inspector findings are displayed below the schematic regardless of Results visibility. Critical (red) is a presentation priority for existing errors and direct LED-source topology warnings, not a new verified hardware damage assessment. Other warnings are amber. Component-specific findings mark the symbol; select component opens the existing Inspector. Reports and marks update from current design/evidence, not AI. Stale AI explanations are hidden and marked outdated when the report changes. UTF-8 mojibake in VirtualLab.tsx repaired. Existing Windows-safe EngineeringInspectorPanel.tsx and engineeringInspector.ts names preserved; new filenames distinct.

Install (PowerShell, from ElectroBridge-V2):
  Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\ElectroBridge_V0.13.1_Patch.zip" -DestinationPath "$PWD" -Force
  cd frontend
  npm run build
  npm run dev
Restart existing backend Uvicorn process, retaining current virtual environment, port 8001 and configuration.

Targeted frontend tests (from frontend, TypeScript 6 as in project):
  npx tsc --ignoreConfig --strict --target ES2022 --module commonjs --rootDir src --outDir ".\node_modules\.electrobridge-v0131-tests" src/engineeringPresentation.ts src/engineeringInspector.ts
  node tests/engineeringPresentation.test.cjs "$PWD\node_modules\.electrobridge-v0131-tests" "..\TestCircuits\EngineeringInspector"
Backend (existing activated venv, backend directory):
  python -m unittest test_engineering_inspector_api -v

UI acceptance checks (not yet run):
1. Import TestCircuits/EngineeringInspector/05_LED_No_Resistor.json. Verify red warning immediately under schematic, without clicking Inspect or running Gemini.
2. Verify LED highlight red, click Select component and check selection.
3. Hide Results: live warnings remain visible.
4. Click Explain with Gemini in expanded Inspector. Verify headings, bold, lists and equations render, including Omega and fraction. Numerical assumptions are labeled; actual LED ratings are unverified.
5. Change a component value or topology; verify old AI response is hidden and outdated status appears. Check no obsolete pending reply is displayed.
6. Import 01_Healthy_LED.json or insert a suitable series resistor in the faulty circuit. Check direct LED warning and its mark disappear; other legitimate findings may remain.
7. Check ordinary unwired terminal is amber and shorted source red; empty workspace has no warnings panel.
8. Check the workspace toolbar, zoom, punctuation and engineering symbols render correctly; verify Windows build succeeds.

Verified in build environment: 10 new frontend helper tests PASS; strict TS helper compilation using available TS 5.8.3; syntax transpilation of 4 changed/new TS/TSX files; 7 existing targeted backend API tests PASS (mocked Gemini); Python syntax compile. Full npm build could not run because required npm packages are not cached in this environment. Browser visual acceptance, live Gemini and Windows compilation not verified. Existing V0.13.0 acceptance is not rerun in full. No certification of electrical safety.
