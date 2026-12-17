$ErrorActionPreference = 'Stop'
$oldNodePath = $env:NODE_PATH
try {
    $paths = @(
        (Join-Path $env:TEMP 'tamkeen-policy-check/node_modules')
        (Join-Path $HOME '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules')
        $oldNodePath
    )
    $env:NODE_PATH = ($paths | Where-Object { $_ }) -join [IO.Path]::PathSeparator
    foreach ($test in @('test.cjs','browser.cjs')) {
        node (Join-Path $PSScriptRoot $test)
        if ($LASTEXITCODE -ne 0) { throw "Failed: $test" }
    }
} finally { $env:NODE_PATH = $oldNodePath }
