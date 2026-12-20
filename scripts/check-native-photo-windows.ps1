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
$tab = [System.Windows.Automation.ControlType]::TabItem
function Click-Button([string] $Name) {
    $control = Wait-For "enabled button $Name" {
        $candidate = Find-Control $Name $button
        if ($candidate -and $candidate.Current.IsEnabled) { $candidate }
    }
    Click-Control $control
}

function Click-PhotoMenu([string] $Name) {
    # A closing native picker or a newly mounted canvas can dismiss the popover
    # after Invoke returns. Only reopen a closed menu, never retry its command.
    $retry = @{ next = [DateTime]::MinValue; attempts = 0 }
    $control = Wait-For "enabled Photo menu item $Name" {
        $candidate = Find-Control $Name
        if ($candidate -and $candidate.Current.IsEnabled) { return $candidate }
        if (!$candidate -and $retry.attempts -lt 3 -and [DateTime]::UtcNow -ge $retry.next -and
            !(Find-Control '^Photo menu$' ([System.Windows.Automation.ControlType]::Menu))) {
            $menu = Find-Control '^Menu$' $button
            if ($menu -and $menu.Current.IsEnabled) {
                Click-Control $menu
                $retry.attempts++
                $retry.next = [DateTime]::UtcNow.AddSeconds(2)
            }
        }
    }
    Click-Control $control
}

function Create-PhotoCanvas([string] $Name, [bool] $FromMenu = $false) {
    if ($FromMenu) { Click-PhotoMenu '^New blank canvas$' }
    else { Click-Button '^New canvas$' }
    $nameField = Wait-Control '^Document name$' ([System.Windows.Automation.ControlType]::Edit)
    if (-not $shell.AppActivate($editor.Id)) { throw 'Could not activate the New Canvas dialog.' }
    $nameField.SetFocus()
    $shell.SendKeys('^a')
    $shell.SendKeys($Name)
    Click-Button '^Create canvas$'
    Wait-PhotoLayers 1
}

function Wait-PhotoLayers([int] $Count) {
    Wait-Control ('^Layers\s*\(' + $Count + '\)$') $tab | Out-Null
}

function Select-PhotoLayers([int] $Count) {
    Click-Control (Wait-Control ('^Layers\s*\(' + $Count + '\)$') $tab)
}

function Restore-PhotoDraft([string] $Name, [int] $Count) {
    Click-Button '^Projects$'
    Click-Button ('^Edit draft ' + [regex]::Escape($Name) + '$')
    Wait-PhotoLayers $Count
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
    $documentName = 'Native Photo Smoke'
    Create-PhotoCanvas $documentName
    Select-PhotoLayers 1
    Click-Button '^(Add )?Shape( layer)?$'
    Wait-PhotoLayers 2

    Click-PhotoMenu '^Save project'
    Native-Action Cancel
    Wait-PhotoLayers 2
    if (Test-Path -LiteralPath $project) { throw 'Cancel wrote a project.' }
    Write-Host 'PASS native Save cancel preserved the edited canvas.'

    Click-PhotoMenu '^Save project'
    Native-Action Save $project
    $original = Wait-For 'native project file with the new shape layer' {
        if (Test-Path -LiteralPath $project) {
            $saved = Get-Content -LiteralPath $project -Raw | ConvertFrom-Json
            if ($saved.layers.kind -contains 'shape') { $saved }
        }
    }
    if ($original.layers.Count -ne 2 -or $original.name -ne $documentName) { throw 'The first save did not preserve the named two-layer canvas.' }
    Wait-Control '^Saved project ' | Out-Null
    Click-Button '^(Add )?Text( layer)?$'
    Wait-PhotoLayers 3
    Click-PhotoMenu '^Save project'
    $latest = Wait-For 'text layer in the second write to the same path' {
        $saved = Get-Content -LiteralPath $project -Raw | ConvertFrom-Json
        if ($saved.layers.kind -contains 'text') { $saved }
    }
    if ($latest.layers.Count -ne 3) { throw 'The second write lost a layer.' }
    Wait-Control '^Saved project ' | Out-Null
    $savedHash = (Get-FileHash -LiteralPath $project).Hash
    Write-Host 'PASS native Save and repeat Save wrote all layers to the same project.'

    Create-PhotoCanvas 'Native Alternate Canvas' $true
    Click-PhotoMenu '^Open \.clphoto project$'
    Native-Action Cancel
    Wait-PhotoLayers 1
    Click-PhotoMenu '^Open \.clphoto project$'
    Native-Action Open $project
    Wait-Control '^Opened project ' | Out-Null
    Select-PhotoLayers 3
    Click-Button '^(Add )?Shape( layer)?$'
    Wait-PhotoLayers 4
    Click-PhotoMenu '^Open \.clphoto project$'
    Native-Action Open $broken
    Wait-Control 'damaged or not valid JSON' | Out-Null
    Wait-PhotoLayers 4
    Write-Host 'PASS native Open restored all layers. Cancel and a damaged project preserved the active canvas.'

    # Photo Studio now returns home and saves a recoverable draft, rather than prompting to discard.
    Click-Button '^Close window$'
    Restore-PhotoDraft $documentName 4
    Select-PhotoLayers 4
    Click-Button '^(Add )?Text( layer)?$'
    Wait-PhotoLayers 5
    Native-Action AltF4
    Restore-PhotoDraft $documentName 5
    if ((Get-FileHash -LiteralPath $project).Hash -ne $savedHash) { throw 'Autosaving a draft overwrote the saved .clphoto file.' }
    Write-Host 'PASS Photo Studio Close and Alt+F4 preserved unsaved edits in a recoverable draft without rewriting the project.'
    Click-Button '^Home$'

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
            Select-Object -First 220 |
            ForEach-Object { Write-Host "$($_.Current.ControlType.ProgrammaticName) $($_.Current.Name) [offscreen: $($_.Current.IsOffscreen)]" }
    }
    throw
} finally {
    if (-not $editor.HasExited) {
        Stop-Process -Id $editor.Id -Force
    }
}
