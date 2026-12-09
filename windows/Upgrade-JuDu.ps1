param([string]$TargetPath)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$entryName = '打开句读.html'

function Show-JuDuOptions([string]$ExistingEntry) {
    $window = New-Object System.Windows.Forms.Form
    $window.Text = '句读'
    $window.StartPosition = 'CenterScreen'
    $window.AutoScaleMode = 'Dpi'
    $window.FormBorderStyle = 'FixedDialog'
    $window.MaximizeBox = $false
    $window.MinimizeBox = $false
    $window.ClientSize = [System.Drawing.Size]::new(436, 156)
    try {
        $tip = New-Object System.Windows.Forms.Label
        $tip.Location = [System.Drawing.Point]::new(18, 19)
        $tip.Size = [System.Drawing.Size]::new(400, 70)
        $lines = if ($ExistingEntry) {
            '已找到旧版。升级会沿用这个入口和本机资料。', $ExistingEntry
        } else {
            '第一次使用可以直接安装。', '用过网页版或便携版时，请先找回原来的阅读入口。'
        }
        $tip.Text = $lines -join [Environment]::NewLine
        $window.Controls.Add($tip)

        $primary = New-Object System.Windows.Forms.Button
        $primary.Text = if ($ExistingEntry) { '升级原来的句读' } else { '第一次使用' }
        $primary.Location = [System.Drawing.Point]::new(18, 98)
        $primary.Size = [System.Drawing.Size]::new(123, 34)
        $primary.DialogResult = 'Yes'
        $window.Controls.Add($primary)

        $existing = New-Object System.Windows.Forms.Button
        $existing.Text = if ($ExistingEntry) { '选择其他旧版' } else { '选择原来的 HTML' }
        $existing.Location = [System.Drawing.Point]::new(151, 98)
        $existing.Size = [System.Drawing.Size]::new(169, 34)
        $existing.DialogResult = 'No'
        $window.Controls.Add($existing)

        $cancel = New-Object System.Windows.Forms.Button
        $cancel.Text = '取消'
        $cancel.Location = [System.Drawing.Point]::new(330, 98)
        $cancel.Size = [System.Drawing.Size]::new(88, 34)
        $cancel.DialogResult = 'Cancel'
        $window.Controls.Add($cancel)
        $window.CancelButton = $cancel
        $window.ActiveControl = $cancel
        return $window.ShowDialog()
    } finally {
        $window.Dispose()
    }
}

