param([string]$EntryPath, [switch]$Fetch, [switch]$SkipCheck)

$ErrorActionPreference = 'Stop'
$repo = 'lilinmadoka/judu-reader'
$assetName = 'judu-windows-program.zip'
$signingModulus = 'yvG1leRrfu9DSrqTZmYJ1aXWqwpLtP1yzdLE23fcMpLCDoyGyHMG6WlEfDl2lfv8E/wcllVU0KAip8YDDiqlhOKhbTiqA37ieq8cFBvYOSE1a1TsvYms+myD/TCph1aW2668z4vVIydBZHulyRxpf0uQBTlL9ebHqPLeD2c3rR9+ib4Bu4LJ6Oz7NA7B8hfi5QSfffgRl7Hm8Ibvfwxp1xuC+YpUf+NlNFdG7E6eWWWhxKV5icMeBQb1O8087V0W6nPIsGlnX71rIMEDt7+9PtrC1TQOdMSAm/VrQLryJ+nuggwusD8xr/D8s4yeNjAOgk3zXUyoDvUZXVSNBZCd+8kD6LVhtpWfJTDWYBYnX/JywgnU5sLDTp3LrWSw6vlrELiuOijeYfZmZ39A2t0eWTbuj8w7H0+tSfotqummbxxuwUwN9Gxf7Wz24kVy9nzFBwVkOdfuLvqARc9yJ5wBb2uEhMFSCT/Y9P5iVkbYkgrenbs+YyfC629SQpPPruL/'
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$localSlots = @('material', 'dictionary-data', 'library', 'dictionary', 'exam-vocabulary', 'word-family', 'storage')
$versionPattern = '<!--judu:windows-program:([0-9]+\.[0-9]+\.[0-9]+)-->'
$sizeLimit = 12MB

function Set-JuDuUpdateStatus([string]$Entry, [string]$Phase, [string]$Current, [string]$Next, $Percent = $null) {
    $path = Join-Path (Split-Path -Parent $Entry) 'judu-update-status.js'
    $stage = $path + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    $status = @{ phase = $Phase; current = $Current; next = $Next; percent = $Percent
        at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } | ConvertTo-Json -Compress
    try {
        [IO.File]::WriteAllText($stage, 'window.renderJuDuDesktopUpdate(' + $status + ');', $utf8)
        if ([IO.File]::Exists($path)) {
            $backup = $stage + '.old'
            [IO.File]::Replace($stage, $path, $backup)
            [IO.File]::Delete($backup)
        } else { [IO.File]::Move($stage, $path) }
    } catch { Write-Verbose $_.Exception.Message } finally { [IO.File]::Delete($stage) }
}

function Get-JuDuProgramVersion([string]$Page) {
    $markers = [regex]::Matches($Page, $versionPattern)
    if ($markers.Count -ne 1) { throw 'Missing or ambiguous program version.' }
    return [version]$markers[0].Groups[1].Value
}

function Read-JuDuUpdateEntry($Archive, [string]$Name, [long]$Limit) {
    $entry = $Archive.GetEntry($Name)
    if (-not $entry -or $entry.Length -lt 1 -or $entry.Length -gt $Limit) { throw 'Invalid update entry.' }
    $source = $entry.Open()
    $reader = [IO.BinaryReader]::new($source)
    try {
        $bytes = $reader.ReadBytes([int]$entry.Length)
        if ($bytes.Length -ne $entry.Length -or $source.ReadByte() -ne -1) { throw 'Invalid update entry length.' }
        return ,$bytes
    } finally {
        $reader.Dispose()
    }
}

