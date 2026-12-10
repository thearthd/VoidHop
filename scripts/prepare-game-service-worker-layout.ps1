$ErrorActionPreference = 'Stop'

$path = Join-Path (Get-Location).Path 'Code\sw.js'
if (-not (Test-Path -LiteralPath $path)) {
    throw "Could not find Code\sw.js. Run this script from the root of VoidHop-Git."
}

$content = [System.IO.File]::ReadAllText($path)
$old = "const CACHE_VERSION = 'voidhop-offline-v50-github-pages-local-assets';"
$new = "const CACHE_VERSION = 'voidhop-offline-v51-github-pages-play-subpath';"

if ($content.Contains($new)) {
    Write-Host 'Code/sw.js already uses the v51 /play/ cache namespace.' -ForegroundColor Green
}
elseif ($content.Contains($old)) {
    $content = $content.Replace($old, $new)
    [System.IO.File]::WriteAllText($path, $content, [System.Text.UTF8Encoding]::new($false))
    Write-Host 'Updated Code/sw.js cache version to v51.' -ForegroundColor Green
}
else {
    throw 'Code/sw.js did not contain the expected v50 cache version. No changes were made.'
}