function Select-JuDuEntry {
    $picker = New-Object System.Windows.Forms.OpenFileDialog
    $picker.Title = '选择原来用于学习的句读 HTML'
    $picker.Filter = '句读 HTML|*.html'
    $picker.CheckFileExists = $true
    $picker.InitialDirectory = [Environment]::GetFolderPath('DesktopDirectory')
    try {
        if ($picker.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { return $picker.FileName }
    } finally {
        $picker.Dispose()
    }
}

function Find-JuDuEntry([string]$DefaultEntry) {
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    if ($desktop) {
        $shell = New-Object -ComObject WScript.Shell
        foreach ($name in @('句读.lnk', '句读（本机版）.lnk')) {
            $path = Join-Path $desktop $name
            if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
            $link = $shell.CreateShortcut($path)
            $target = $link.TargetPath
            if ([IO.Path]::GetFileName($target) -eq 'powershell.exe' -and
                $link.Arguments -match '-File\s+"[^"]*[\\/]Open-JuDu\.ps1"\s+-EntryPath\s+"([^"]+\.html)"') {
                $target = $Matches[1]
            } elseif ($target -notlike '*.html') { continue }
            if (Test-Path -LiteralPath $target -PathType Leaf) { return $target }
        }
    }
    if (Test-Path -LiteralPath $DefaultEntry -PathType Leaf) { return $DefaultEntry }
}

function Copy-JuDuSupportFiles([string]$Payload, [string]$Destination) {
    $sourceArchive = Join-Path $Payload 'archive'
    if (Test-Path -LiteralPath $sourceArchive -PathType Container) {
        $targetArchive = Join-Path $Destination 'archive'
        [IO.Directory]::CreateDirectory($targetArchive) | Out-Null
        foreach ($pdf in (Get-ChildItem -LiteralPath $sourceArchive -File -Filter '*.pdf')) {
            $target = Join-Path $targetArchive $pdf.Name
            if (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
                [IO.File]::Copy($pdf.FullName, $target, $false)
            }
        }
    }
    foreach ($file in (Get-ChildItem -LiteralPath $Payload -File)) {
        if ($file.Name -eq $entryName) { continue }
        $target = Join-Path $Destination $file.Name
        if ($file.Name -eq 'Open-JuDu.ps1') {
            $stage = $target + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
            try {
                [IO.File]::Copy($file.FullName, $stage, $false)
                if ([IO.File]::Exists($target)) {
                    $backup = $stage + '.bak'
                    [IO.File]::Replace($stage, $target, $backup)
                    [IO.File]::Delete($backup)
                } else { [IO.File]::Move($stage, $target) }
            } finally { [IO.File]::Delete($stage) }
        } elseif (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
            [IO.File]::Copy($file.FullName, $target, $false)
        }
    }
}

function Install-JuDuFiles([string]$Payload, [string]$Destination) {
    $parent = Split-Path -Parent $Destination
    [IO.Directory]::CreateDirectory($parent) | Out-Null
    if (Test-Path -LiteralPath $Destination) {
        throw ('安装位置已有文件。请检查该文件夹，或选择「已有旧版，原地升级」。' + [Environment]::NewLine + $Destination)
    }
    $stage = Join-Path $parent ('.judu-install-' + [Guid]::NewGuid().ToString('N'))
    try {
        [IO.Directory]::CreateDirectory($stage) | Out-Null
        [IO.File]::Copy((Join-Path $Payload $entryName), (Join-Path $stage $entryName), $false)
        Copy-JuDuSupportFiles $Payload $stage
        [IO.Directory]::Move($stage, $Destination)
    } finally {
        if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    }
    return Join-Path $Destination $entryName
}

function Add-JuDuDesktopShortcut([string]$Entry) {
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    if (-not $desktop -or -not (Test-Path -LiteralPath $desktop -PathType Container)) { return $false }
    $directory = Split-Path -Parent $Entry
    $launcher = Join-Path $directory 'Open-JuDu.ps1'
    $icon = Join-Path $directory 'JuDu.ico'
    if (-not (Test-Path -LiteralPath $launcher -PathType Leaf)) { return $false }
    $powershell = Join-Path $PSHOME 'powershell.exe'
    $arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -EntryPath "{1}"' -f $launcher, $Entry
    $shell = New-Object -ComObject WScript.Shell
    foreach ($name in @('句读.lnk', '句读（本机版）.lnk')) {
        $path = Join-Path $desktop $name
        $exists = Test-Path -LiteralPath $path
        if ($exists) {
            if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
            $old = $shell.CreateShortcut($path)
            if ($old.TargetPath -eq $powershell -and $old.Arguments -eq $arguments) { return $true }
            if ($old.TargetPath -ne $Entry) { continue }
        }
        $stage = Join-Path $desktop ('.judu-' + [Guid]::NewGuid().ToString('N') + '.lnk')
        try {
            $shortcut = $shell.CreateShortcut($stage)
            $shortcut.TargetPath = $powershell
            $shortcut.Arguments = $arguments
            $shortcut.WorkingDirectory = $directory
            $shortcut.IconLocation = "$icon,0"
            $shortcut.WindowStyle = 7
            $shortcut.Description = '打开句读'
            $shortcut.Save()
            if ($exists) {
                $linkBackup = $stage + '.bak'
                [IO.File]::Replace($stage, $path, $linkBackup)
                [IO.File]::Delete($linkBackup)
            } else {
                [IO.File]::Move($stage, $path)
            }
            return $true
        } finally {
            if (Test-Path -LiteralPath $stage -PathType Leaf) { Remove-Item -LiteralPath $stage -Force }
        }
    }
    return $false
}

function Start-JuDuAfterInstall([string]$Entry, [bool]$Updated = $false) {
    try { $shortcutCreated = Add-JuDuDesktopShortcut $Entry } catch { $shortcutCreated = $false }
    try {
        if ($shortcutCreated) {
            $launcher = Join-Path (Split-Path -Parent $Entry) 'Open-JuDu.ps1'
            $arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -EntryPath "{1}"' -f $launcher, $Entry
            if ($Updated) { $arguments += ' -SkipCheck' }
            Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $arguments -WindowStyle Hidden
        } else {
            Start-Process -FilePath $Entry
        }
        if ($shortcutCreated) { return }
        $message = '句读已打开。桌面快捷方式未能创建，以后可从下方位置打开。'
    } catch {
        $message = '安装已完成。请在 Edge 或 Chrome 中打开下方文件。'
    }
    [System.Windows.Forms.MessageBox]::Show($message + [Environment]::NewLine + $Entry, '句读安装完成') | Out-Null
}

function Get-JuDuLegacySlots([string]$OldPage, [string]$Seed, [string]$Template) {
    $slots = @{
        'material' = '<script type="application/json" id="material">[\s\S]*?</script>'
        'dictionary-data' = '<script type="application/json" id="dictionary-data">[\s\S]*?</script>'
        'library' = '<script>\s*const BUILTIN_PAPERS = \[[\s\S]*?</script>'
        'dictionary' = '<script>\s*(?://[^\r\n]*\r?\n\s*)*const OFFLINE_DICTIONARY = \{[\s\S]*?</script>'
        'word-family' = '<script>\s*(?://[^\r\n]*\r?\n\s*)*const WORD_FAMILIES = \{[\s\S]*?</script>'
    }
    foreach ($name in $slots.Keys) {
        $match = [regex]::Match($OldPage, $slots[$name])
        if (-not $match.Success) { throw '旧版的本机资料格式无法识别。此入口未改动。' }
        $start = "<!--judu:local:${name}:start-->"
        $end = "<!--judu:local:${name}:end-->"
        $Template = $Template.Replace($start + $end, "$start`n$($match.Value)`n$end")
    }
    $wordList = [regex]::Match($Seed, '(?s)<!--judu:local:exam-vocabulary:start-->(.*?)<!--judu:local:exam-vocabulary:end-->').Groups[1].Value
    $Template = $Template.Replace('<!--judu:local:exam-vocabulary:start--><!--judu:local:exam-vocabulary:end-->',
        '<!--judu:local:exam-vocabulary:start-->' + $wordList + '<!--judu:local:exam-vocabulary:end-->')
    $storage = foreach ($key in @('importStorage','readingStorage')) {
        $match = [regex]::Match($OldPage, 'const ' + $key + ' = "judu(?:-reader)?\.[a-z-]+\.v1";')
        if (-not $match.Success) { throw '旧版学习记录的存储位置无法识别。此入口未改动。' }
        $match.Value
    }
    return $Template.Replace('<!--judu:local:storage:start--><!--judu:local:storage:end-->',
        "<!--judu:local:storage:start-->`n<script>`n" + ($storage -join "`n") + "`n</script>`n<!--judu:local:storage:end-->")
}

function Update-JuDuFiles([string]$Payload, [string]$Entry, [bool]$PublicUpgrade) {
    $source = Join-Path $Payload $entryName
    $target = Get-Item -LiteralPath $Entry
    if ($target.PSIsContainer -or $target.Extension -ne '.html' -or
        $target.FullName -eq [IO.Path]::GetFullPath($source)) {
        throw '请选择原来用于学习的那个「打开句读.html」。'
    }
    $oldPage = [IO.File]::ReadAllText($target.FullName)
    if (-not $PublicUpgrade -and $oldPage.Contains('judu-reader.reading.v1') -and $oldPage.Contains('judu-reader.imported-papers.v1')) {
        $source = Join-Path (Join-Path $Payload '旧开源离线版') $entryName
    } elseif (-not ($oldPage -match 'const readingStorage = "judu(?:-reader)?\.reading\.v1";')) {
        throw '请选择有效的句读旧版入口。'
    }
    if (-not (Test-Path -LiteralPath $source -PathType Leaf) -or
        $target.FullName -eq [IO.Path]::GetFullPath($source)) {
        throw '请选择原来用于学习的网页，并确认安装文件完整。'
    }
    $page = [IO.File]::ReadAllText($source)
    . (Join-Path $Payload 'Open-JuDu.ps1')
    $versionMarker = '<!--judu:windows-program:([0-9]+\.[0-9]+\.[0-9]+)-->'
    $oldVersion = [regex]::Match($oldPage, $versionMarker)
    $packageVersion = [regex]::Match($page, $versionMarker)
    if ($PublicUpgrade) {
        if ($oldVersion.Success -and [version]$oldVersion.Groups[1].Value -gt [version]$packageVersion.Groups[1].Value) { return }
        if ($oldVersion.Success -and [version]$oldVersion.Groups[1].Value -eq [version]$packageVersion.Groups[1].Value) {
            Copy-JuDuSupportFiles $Payload $target.DirectoryName
            return
        }
        $template = [IO.File]::ReadAllText((Join-Path (Split-Path -Parent $Payload) 'program.html'))
        if ($oldVersion.Success) { $page = Merge-JuDuProgram $oldPage $template }
        else { $page = Get-JuDuLegacySlots $oldPage $page $template }
    }
    if ($oldVersion.Success -and $packageVersion.Success -and
        [version]$oldVersion.Groups[1].Value -gt [version]$packageVersion.Groups[1].Value) {
        throw '这台电脑已经运行更新的版本，请从桌面的「句读」打开。'
    }
    Copy-JuDuSupportFiles $Payload $target.DirectoryName

    $suffix = [Guid]::NewGuid().ToString('N')
    $stage = Join-Path $target.DirectoryName ('.judu-update-' + $suffix + '.tmp')
    $backup = Join-Path $target.DirectoryName ('打开句读-升级前-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + $suffix.Substring(0,6) + '.html.bak')
    try {
        [IO.File]::WriteAllText($stage, $page, $utf8)
        if ([IO.File]::ReadAllText($stage,$utf8) -cne $page) {
            throw '临时文件校验失败，请重新运行安装包。'
        }
        [IO.File]::Replace($stage, $target.FullName, $backup)
        Set-JuDuUpdateStatus $target.FullName 'installed' $packageVersion.Groups[1].Value
    } finally {
        if (Test-Path -LiteralPath $stage -PathType Leaf) { Remove-Item -LiteralPath $stage -Force }
    }
    return $backup
}

try {
    $payload = Join-Path $PSScriptRoot 'files'
    $starter = Test-Path -LiteralPath (Join-Path $PSScriptRoot 'starter.txt') -PathType Leaf
    if (-not (Test-Path -LiteralPath (Join-Path $payload $entryName) -PathType Leaf) -or
        (-not $starter -and -not (Test-Path -LiteralPath (Join-Path $payload 'archive') -PathType Container))) {
        throw '安装文件不完整，请重新下载。'
    }

    if (-not $TargetPath) {
        $localData = [Environment]::GetFolderPath('LocalApplicationData')
        if (-not $localData) { throw 'Windows 暂时无法访问此账号的应用数据目录。' }
        $installFolder = Join-Path (Join-Path $localData 'JuDu') 'Reader'
        $installedEntry = Join-Path $installFolder $entryName
        $existing = Find-JuDuEntry $installedEntry
        $choice = if ($starter -and $existing) { [System.Windows.Forms.DialogResult]::Yes } else { Show-JuDuOptions $existing }
        if ($choice -eq [System.Windows.Forms.DialogResult]::Yes) {
            if (-not $existing) {
                Start-JuDuAfterInstall (Install-JuDuFiles $payload $installFolder)
                exit 0
            }
            $TargetPath = $existing
        } elseif ($choice -eq [System.Windows.Forms.DialogResult]::No) {
            $TargetPath = Select-JuDuEntry
            if (-not $TargetPath) { exit 0 }
        } else { exit 0 }
    }

    $backup = Update-JuDuFiles $payload $TargetPath $starter
    $entry = [IO.Path]::GetFullPath($TargetPath)
    if ($starter) {
        Start-JuDuAfterInstall $entry ([bool]$backup)
        exit 0
    }
    try { $shortcutCreated = Add-JuDuDesktopShortcut $entry } catch { $shortcutCreated = $false }
    $next = if ($shortcutCreated) {
        '以后从桌面的「句读」或「句读（本机版）」打开，联网时会自动检查更新。'
    } else {
        '桌面快捷方式创建失败，可继续从原入口打开；自动更新尚未启用。'
    }
    $message = @('已升级原来的入口。请回到原来学习用的浏览器窗口，按 Ctrl+R 刷新。', $next, '', '旧版入口已备份在下方位置。', $backup) -join [Environment]::NewLine
    [System.Windows.Forms.MessageBox]::Show($message,'句读升级完成') | Out-Null
} catch {
    [System.Windows.Forms.MessageBox]::Show($_.Exception.Message,'句读安装或升级未完成') | Out-Null
    exit 1
}
exit 0
