$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.IO.Compression.FileSystem

$folder = Join-Path ([IO.Path]::GetTempPath()) ('JuDu-' + [Guid]::NewGuid().ToString('N'))
$result = 0
try {
    [IO.Directory]::CreateDirectory($folder) | Out-Null
    $script = [IO.File]::OpenText($env:JUDU_UPGRADE_SELF)
    try {
        do { $line = $script.ReadLine() } while ($null -ne $line -and $line -cne ':JUDU_UPGRADE_PAYLOAD')
        if ($null -eq $line) { throw '安装文件不完整，请重新下载。' }
        $archive = Join-Path $folder 'update.zip'
        [IO.File]::WriteAllBytes($archive, [Convert]::FromBase64String($script.ReadToEnd()))
    } finally {
        $script.Dispose()
    }
    [IO.Compression.ZipFile]::ExtractToDirectory($archive, $folder)
    & (Join-Path $folder 'Upgrade-JuDu.ps1')
    $result = $LASTEXITCODE
} catch {
    [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, '句读安装或升级未完成') | Out-Null
    $result = 1
} finally {
    if ([IO.Directory]::Exists($folder)) { Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue }
}
exit $result
