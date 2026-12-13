param(
    [Parameter(Mandatory)] [int] $EditorId,
    [Parameter(Mandatory)] [ValidateSet('Save', 'Open', 'Cancel', 'Close', 'AltF4')] [string] $Action,
    [string] $FilePath
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class NativePhotoTest {
    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
}
'@

if ($Action -eq 'Close' -or $Action -eq 'AltF4') {
    $editor = Get-Process -Id $EditorId
    if ($editor.MainWindowHandle -eq [IntPtr]::Zero) { throw 'Cutlane has no main window.' }
    if ($Action -eq 'Close') {
        # Send the same system command as the Windows title-bar Close button.
        if (-not [NativePhotoTest]::PostMessage($editor.MainWindowHandle, 0x112, [IntPtr]0xF060, [IntPtr]::Zero)) {
            throw 'Could not send the Windows Close command.'
        }
    } else {
        $shell = New-Object -ComObject WScript.Shell
        if (-not $shell.AppActivate($EditorId)) { throw 'Could not activate Cutlane for Alt+F4.' }
        $shell.SendKeys('%{F4}')
    }
    return
}

$automation = [System.Windows.Automation.AutomationElement]
$root = $automation::RootElement
$conditions = [System.Windows.Automation.AndCondition]::new(
    [System.Windows.Automation.PropertyCondition]::new($automation::ProcessIdProperty, $EditorId),
    [System.Windows.Automation.PropertyCondition]::new($automation::ClassNameProperty, '#32770')
)
$children = [System.Windows.Automation.TreeScope]::Children
$descendants = [System.Windows.Automation.TreeScope]::Descendants
$timeout = [DateTime]::UtcNow.AddSeconds(20)
do {
    $dialog = $root.FindFirst($children, $conditions)
    if ($dialog) {
        $cancel = $dialog.FindFirst($descendants, [System.Windows.Automation.PropertyCondition]::new($automation::AutomationIdProperty, '2'))
        if ($cancel) { break }
    }
    Start-Sleep -Milliseconds 150
} while ([DateTime]::UtcNow -lt $timeout)
if (-not $cancel) { throw "Did not find Cutlane's Windows file dialog for $Action." }

if ($Action -eq 'Cancel') {
    $cancel.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    return
}

$filename = $dialog.FindFirst($descendants, [System.Windows.Automation.AndCondition]::new(
    [System.Windows.Automation.PropertyCondition]::new($automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit),
    [System.Windows.Automation.PropertyCondition]::new($automation::AutomationIdProperty, '1001')
))
if (-not $filename) {
    $filename = $dialog.FindFirst($descendants, [System.Windows.Automation.AndCondition]::new(
        [System.Windows.Automation.PropertyCondition]::new($automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit),
        [System.Windows.Automation.PropertyCondition]::new($automation::NameProperty, 'File name:')
    ))
}
$ok = $dialog.FindFirst($descendants, [System.Windows.Automation.PropertyCondition]::new($automation::AutomationIdProperty, '1'))
if (-not ($filename -and $ok)) { throw "The $Action dialog is missing a filename field or confirmation button." }
$filename.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($FilePath)
$ok.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
