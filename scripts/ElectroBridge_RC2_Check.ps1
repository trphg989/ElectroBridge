param([string]$Repo = (Join-Path $env:USERPROFILE 'ElectroBridge-V2'))
$ErrorActionPreference = 'Stop'
Set-Location $Repo
if ((git branch --show-current) -ne 'develop-v2') { throw 'Expected develop-v2' }
$root = (Get-Location).Path
$python = Join-Path $root '.venv\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Missing virtual environment' }
$results = [ordered]@{}
$env:GIT_PAGER = 'cat'
$ErrorActionPreference = 'Continue'
Set-Location (Join-Path $root 'backend')
& $python -m unittest discover -p 'test_*.py' -v
$results['Backend'] = $LASTEXITCODE
Set-Location (Join-Path $root 'frontend')
$groups = [ordered]@{ digitalLogic='DigitalLogic'; engineeringInspector='EngineeringInspector'; engineeringPresentation='EngineeringInspector'; instrumentMeasurements='VirtualInstruments'; sequentialLogic='SequentialLogic' }
$modern = @(Get-ChildItem tests -Filter '*.test.cjs' -Recurse | Where-Object { $_.BaseName -replace '\.test$','' -notin $groups.Keys } | Select-Object -ExpandProperty FullName)
if (!$modern.Count) { throw 'No modern tests found' }
node --test @modern
$results['Frontend modern'] = $LASTEXITCODE
$out = Join-Path $env:TEMP ('ElectroBridge_RC2_' + [guid]::NewGuid().ToString('N'))
$env:EB_TEST_OUT = $out
$oldNodePath = $env:NODE_PATH
try {
@'
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const out=process.env.EB_TEST_OUT;
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'package.json'),JSON.stringify({type:'commonjs'}));
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(f.endsWith('.ts')&&!f.endsWith('.d.ts')){const dest=path.join(out,path.relative('src',f).replace(/\.ts$/,'.js'));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText);}}}
walk('src');
'@ | node
if ($LASTEXITCODE -ne 0) { throw 'Test transpile failed' }
$env:NODE_PATH = Join-Path (Get-Location).Path 'node_modules'
foreach ($group in $groups.GetEnumerator()) {
    $dir = Join-Path (Join-Path $root 'TestCircuits') $group.Value
    if (!(Test-Path $dir)) { $results[$group.Key] = 1; Write-Warning "Missing fixtures: $($group.Value)"; continue }
    node "tests\$($group.Key).test.cjs" $out $dir
    $results[$group.Key] = $LASTEXITCODE
}
} finally {
    $env:NODE_PATH = $oldNodePath
    Remove-Item Env:EB_TEST_OUT -ErrorAction SilentlyContinue
    if (Test-Path $out) { Remove-Item -LiteralPath $out -Recurse -Force }
}
npx.cmd --no-install tsc --noEmit
$results['TypeScript'] = $LASTEXITCODE
npm.cmd run build
$results['Production build'] = $LASTEXITCODE
Set-Location $root
$tracked = @(git ls-files | Where-Object { $_ -match '(^|/)\.env($|\.)' -and $_ -notmatch '\.(example|sample|template)$' })
$results['No tracked env files'] = [int]($tracked.Count -gt 0)
git check-ignore backend/.env | Out-Null
$results['Backend env ignored'] = $LASTEXITCODE
Write-Host '=== RC2 SUMMARY (0 = PASS) ===' -ForegroundColor Cyan
$results.GetEnumerator() | Format-Table -AutoSize
if (@($results.Values | Where-Object { $_ -ne 0 }).Count) { throw 'RC2 checks require review' }
Write-Host 'ALL RC2 AUTOMATED CHECKS PASSED' -ForegroundColor Green
