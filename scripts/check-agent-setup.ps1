# Runs on disposable Windows CI machines. Never target the real agent skill folders.
$ErrorActionPreference = 'Stop'
$root = "$env:RUNNER_TEMP\Cutlane setup test"
if (!$env:RUNNER_TEMP -or (Test-Path -LiteralPath $root)) { throw 'Expected an unused runner test directory.' }
[void][IO.Directory]::CreateDirectory($root)
$env:USERPROFILE = "$root\Test User"
$env:LOCALAPPDATA = "$root\Local"
$env:APPDATA = "$root\Roaming"
$env:CLAUDE_CONFIG_DIR = "$root\Custom Claude"
$env:XDG_CONFIG_HOME = "$root\Config"
$env:PATH = "$root;$env:PATH"
function Assert-Setup($Condition, $Label) {
    if (!$Condition) { throw "Setup check failed: $Label" }
    Write-Host "PASS $Label"
}

$uri = "https://raw.githubusercontent.com/motionedits246-max/Cutlane/$env:GITHUB_SHA/setup.ps1"
$source = curl.exe -fsSL --retry 4 --retry-all-errors $uri | Out-String
$local = (Get-Content -Raw setup.ps1).Trim().Replace("`r`n","`n")
Assert-Setup ($LASTEXITCODE -eq 0 -and $source.Trim().Replace("`r`n","`n") -ceq $local) 'public setup script matches checkout'
$setup = [scriptblock]::Create($source)
$empty = & $setup -CheckOnly
Assert-Setup ($empty.Detected.Count -eq 0) 'no agents detected before test clients are added'
foreach ($name in 'claude.cmd','codex.cmd','codex.ps1','opencode.cmd') {
    [IO.File]::WriteAllText("$root\$name",'throw "Agent shim must never be executed"')
}
$check = & $setup -CheckOnly
Assert-Setup ($check.Detected.Count -eq 3 -and $check.Detected -contains 'codex') 'detect three clients without executing or double-counting shims'
Assert-Setup ('Node.js 24+' -notin $check.Missing -and 'FFmpeg' -in $check.Missing) 'detect existing Node and missing package'
Assert-Setup (!(Test-Path $env:LOCALAPPDATA)) 'read-only preflight'
# Run the actual WinForms controls, with scripted input instead of a human.
$windowTest = @'
$form.Add_Shown({
    $script:initialCount = $checks.CheckedIndices.Count
    $picker.SelectedIndex = 2
    $script:singleSelection = @($checks.CheckedItems) -join ','
    $cancel.PerformClick()
})
if ($form.ShowDialog()
'@
$windowSource = $source.Replace('elseif (!$Console -and [Environment]::UserInteractive)', 'elseif (!$Console)').Replace('if ($form.ShowDialog()', $windowTest)
function Read-Host { throw 'Unexpected console fallback.' }
& ([scriptblock]::Create($windowSource))
Assert-Setup ($script:initialCount -eq 3 -and $script:singleSelection -eq 'Codex') 'graphical dropdown and cancel'
# Exercise the exact curl pipeline, canceling either UI before installation.
$script:canceled = $false
function Read-Host { $script:canceled = $true; return 'q' }
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 200
$timer.Add_Tick({
    foreach ($dialog in @([Windows.Forms.Application]::OpenForms)) {
        if ($dialog.Text -eq 'Cutlane Agent setup') {
            $script:canceled = $true
            $dialog.CancelButton.PerformClick()
        }
    }
})
$timer.Start()
try { curl.exe -fsSL $uri | Out-String | Invoke-Expression }
finally { $timer.Stop(); $timer.Dispose() }
Assert-Setup ($script:canceled -and !(Test-Path $env:LOCALAPPDATA)) 'one-line interactive bootstrap'
$answers = New-Object System.Collections.Queue
function Read-Host { return $answers.Dequeue() }
$answers.Enqueue('1,2')
$answers.Enqueue('n')
& $setup -Console
Assert-Setup (!(Test-Path $env:LOCALAPPDATA)) 'decline without downloads or writes'

if ($PSVersionTable.PSVersion.Major -eq 5) {
    # Hide system Node, including the Program Files fallback.
    $env:PATH = "$root;$env:SystemRoot\System32;$env:SystemRoot"
    $env:ProgramFiles = "$root\Program Files"
    $missingNode = & $setup -CheckOnly
    Assert-Setup ('Node.js 24+' -in $missingNode.Missing) 'missing Node'
}
$answers.Enqueue('a')
$answers.Enqueue('yes')
& $setup -Console
$after = & $setup -CheckOnly
Assert-Setup (!$after.Missing.Count) 'all dependencies present'
if ($PSVersionTable.PSVersion.Major -eq 5) {
    Assert-Setup ($after.Node.StartsWith($env:LOCALAPPDATA)) 'verified private Node executable'
} else {
    Assert-Setup ($after.Node -eq $check.Node) 'reuse preinstalled Node'
}

$claude = "$env:CLAUDE_CONFIG_DIR\skills\cutlane\SKILL.md"
$codex = "$env:USERPROFILE\.agents\skills\cutlane\SKILL.md"
$open = "$env:XDG_CONFIG_HOME\opencode\skills\cutlane\SKILL.md"
foreach ($file in $claude,$codex,$open) { Assert-Setup (Test-Path -LiteralPath $file) $file }
Assert-Setup (!(Test-Path "$env:USERPROFILE\.gemini")) 'no unselected destinations'
$skill = [IO.File]::ReadAllText($codex)
Assert-Setup ($skill.StartsWith('---') -and !$skill.Contains('scripts/cutlane-ai-cli.mjs') -and $skill.Contains('& $node $cli --launch-desktop $editor')) 'skill uses installed paths'
$snippet = [regex]::Match($skill,'(?s)```powershell\s+(.*?)```').Groups[1].Value
. ([scriptblock]::Create($snippet))
$tools = & $node $cli --list-tools | Out-String | ConvertFrom-Json
Assert-Setup ($tools.tools.Count -ge 63 -and (Test-Path $editor) -and (Test-Path $probe)) 'run installed skill example from another directory'
[IO.File]::WriteAllText($claude, 'custom content')
& $setup -Agents claude,codex -Yes
$backups = @(Get-ChildItem -Path "$claude.*.bak")
Assert-Setup ($backups.Count -eq 1 -and [IO.File]::ReadAllText($backups[0].FullName) -eq 'custom content') 'back up changed skill'
Assert-Setup (!(Get-ChildItem -Path "$codex.*.bak")) 'unchanged skill stays untouched'
$answers.Enqueue('yes')
$answers.Enqueue('no')
& $setup -Agents copilot
Assert-Setup ($answers.Count -eq 0 -and (Test-Path "$env:USERPROFILE\.copilot\skills\cutlane\SKILL.md")) 'install only the skill after declining optional client'
if ($PSVersionTable.PSVersion.Major -gt 5) {
    # Download the real Microsoft bootstrapper, stopping before the system installer runs.
    $webTest = $source.Replace('$web = Get-WebViewVersion', '$web = $null').Replace('    $setup = Start-Process -FilePath $bootstrapper', '    return "Microsoft signature verified" #')
    $result = & ([scriptblock]::Create($webTest)) -Agents detected -Yes
    Assert-Setup ($result -eq 'Microsoft signature verified') 'missing WebView2 download and signature check'
}
Remove-Item -LiteralPath $probe
$damaged = & $setup -CheckOnly
Assert-Setup ('FFprobe' -in $damaged.Missing) 'missing packaged tool detected'
& $setup -Agents detected -Yes
Assert-Setup (Test-Path -LiteralPath $probe) 'repair damaged installation'
