param([Parameter(Mandatory)] [string] $Executable)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class PhotoTestWindow {
    [DllImport("user32.dll")]
    public static extern bool ShowWindowAsync(IntPtr window, int command);
}
'@
$automation = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]::Descendants
$trueCondition = [System.Windows.Automation.Condition]::TrueCondition
$desktop = $automation::RootElement
$shell = New-Object -ComObject WScript.Shell
$testPath = Join-Path $env:RUNNER_TEMP ('cutlane-photo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $testPath | Out-Null
$project = Join-Path $testPath 'Native Project.clphoto'
$broken = Join-Path $testPath 'Broken.clphoto'
Set-Content -LiteralPath $broken -Value '{' -Encoding utf8
$exe = (Resolve-Path -LiteralPath $Executable).Path
$editor = Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) -PassThru

function Wait-For([string] $Description, [scriptblock] $Check, [int] $Seconds = 25) {
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        $editor.Refresh()
        if ($editor.HasExited) { throw "Cutlane exited with $($editor.ExitCode) while waiting for $Description." }
        try { $result = & $Check } catch [System.Windows.Automation.ElementNotAvailableException] { $result = $null }
        if ($result) { return $result }
        Start-Sleep -Milliseconds 200
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Timed out waiting for $Description."
}

function Get-Window {
    $editor.Refresh()
    if ($editor.MainWindowHandle -ne [IntPtr]::Zero) {
        return $automation::FromHandle($editor.MainWindowHandle)
    }
}

function Find-Control([string] $Name, $Type = $null, $Within = $null) {
    if (-not $Within) { $Within = Get-Window }
    if (-not $Within) { return }
    $condition = if ($Type) {
        [System.Windows.Automation.PropertyCondition]::new($automation::ControlTypeProperty, $Type)
    } else { $trueCondition }
    foreach ($element in $Within.FindAll($scope, $condition)) {
        if ($element.Current.Name -match $Name -and -not $element.Current.IsOffscreen) { return $element }
    }
}

function Wait-Control([string] $Name, $Type = $null, $Within = $null) {
    Wait-For $Name { Find-Control $Name $Type $Within }
}

function Click-Control($Control) {
    $pattern = $null
    if ($Control.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
        $pattern.Invoke()
    } elseif ($Control.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$pattern)) {
        $pattern.Select()
    } elseif ($Control.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$pattern)) {
        $pattern.Toggle()
    } else {
        if (-not $shell.AppActivate($editor.Id)) { throw 'Could not activate the editor.' }
        $Control.SetFocus()
        $shell.SendKeys('{ENTER}')
    }
}

$button = [System.Windows.Automation.ControlType]::Button
function Click-Button([string] $Name) {
    $control = Wait-For "enabled button $Name" {
        $candidate = Find-Control $Name $button
        if ($candidate -and $candidate.Current.IsEnabled) { $candidate }
    }
    Click-Control $control
}

function Native-Action([string] $Action, [string] $Path = '') {
    $argsForHelper = @('-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File',
        (Join-Path $PSScriptRoot 'native-photo-windows.ps1'), '-EditorId', $editor.Id, '-Action', $Action)
    if ($Path) { $argsForHelper += @('-FilePath', $Path) }
    & powershell.exe @argsForHelper
    if ($LASTEXITCODE -ne 0) { throw "Windows action $Action failed with exit code $LASTEXITCODE." }
}

