# Asks for the details from your Apple account and saves them, encrypted, in GitHub, so it can upload Snapdeft to TestFlight.
# Nothing is shown to anyone or kept on this computer. "-Check" only tests that this computer is ready.
param([switch]$Check)
$ErrorActionPreference = 'Stop'
$repo = 'mohdmubaris/deftly'

function Read-Value($label, $where, $pattern) {
  while ($true) {
    $v = (Read-Host "$label ($where)").Trim()
    if ($v -match $pattern) { return $v }
    Write-Host "  That doesn't look like the $label. Copy it again." -ForegroundColor Yellow
  }
}
function Save-Secret($name, $value) {
  $value | gh secret set $name --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "GitHub didn't accept $name." }
}

$old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
gh repo view $repo --json name 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host 'Sign in to GitHub first: gh auth login'; exit 1 }
$google = (firebase apps:sdkconfig IOS 1:496719193576:ios:45c20e6c6a825f14cf705d --project snapdeft-app 2>$null) -join "`n"
$ErrorActionPreference = $old
if ($google -notmatch 'REVERSED_CLIENT_ID') { Write-Host 'Sign in to Firebase first: firebase login'; exit 1 }
$google = $google.Substring($google.IndexOf('<?xml'))
if ($Check) { [xml]$google | Out-Null; Write-Host 'This computer is ready.'; exit 0 }

$keyId = Read-Value 'Key ID' '10 letters and numbers, beside the key' '^[A-Z0-9]{10}$'
$issuer = Read-Value 'Issuer ID' 'the long code above the list of keys' '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
$team = Read-Value 'Team ID' '10 letters and numbers, on the Membership page' '^[A-Z0-9]{10}$'
$file = "$HOME\Downloads\AuthKey_$keyId.p8"
while (-not (Test-Path -LiteralPath $file)) {
  $file = (Read-Host "I can't find AuthKey_$keyId.p8 in Downloads. Drag the file here and press Enter").Trim('"', ' ')
}
$key = Get-Content -Raw -LiteralPath $file
if ($key -notmatch 'BEGIN PRIVATE KEY') { Write-Host "That isn't an Apple key file."; exit 1 }

Save-Secret 'ASC_KEY_ID' $keyId
Save-Secret 'ASC_ISSUER_ID' $issuer
Save-Secret 'APPLE_TEAM_ID' $team
Save-Secret 'ASC_KEY_P8' $key.Trim()
Save-Secret 'GOOGLE_SERVICE_INFO_PLIST' ([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($google)))
Write-Host 'All five are saved. Tell Claude "done" to start the upload.' -ForegroundColor Green
