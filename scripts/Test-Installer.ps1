[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Installer,
    [Parameter(Mandatory)] [string] $Screenshot
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class CutlaneSetupTest {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string name, string caption);
    [DllImport("user32.dll")]
    public static extern IntPtr GetDlgItem(IntPtr window, int id);
    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr w, string text);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr w, StringBuilder text);
    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr window, uint message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr window, out Rect corners);
    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);
}
'@

function Open-Setup([string] $Argument = '') {
    $options = @{ FilePath = (Resolve-Path -LiteralPath $Installer).Path; PassThru = $true }
    if ($Argument) { $options.ArgumentList = $Argument }
    $process = Start-Process @options
    $deadline = [DateTime]::UtcNow.AddSeconds(25)
    do {
        if ($process.HasExited) { throw "The setup window closed early with code $($process.ExitCode)." }
        $window = [CutlaneSetupTest]::FindWindow('CutlaneSetup', 'Cutlane Setup')
        if ($window -ne [IntPtr]::Zero) {
            $button = [CutlaneSetupTest]::GetDlgItem($window, 103)
            $location = [CutlaneSetupTest]::GetDlgItem($window, 101)
            if ($button -ne [IntPtr]::Zero -and $location -ne [IntPtr]::Zero) {
                return [pscustomobject]@{ Process = $process; Window = $window; Button = $button; Location = $location }
            }
        }
        Start-Sleep -Milliseconds 150
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'The Cutlane setup window did not open.'
}

function Wait-SetupButton($setup, [string] $expected) {
    $deadline = [DateTime]::UtcNow.AddMinutes(3)
    do {
        if ($setup.Process.HasExited) { throw "Setup exited unexpectedly with code $($setup.Process.ExitCode)." }
        $caption = [System.Text.StringBuilder]::new(40)
        [CutlaneSetupTest]::SendMessage($setup.Button, 0xD, [IntPtr]40, $caption) | Out-Null
        if ($caption.ToString() -eq $expected) { return }
        if ($caption.ToString() -eq 'Try again') { throw "Setup reported an error while waiting for '$expected'." }
        Start-Sleep -Milliseconds 200
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Setup did not show '$expected'."
}

function Invoke-SetupCommand($setup, [int] $id) {
    if (-not [CutlaneSetupTest]::PostMessage($setup.Window, 0x111, [IntPtr]$id, [IntPtr]::Zero)) {
        throw "Could not send installer command $id."
    }
}

function Close-Setup($setup) {
    [CutlaneSetupTest]::PostMessage($setup.Window, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
    if (-not $setup.Process.WaitForExit(10000)) { throw 'The setup window did not close.' }
}

function Get-SetupBitmap($setup) {
    $bounds = New-Object CutlaneSetupTest+Rect
    if (-not [CutlaneSetupTest]::GetWindowRect($setup.Window, [ref]$bounds)) {
        throw 'Cannot read the setup window bounds.'
    }
    $bitmap = [System.Drawing.Bitmap]::new(($bounds.Right - $bounds.Left), ($bounds.Bottom - $bounds.Top))
    try {
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $dc = $graphics.GetHdc()
            try {
                if (-not [CutlaneSetupTest]::PrintWindow($setup.Window, $dc, 2)) {
                    throw 'Could not capture the installer window.'
                }
            } finally { $graphics.ReleaseHdc($dc) }
        } finally { $graphics.Dispose() }
        return $bitmap
    } catch {
        $bitmap.Dispose()
        throw
    }
}

function Save-SetupPreview($setup, [string] $path) {
    $bitmap = Get-SetupBitmap $setup
    try {
        $bitmap.Save([System.IO.Path]::GetFullPath($path), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $bitmap.Dispose() }
}

function Get-BannerFingerprint($setup) {
    $bitmap = Get-SetupBitmap $setup
    try {
        # Sample well inside the banner, away from labels, controls and the progress bar.
        $pixels = foreach ($x in @(0.18, 0.38, 0.62, 0.83)) {
            foreach ($y in @(0.22, 0.42, 0.60)) {
                $bitmap.GetPixel([int]($x * $bitmap.Width), [int]($y * $bitmap.Height)).ToArgb()
            }
        }
        return ($pixels -join ',')
    } finally { $bitmap.Dispose() }
}

function Assert-SetupBannerRotates($setup, [string] $stage) {
    $first = Get-BannerFingerprint $setup
    $deadline = [DateTime]::UtcNow.AddSeconds(9)
    do {
        Start-Sleep -Milliseconds 330
        if ($setup.Process.HasExited) { throw "Setup closed while checking the banner $stage." }
        if ((Get-BannerFingerprint $setup) -ne $first) {
            Write-Host "Verified the live installer banner rotates $stage."
            return
        }
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "The live installer banner did not rotate $stage."
}

$carousel = Start-Process -FilePath (Resolve-Path -LiteralPath $Installer).Path -ArgumentList '/CHECK-CAROUSEL' -PassThru
if (-not $carousel.WaitForExit(15000)) {
    Stop-Process -Id $carousel.Id -Force
    throw 'The installer carousel check did not finish.'
}
if ($carousel.ExitCode -ne 0) { throw "Installer carousel check failed with code $($carousel.ExitCode)." }
Write-Host 'Verified all five installer banners, timed crossfade, reduced-motion cuts, and looping.'

$installTo = Join-Path $env:RUNNER_TEMP ('Cutlane setup test ' + [guid]::NewGuid().ToString('N'))
$setup = Open-Setup
try {
    Wait-SetupButton $setup 'Install Cutlane'
    [CutlaneSetupTest]::SendMessage($setup.Location, 0xC, [IntPtr]::Zero, $installTo) | Out-Null
    Save-SetupPreview $setup $Screenshot
    Assert-SetupBannerRotates $setup 'before installation starts'
    Wait-SetupButton $setup 'Install Cutlane'
    Invoke-SetupCommand $setup 104
    Invoke-SetupCommand $setup 103
    Wait-SetupButton $setup 'Open Cutlane'
    Assert-SetupBannerRotates $setup 'after installation finishes'
    Wait-SetupButton $setup 'Open Cutlane'
    foreach ($relative in @('cutlane.exe', 'uninstall.exe', 'media-tools/ffmpeg.exe', 'media-tools/avcodec-62.dll')) {
        if (-not (Test-Path -LiteralPath (Join-Path $installTo $relative) -PathType Leaf)) {
            throw "Installer did not write $relative to the requested location."
        }
    }
    $application = Start-Process -FilePath (Join-Path $installTo 'cutlane.exe') -WorkingDirectory $installTo -PassThru
    try {
        $deadline = [DateTime]::UtcNow.AddSeconds(30)
        do {
            $application.Refresh()
            if ($application.HasExited) {
                throw "The installed editor exited with code $($application.ExitCode)."
            }
            if ($application.MainWindowHandle -ne [IntPtr]::Zero -and $application.MainWindowTitle -eq 'Cutlane') { break }
            Start-Sleep -Milliseconds 250
        } while ([DateTime]::UtcNow -lt $deadline)
        if ($application.MainWindowHandle -eq [IntPtr]::Zero -or $application.MainWindowTitle -ne 'Cutlane') {
            throw 'The installed editor did not open its main window.'
        }
        Write-Host 'Verified the installed editor launches.'
    } finally {
        if (-not $application.HasExited) {
            [void]$application.CloseMainWindow()
            if (-not $application.WaitForExit(5000)) { Stop-Process -Id $application.Id -Force }
        }
    }

    $desktop = [System.Environment]::GetFolderPath('DesktopDirectory')
    if (Test-Path -LiteralPath (Join-Path $desktop 'Cutlane.lnk')) {
        throw 'The setup ignored the desktop shortcut option.'
    }
    Close-Setup $setup

    $appData = Join-Path $env:APPDATA 'app.cutlane.editor'
    New-Item -ItemType Directory -Force -Path $appData | Out-Null
    $data = Join-Path $appData 'installer-smoke-draft.txt'
    Set-Content -LiteralPath $data -Value 'Keep this data.'
    $probe = Join-Path $installTo 'media-tools/ffprobe.exe'
    Remove-Item -LiteralPath $probe
    $setup = Open-Setup
    Wait-SetupButton $setup 'Repair Cutlane'
    $maintenancePreview = Join-Path (Split-Path -Parent ([System.IO.Path]::GetFullPath($Screenshot))) 'Cutlane-Maintenance.png'
    Save-SetupPreview $setup $maintenancePreview
    Invoke-SetupCommand $setup 103
    Wait-SetupButton $setup 'Open Cutlane'
    if (-not (Test-Path -LiteralPath $probe)) { throw 'Repair did not restore FFprobe.' }
    if (-not (Test-Path -LiteralPath $data)) { throw 'Repair removed existing app data.' }
    Close-Setup $setup

    Remove-Item -LiteralPath $probe
    $setup = Open-Setup '/UPDATE'
    Wait-SetupButton $setup 'Update Cutlane'
    $uninstall = [CutlaneSetupTest]::GetDlgItem($setup.Window, 102)
    if ([CutlaneSetupTest]::IsWindowVisible($uninstall)) {
        throw 'The in-app update opened an uninstall action.'
    }
    Invoke-SetupCommand $setup 103
    Wait-SetupButton $setup 'Open Cutlane'
    if (-not (Test-Path -LiteralPath $probe) -or (Get-Content -LiteralPath $data) -ne 'Keep this data.') {
        throw 'The update failed to use the existing installation or preserve app data.'
    }
    if (Test-Path -LiteralPath (Join-Path $desktop 'Cutlane.lnk')) {
        throw 'The update recreated a declined desktop shortcut.'
    }
    Close-Setup $setup
    Write-Host 'Verified the updater opens the update setup and preserves the install location, app data, and shortcut choice.'

    $setup = Open-Setup
    Wait-SetupButton $setup 'Repair Cutlane'
    Invoke-SetupCommand $setup 102
    Wait-SetupButton $setup 'Uninstall Cutlane'
    Invoke-SetupCommand $setup 102
    Wait-SetupButton $setup 'Repair Cutlane'
    if (-not (Test-Path -LiteralPath (Join-Path $installTo 'cutlane.exe'))) {
        throw 'Keeping Cutlane unexpectedly removed the app.'
    }
    Invoke-SetupCommand $setup 102
    Wait-SetupButton $setup 'Uninstall Cutlane'
    Invoke-SetupCommand $setup 103
    Wait-SetupButton $setup 'Close setup'
    if ((Test-Path -LiteralPath (Join-Path $installTo 'cutlane.exe')) -or
        -not (Test-Path -LiteralPath $data)) {
        throw 'Uninstall did not remove the app and preserve its data.'
    }
    Close-Setup $setup
    Write-Host 'Verified install with a custom path, shortcut choice, repair, canceling removal, and uninstall that preserves app data.'
} finally {
    if (-not $setup.Process.HasExited) {
        [CutlaneSetupTest]::PostMessage($setup.Window, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
    }
}
