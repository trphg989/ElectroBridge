ElectroBridge V2 v0.11.1 patch for v0.11.0
Extract at project root; replaces frontend/src files and adds a test script. Backend unchanged.
In frontend PowerShell (TypeScript 6+):
npx tsc --ignoreConfig --strict --target ES2020 --module commonjs --rootDir src --outDir ".\node_modules\.electrobridge-tests" src/sequentialLogic.ts src/workspaceProject.ts
node tests/digitalLogic.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\DigitalLogic"
node tests/sequentialLogic.test.cjs "$PWD\node_modules\.electrobridge-tests" "..\TestCircuits\SequentialLogic"
Expected 49 old + 21 new tests. TypeScript 5.x: omit --ignoreConfig.
Verified locally with TS 5.8.3 and Node 22: strict logic compilation, 49 legacy and 21 sequential tests, TSX transpilation. Full React build/browser and backend regression not run here.