try {
    Wait-For 'the Cutlane main window' { Get-Window } | Out-Null
    [PhotoTestWindow]::ShowWindowAsync($editor.MainWindowHandle, 3) | Out-Null
    $screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    Write-Host "Windows work area is $($screen.Width) x $($screen.Height)."
    Click-Button '^Photo editor$'
    Click-Button '^New (blank )?canvas$'
    Click-Control (Wait-Control '^Layers\s*\(1\)$')
    Click-Button '^(Add )?Shape( layer)?$'
    Wait-Control '^Untitled canvas\s*\u2022$' | Out-Null

    Click-Button '^Save$'
    Native-Action Cancel
    Wait-Control '^Untitled canvas\s*\u2022$' | Out-Null
    if (Test-Path -LiteralPath $project) { throw 'Cancel wrote a project.' }
    Write-Host 'PASS native Save cancel preserved the dirty canvas.'

    Click-Button '^Save$'
    Native-Action Save $project
    Wait-For 'first project write' { Test-Path -LiteralPath $project } | Out-Null
    Wait-Control '^Untitled canvas$' | Out-Null
    $original = Get-Content -LiteralPath $project -Raw | ConvertFrom-Json
    if (-not ($original.layers.kind -contains 'shape')) { throw 'The saved project is missing its shape layer.' }
    Click-Button '^(Add )?Text( layer)?$'
    Click-Button '^Save$'
    $latest = Wait-For 'text layer in the second write to the same path' {
        $saved = Get-Content -LiteralPath $project -Raw | ConvertFrom-Json
        if ($saved.layers.kind -contains 'text') { $saved }
    }
    if ($latest.layers.Count -ne $original.layers.Count + 1) { throw 'The second write lost a layer.' }
    Wait-Control '^Untitled canvas$' | Out-Null
    Write-Host 'PASS native Save and repeat Save wrote all layers to the same project.'

    Click-Button '^New canvas$'
    Click-Button '^Open project$'
    Native-Action Cancel
    Wait-Control '^Layers\s*\(1\)$' | Out-Null
    Click-Button '^Open project$'
    Native-Action Open $project
    Wait-Control ('^Layers\s*\(' + $latest.layers.Count + '\)$') | Out-Null
    Click-Button '^(Add )?Shape( layer)?$'
    Click-Button '^Open project$'
    Native-Action Open $broken
    Wait-Control 'damaged or not valid JSON' | Out-Null
    Wait-Control '^Untitled canvas\s*\u2022$' | Out-Null
    Write-Host 'PASS native Open restored all layers. Cancel and a damaged project preserved the active canvas.'

    Native-Action Close
    Wait-Control 'unsaved Photo Studio changes' $null $desktop | Out-Null
    Click-Control (Wait-Control '^Cancel$' $button $desktop)
    Wait-Control '^Untitled canvas\s*\u2022$' | Out-Null
    Native-Action AltF4
    Wait-Control 'unsaved Photo Studio changes' $null $desktop | Out-Null
    Click-Control (Wait-Control '^(OK|Discard)$' $button $desktop)
    Wait-Control '^Photo editor$' $button | Out-Null
    Write-Host 'PASS Windows Close and Alt+F4 both prompted about unsaved Photo Studio changes.'

    Click-Button '^Settings$'
    Click-Button '^Updates$'
    Click-Button '^Check for updates$'
    $update = Wait-Control 'Cutlane is up to date|An update is available|Download incomplete|Download complete'
    Write-Host "PASS Windows update check completed. $($update.Current.Name)"
    Click-Button '^General$'
    Click-Control (Wait-Control 'Local-only mode' ([System.Windows.Automation.ControlType]::CheckBox))
    Click-Button '^Updates$'
    $check = Wait-Control '^Check for updates$' $button
    if ($check.Current.IsEnabled) { throw 'Local-only mode left manual update checks enabled.' }
    Write-Host 'PASS Local-only mode disabled Windows update checks.'
} catch {
    $window = Get-Window
    if ($window) {
        Write-Host 'Visible controls when the test stopped:'
        $window.FindAll($scope, $trueCondition) |
            Where-Object { $_.Current.Name } |
            Select-Object -First 100 |
            ForEach-Object { Write-Host "$($_.Current.ControlType.ProgrammaticName) $($_.Current.Name) [offscreen: $($_.Current.IsOffscreen)]" }
    }
    throw
} finally {
    if (-not $editor.HasExited) {
        Stop-Process -Id $editor.Id -Force
    }
}
