$password = Read-Host 'MySQL password' -AsSecureString
try {
    $env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $password).Password
    node (Join-Path $PSScriptRoot 'server.js')
} finally {
    Remove-Item Env:DB_PASSWORD -ErrorAction SilentlyContinue
    $password.Dispose()
}
