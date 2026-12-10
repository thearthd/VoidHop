$ErrorActionPreference = 'Stop'

$path = Join-Path (Get-Location).Path 'Code\js\infoPanel.js'
if (-not (Test-Path -LiteralPath $path)) {
    throw "Could not find Code\js\infoPanel.js. Run this script from the root of VoidHop-Git."
}

$content = [System.IO.File]::ReadAllText($path)
$termsOld = '<h3>Contact</h3><p>Support, privacy requests, and leaderboard appeals: <strong>[YOUR SUPPORT EMAIL]</strong></p>'
$termsNew = '<h3>Contact</h3><p>General bug reports and feature suggestions: <a href="https://github.com/thearthd/VoidHop/issues" target="_blank" rel="noopener">public GitHub Issues page</a>. Do not post passwords, session tokens, private account details, or other sensitive information in public issues. A dedicated private support email or privacy-request form is not currently published. Do not submit private account or privacy information through a public issue. The <a href="https://github.com/thearthd" target="_blank" rel="noopener">project maintainer GitHub profile</a> is the public maintainer page.</p>'
$privacyOld = '<h3>Your choices and contact</h3><p>You may play offline where files are cached, but cloud features will be unavailable. You may decline optional leaderboard evidence submission; doing so means that run will not enter the leaderboard review process. To ask about your data, request account/data deletion, or appeal a score decision, contact <strong>[YOUR SUPPORT EMAIL]</strong>.</p>'
$privacyNew = '<h3>Your choices and contact</h3><p>You may play offline where files are cached, but cloud features will be unavailable. You may decline optional leaderboard evidence submission; doing so means that run will not enter the leaderboard review process.</p><p>For general bug reports and feature suggestions, use the <a href="https://github.com/thearthd/VoidHop/issues" target="_blank" rel="noopener">public GitHub Issues page</a>. Do not post passwords, session tokens, private account details, or other sensitive information there. A dedicated private support email or privacy-request form is not currently published; do not submit private account or privacy information through a public issue. The <a href="https://github.com/thearthd" target="_blank" rel="noopener">project maintainer GitHub profile</a> is the public maintainer page.</p>'

if ($content.Contains($termsNew) -and $content.Contains($privacyNew)) {
    Write-Host 'In-game legal contact text is already updated.' -ForegroundColor Green
    return
}

if (-not $content.Contains($termsOld) -or -not $content.Contains($privacyOld)) {
    throw 'The expected in-game legal contact placeholders were not both found. No changes were made.'
}

$content = $content.Replace($termsOld, $termsNew).Replace($privacyOld, $privacyNew)
$content = $content.Replace('Last updated: November 24, 2026', 'Last updated: December 10, 2026')
[System.IO.File]::WriteAllText($path, $content, [System.Text.UTF8Encoding]::new($false))
Write-Host 'Updated the in-game legal contact text and policy date.' -ForegroundColor Green
