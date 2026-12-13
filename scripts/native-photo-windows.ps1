param(
    [Parameter(Mandatory)] [int] $EditorId,
    [Parameter(Mandatory)] [ValidateSet('Save', 'Open', 'Cancel', 'Close', 'AltF4')] [string] $Action,
    [string] $FilePath
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class NativePhotoTest {
    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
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
$timeout = [DateTime]::UtcNow.AddSeconds(20)
do {
    $dialog = $root.FindFirst($children, $conditions)
    if ($dialog -and $dialog.Current.NativeWindowHandle) { break }
    Start-Sleep -Milliseconds 150
} while ([DateTime]::UtcNow -lt $timeout)
if (-not ($dialog -and $dialog.Current.NativeWindowHandle)) {
    throw "Did not find Cutlane's Windows file dialog for $Action."
}

$window = [IntPtr]$dialog.Current.NativeWindowHandle
if ($Action -eq 'Cancel') {
    if (-not [NativePhotoTest]::PostMessage($window, 0x111, [IntPtr]2, [IntPtr]::Zero)) {
        throw 'Could not send the file dialog Cancel command.'
    }
    return
}

$shell = New-Object -ComObject WScript.Shell
if ([NativePhotoTest]::GetForegroundWindow() -ne $window) {
    $shell.AppActivate($EditorId) | Out-Null
    [NativePhotoTest]::SetForegroundWindow($window) | Out-Null
    Start-Sleep -Milliseconds 150
}
if ([NativePhotoTest]::GetForegroundWindow() -ne $window) { throw "Could not activate the Windows $Action dialog." }
[System.Windows.Forms.Clipboard]::SetText($FilePath)
$shell.SendKeys('%n')
Start-Sleep -Milliseconds 180
$shell.SendKeys('^a^v')
Start-Sleep -Milliseconds 250
$shell.SendKeys('{ENTER}')
