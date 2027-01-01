param([Parameter(Mandatory)][ValidatePattern('^[a-z0-9-]+$')][string]$Project)
$ErrorActionPreference = 'Stop'
$ts = "$env:ProgramFiles\Tailscale\tailscale.exe"
$w = "$env:LOCALAPPDATA\FinanceDeploy\node_modules\.bin\wrangler.cmd"
$state = & $ts status --json | ConvertFrom-Json
if ($state.BackendState -ne 'Running') { throw 'Entre no Tailscale.' }
$dns = $state.Self.DNSName.TrimEnd('.')
if ($dns -notmatch '^[a-z0-9.-]+\.ts\.net$') { throw 'MagicDNS indisponivel.' }
$origin = "https://$Project.pages.dev"
$api = "https://${dns}:8443/api/v1"
$health = Invoke-WebRequest "$api/Health" -Headers @{ Origin = $origin } -TimeoutSec 20
if ($health.StatusCode -ne 200 -or $health.Headers['Access-Control-Allow-Origin'] -notcontains $origin) {
    throw 'Verifique a API privada e a origem CORS antes de publicar.'
}
$previousNodeCa = $env:NODE_EXTRA_CA_CERTS
$generatedNodeCa = $null
if (!$previousNodeCa) {
    $rootCert = Get-ChildItem Cert:\LocalMachine\Root,Cert:\CurrentUser\Root |
        Where-Object { $_.Subject -like 'CN=AVG Web/Mail Shield Root*' } |
        Select-Object -First 1
    if ($rootCert) {
        $generatedNodeCa = Join-Path ([IO.Path]::GetTempPath()) ("finance-node-ca-" + [guid]::NewGuid() + '.pem')
        $publicBytes = $rootCert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Cert)
        $pem = '-----BEGIN CERTIFICATE-----' + [Environment]::NewLine +
            [Convert]::ToBase64String($publicBytes, [Base64FormattingOptions]::InsertLineBreaks) +
            [Environment]::NewLine + '-----END CERTIFICATE-----' + [Environment]::NewLine
        [IO.File]::WriteAllText($generatedNodeCa, $pem)
        $env:NODE_EXTRA_CA_CERTS = $generatedNodeCa
    }
}
Push-Location $PSScriptRoot
$previous = $env:VITE_API_URL
try {
    $env:VITE_API_URL = $api
    $out = Join-Path ([IO.Path]::GetTempPath()) ("finance-pages-" + [guid]::NewGuid())
    & node node_modules/typescript/bin/tsc
    if ($LASTEXITCODE) { throw 'Falha ao validar o TypeScript.' }
    & node node_modules/vite/bin/vite.js build --outDir $out
    if ($LASTEXITCODE) { throw 'Falha ao compilar o front.' }
    & node build-worker.mjs $out
    if ($LASTEXITCODE) { throw 'Falha ao preparar o PWA.' }
    $headers = Join-Path $out '_headers'
    (Get-Content $headers -Raw).Replace('https://*.ts.net:8443', "https://${dns}:8443") | Set-Content $headers -Encoding ascii
    foreach ($f in (Get-ChildItem $out -Recurse -File -Force)) {
        $relative = [IO.Path]::GetRelativePath($out, $f.FullName).Replace('\', '/')
        if ($relative -notmatch '^(index\.html|icon-\d+\.png|_headers|vite\.svg|sw\.js|manifest\.webmanifest|assets/[\w-]+\.(css|js|traineddata\.gz))$') {
            throw "Arquivo inesperado: $relative"
        }
    }
    & $w pages deploy $out --project-name $Project --branch main --commit-dirty=true
    if ($LASTEXITCODE) { throw 'Falha ao publicar no Cloudflare Pages.' }
} finally {
    $env:VITE_API_URL = $previous
    $env:NODE_EXTRA_CA_CERTS = $previousNodeCa
    if ($generatedNodeCa -and [IO.File]::Exists($generatedNodeCa)) { [IO.File]::Delete($generatedNodeCa) }
    Pop-Location
}