function Read-JuDuProgramPackage([string]$Path) {
    if ((Get-Item -LiteralPath $Path).Length -gt $sizeLimit) { throw 'Update file exceeds the size limit.' }
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($Path)
    try {
        if ($archive.Entries.Count -ne 3) { throw 'Invalid update archive.' }
        $manifestBytes = Read-JuDuUpdateEntry $archive 'manifest.json' 4096
        $signature = Read-JuDuUpdateEntry $archive 'manifest.sig' 512
        $rsa = [Security.Cryptography.RSA]::Create()
        try {
            $publicKey = [Security.Cryptography.RSAParameters]::new()
            $publicKey.Modulus = [Convert]::FromBase64String($signingModulus)
            $publicKey.Exponent = [Convert]::FromBase64String('AQAB')
            $rsa.ImportParameters($publicKey)
            if (-not $rsa.VerifyData($manifestBytes, $signature, [Security.Cryptography.HashAlgorithmName]::SHA256,
                [Security.Cryptography.RSASignaturePadding]::Pkcs1)) {
                throw 'Invalid update signature.'
            }
        } finally {
            $rsa.Dispose()
        }
        $manifest = $utf8.GetString($manifestBytes) | ConvertFrom-Json
        if ($manifest.format -cne 'judu-windows-program-v1' -or $manifest.version -cnotmatch '^[0-9]+\.[0-9]+\.[0-9]+$' -or
            $manifest.sha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid update manifest.' }
        $templateBytes = Read-JuDuUpdateEntry $archive 'program.html' $sizeLimit
        $sha256 = [Security.Cryptography.SHA256]::Create()
        try {
            $digest = [BitConverter]::ToString($sha256.ComputeHash($templateBytes)).Replace('-', '').ToLowerInvariant()
        } finally {
            $sha256.Dispose()
        }
        if ($digest -cne $manifest.sha256) { throw 'Invalid program digest.' }
        $template = $utf8.GetString($templateBytes)
        $version = [version]$manifest.version
        if ((Get-JuDuProgramVersion $template) -ne $version) { throw 'Program version does not match the manifest.' }
        return @{ Version = $version; Template = $template }
    } finally {
        $archive.Dispose()
    }
}

function Merge-JuDuProgram([string]$LocalPage, [string]$Template) {
    foreach ($name in $localSlots) {
        $begin = "<!--judu:local:${name}:start-->"
        $end = "<!--judu:local:${name}:end-->"
        $start = $LocalPage.IndexOf($begin, [StringComparison]::Ordinal)
        $stop = $LocalPage.IndexOf($end, [StringComparison]::Ordinal)
        if ($start -lt 0 -or $stop -le ($start + $begin.Length) -or
            $LocalPage.LastIndexOf($begin, [StringComparison]::Ordinal) -ne $start -or
            $LocalPage.LastIndexOf($end, [StringComparison]::Ordinal) -ne $stop) {
            throw 'Missing or ambiguous installed data block.'
        }
        $slot = $begin + $end
        $location = $Template.IndexOf($slot, [StringComparison]::Ordinal)
        if ($location -lt 0 -or $Template.LastIndexOf($slot, [StringComparison]::Ordinal) -ne $location) {
            throw 'Missing or ambiguous update data slot.'
        }
        $preserved = $LocalPage.Substring($start, $stop + $end.Length - $start)
        $Template = $Template.Remove($location, $slot.Length).Insert($location, $preserved)
    }
    return $Template
}

function Install-JuDuProgram([string]$Entry, [string]$Package) {
    if (-not [IO.File]::Exists($Package)) { return $false }
    $lock = [IO.File]::Open($Entry + '.judu-apply.lock', 'OpenOrCreate', 'Write', 'None')
    $stage = $Entry + '.judu-program.tmp'
    try {
        if (-not [IO.File]::Exists($Package)) { return $false }
        try {
            $update = Read-JuDuProgramPackage $Package
            $localPage = [IO.File]::ReadAllText($Entry, $utf8)
            if ($update.Version -le (Get-JuDuProgramVersion $localPage)) {
                [IO.File]::Delete($Package)
                return $false
            }
            Set-JuDuUpdateStatus $Entry 'applying' (Get-JuDuProgramVersion $localPage) $update.Version
            $merged = Merge-JuDuProgram $localPage $update.Template
        } catch {
            [IO.File]::Delete($Package)
            throw
        }
        [IO.File]::WriteAllText($stage, $merged, $utf8)
        $backup = $Entry + '.judu-previous.bak'
        [IO.File]::Replace($stage, $Entry, $backup)
        [IO.File]::Delete($Package)
        Set-JuDuUpdateStatus $Entry 'installed' $update.Version
        return $true
    } finally {
        try { [IO.File]::Delete($stage) } finally { $lock.Dispose() }
    }
}

function Receive-JuDuUpdate([string]$Uri, [string]$Download, [string]$Entry, [string]$Current) {
    Add-Type -AssemblyName System.Net.Http
    $client = [Net.Http.HttpClient]::new()
    $deadline = [Threading.CancellationTokenSource]::new(45000)
    try {
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('JuDu-Windows-Updater')
        $response = $client.GetAsync($Uri, [Net.Http.HttpCompletionOption]::ResponseHeadersRead, $deadline.Token).GetAwaiter().GetResult()
        try {
            $response.EnsureSuccessStatusCode() | Out-Null
            $total = $response.Content.Headers.ContentLength
            if ($total -gt $sizeLimit) { throw 'Update file exceeds the size limit.' }
            Set-JuDuUpdateStatus $Entry 'downloading' $Current
            $stream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
            $output = [IO.File]::Create($Download)
            try {
                $buffer = [byte[]]::new(32768)
                $read = 0
                $reported = -10
                while ($count = $stream.ReadAsync($buffer, 0, $buffer.Length, $deadline.Token).GetAwaiter().GetResult()) {
                    $read += $count
                    if ($read -gt $sizeLimit) { throw 'Update file exceeds the size limit.' }
                    $output.Write($buffer, 0, $count)
                    if ($total -gt 0) {
                        $percent = [math]::Min(100,[math]::Floor(100 * $read / $total))
                        if (($percent - $reported) -ge 5) {
                            Set-JuDuUpdateStatus $Entry 'downloading' $Current '' $percent
                            $reported = $percent
                        }
                    }
                }
            } finally { $output.Dispose(); $stream.Dispose() }
        } finally { $response.Dispose() }
    } finally { $deadline.Dispose(); $client.Dispose() }
}

function Save-JuDuProgramUpdate([string]$Entry, [string]$Package) {
    $lock = [IO.File]::Open($Entry + '.judu-download.lock', 'OpenOrCreate', 'Write', 'None')
    $download = $Package + '.download'
    try {
        if ([IO.File]::Exists($Package)) { return }
        $stamp = $Entry + '.judu-check'
        if ([IO.File]::Exists($stamp) -and ([DateTime]::UtcNow - [IO.File]::GetLastWriteTimeUtc($stamp)).TotalMinutes -lt 15) {
            return
        }
        $localVersion = Get-JuDuProgramVersion ([IO.File]::ReadAllText($Entry, $utf8))
        Set-JuDuUpdateStatus $Entry 'checking' $localVersion
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $latestUri = "https://github.com/$repo/releases/latest/download/$assetName"
        Receive-JuDuUpdate $latestUri $download $Entry $localVersion
        $update = Read-JuDuProgramPackage $download
        [IO.File]::WriteAllText($stamp, '')
        if ($update.Version -gt $localVersion) {
            [IO.File]::Move($download, $Package)
            Set-JuDuUpdateStatus $Entry 'ready' $localVersion $update.Version
        } else { Set-JuDuUpdateStatus $Entry 'current' $localVersion }
    } catch {
        [IO.File]::Delete($Entry + '.judu-check')
        Set-JuDuUpdateStatus $Entry 'error' $localVersion
        throw
    } finally {
        try { [IO.File]::Delete($download) } finally { $lock.Dispose() }
    }
}

if ($MyInvocation.InvocationName -eq '.') { return }

$entry = [IO.Path]::GetFullPath($EntryPath)
$package = $entry + '.judu-program.zip'
if ($Fetch) {
    try { Save-JuDuProgramUpdate $entry $package } catch { Write-Verbose $_.Exception.Message }
    return
}

$applied = $false
try { $applied = Install-JuDuProgram $entry $package } catch {
    Set-JuDuUpdateStatus $entry 'error' (Get-JuDuProgramVersion ([IO.File]::ReadAllText($entry, $utf8)))
}
Start-Process -FilePath $entry
if ($applied -or $SkipCheck) { return }
try {
    $arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -EntryPath "{1}" -Fetch' -f $PSCommandPath, $entry
    Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $arguments -WindowStyle Hidden
} catch { Write-Verbose $_.Exception.Message }
