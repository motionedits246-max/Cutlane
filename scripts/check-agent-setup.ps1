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
Assert-Setup ($source -notmatch 'Windows\.Forms|MessageBox|ShowDialog') 'setup contains no window controls'
# The Actions runner redirects standard I/O. Launch a fresh console for the real
# terminal renderer and replace only keyboard input with a deterministic sequence.
$testFile = "$root\exercise.ps1"
$testConsole = @'
$ErrorActionPreference = 'Stop'
try {
    $logFile = Join-Path $PSScriptRoot 'result.txt'
    $source = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'bootstrap.ps1'))
    $source = $source.Replace('![Console]::KeyAvailable', '($ui.Tick -lt 2)').Replace('[Console]::ReadKey($true).Key.ToString()', 'Get-TestKey')
    $script:frames = @()
    function Get-TestKey {
        if (!$script:frames.Count) {
            if ((Format-PackageProgress 0) -notmatch ' 0%' -or
                (Format-PackageProgress ($packageBytes / 2)) -notmatch ' 50%' -or
                (Format-PackageProgress $packageBytes) -notmatch ' 100%') { throw 'Incorrect progress meter.' }
            $long = @{ Title='Test'; Path='test.exe'; Dir=('C:\' + ('Projects\' * 14) + 'skills\cutlane') }
            $lines = @(Get-ReviewLines @($long))
            if ($lines[0] -ne 'DOWNLOADS' -or !($lines -join '').Contains($long.Dir) -or
                ($lines | Where-Object { $_.Length -gt $ui.Width - 4 })) { throw 'Review clipped a long folder.' }
        }
        $checked = @($clients | Where-Object { $_.Checked } | ForEach-Object { $_.Id }) -join ','
        $script:frames += "$($ui.Page) $($ui.Theme) $($ui.Motion) $($ui.Tick) $checked $($ui.Note)"
        return $script:keys.Dequeue()
    }
    function Read-Host { throw 'The interactive console unexpectedly fell back to numbered prompts.' }
    $before = @([Console]::CursorVisible,[Console]::ForegroundColor,[Console]::BackgroundColor) -join ','
    $script:keys = New-Object System.Collections.Queue
    foreach ($key in 'C','Enter','DownArrow','Spacebar','T','M','Enter','PageDown','Escape','A','Enter','N') {
        $script:keys.Enqueue($key)
    }
    $source | Out-String | Invoke-Expression
    $after = @([Console]::CursorVisible,[Console]::ForegroundColor,[Console]::BackgroundColor) -join ','
    if ($script:keys.Count -or $before -ne $after) { throw 'Console state or key mismatch.' }
    if (Test-Path "$env:LOCALAPPDATA\Programs\Cutlane-Agent") { throw 'Cancel wrote files.' }
    if ($script:frames[0] -notmatch 'Agents Ocean True 2 claude,codex,opencode' -or
        $script:frames[2] -notmatch 'Select at least one' -or
        $script:frames[7] -notmatch 'Review Orchid False 2 codex ' -or
        $script:frames[-1] -notmatch 'Review Orchid False 2 claude,codex,opencode') {
        throw "Unexpected panel history $script:frames"
    }
    foreach ($key in 'T','UpArrow','DownArrow','Enter','Y') { $script:keys.Enqueue($key) }
    & ([scriptblock]::Create($source)) -Theme Amber -NoAnimation
    if ($script:keys.Count -or $script:frames[-1] -notmatch 'Review Paper False 0 claude,codex,opencode') {
        throw "Unexpected second run $script:frames"
    }
    [IO.File]::WriteAllText($logFile, 'ok')
} catch {
    [IO.File]::WriteAllText($logFile, "$_`n$($_.ScriptStackTrace)`n$script:frames")
    exit 1
}
'@
[IO.File]::WriteAllText($testFile, $testConsole)
[IO.File]::WriteAllText("$root\bootstrap.ps1", $source)
function Read-Host { $script:canceled = $true; return 'q' }
$script:canceled = $false
curl.exe -fsSL $uri | Out-String | Invoke-Expression
Assert-Setup ($script:canceled -and !(Test-Path $env:LOCALAPPDATA)) 'one-line bootstrap with redirected input'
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
$exe = (Get-Process -Id $PID).Path
$process = Start-Process -FilePath $exe -ArgumentList ('-NoProfile -File "{0}"' -f $testFile) -WindowStyle Hidden -PassThru
if (!$process.WaitForExit(150000)) { $process.Kill(); throw 'Terminal test timed out.' }
$result = [IO.File]::ReadAllText("$root\result.txt")
if ($result -ne 'ok') { throw $result }
Assert-Setup $true 'terminal renderer, arrows, validation, themes, motion, wrapped paths, byte progress, cancel, cleanup and install'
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
Assert-Setup ($skill.StartsWith('---') -and $skill.Contains('& $node $cli --launch-desktop $editor')) 'skill uses installed paths'
$bundled = Join-Path $after.Directory '.agents\skills\cutlane\SKILL.md'
foreach ($file in $claude,$codex,$open) {
    Assert-Setup ((Get-FileHash -LiteralPath $file).Hash -eq (Get-FileHash -LiteralPath $bundled).Hash) 'installed skill matches the bundle byte for byte'
}
$checkout = [IO.File]::ReadAllText((Resolve-Path '.agents\skills\cutlane\SKILL.md').Path)
Assert-Setup ($skill.Replace("`r`n","`n") -ceq $checkout.Replace("`r`n","`n")) 'no skill drift between source and packaged Windows agent'
$snippet = [regex]::Match($skill,'(?s)```powershell\s+(.*?)```').Groups[1].Value
. ([scriptblock]::Create($snippet))
Assert-Setup ($node -eq $after.Node -and $cutlane -eq $after.Directory) 'active runtime resolves the verified Node and installed build'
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
