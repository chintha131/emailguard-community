$ErrorActionPreference = 'Stop'
$envPath = Join-Path $PSScriptRoot '.env'
if (Test-Path -LiteralPath $envPath) { throw "Existing .env found. Edit it directly to preserve settings." }
$email = (Read-Host 'Administrator email (the only password-based admin account)').Trim().ToLowerInvariant()
if ($email -notmatch '^\S+@\S+\.\S+$') { throw 'Enter a valid administrator email.' }
$securePassword = Read-Host 'Unique admin password (16+ characters)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try { $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
if ($password.Length -lt 16) { $password = $null; throw 'Use an administrator password with at least 16 characters.' }
$base = Get-Content -LiteralPath (Join-Path $PSScriptRoot '.env.example')
$lines = @("EMAILGUARD_ADMIN_EMAIL=$email", "EMAILGUARD_ADMIN_PASSWORD=$password") + @($base | Where-Object { $_ -notmatch '^EMAILGUARD_ADMIN_(EMAIL|PASSWORD)=' })
[IO.File]::WriteAllLines($envPath, $lines, [Text.UTF8Encoding]::new($false))
$password = $null
$securePassword.Dispose()
Write-Host 'Saved local admin configuration to .env. It is excluded from Git.'

