# Cutlane Agent for Windows x64. Compatible with Windows PowerShell 5.1 and PowerShell 7.
# Run with -CheckOnly for a local inventory, or -Console for a text picker.
# Keep parameter validation and helper functions out of the caller when piped to Invoke-Expression.
& {
[CmdletBinding()]
param(
    [ValidateSet('claude','codex','opencode','copilot','gemini','detected')]
    [string[]]$Agents,
    [ValidateSet('Ocean','Orchid','Amber','Paper')]
    [string]$Theme='Ocean',
    [switch]$NoAnimation,
    [switch]$Console,
    [switch]$CheckOnly,
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
if ($env:OS -ne 'Windows_NT' -or $arch -ne 'AMD64' -or $PSVersionTable.PSVersion -lt [version]'5.1') {
    throw 'Cutlane Agent requires Windows x64 and PowerShell 5.1 or newer.'
}
if ($Yes -and !$Agents) { throw 'Specify -Agents with -Yes, for example -Agents detected.' }

$base = Join-Path $env:LOCALAPPDATA 'Programs\Cutlane-Agent'
$build = '423e5a27'
$app = Join-Path $base $build
$packageUrl = "https://github.com/motionedits246-max/Cutlane/releases/download/agent-windows-$build/Cutlane-Agent-Windows-x64.zip"
$packageHash = '47f723a033f7eba037b725685fce2adb2533168d54cb60eb664d9af3f555b649'
$packageBytes = 88167264
$nodeVersion = '24.24.0'
$nodeUrl = "https://nodejs.org/dist/v$nodeVersion/win-x64/node.exe"
$nodeHash = '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
$privateNode = Join-Path $base "node-v$nodeVersion\node.exe"
$webUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703'
$skillSource = '.agents\skills\cutlane'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ConsoleColor works in the classic Windows host. VT-capable terminals get the RGB palette.
$themes = [ordered]@{
    Ocean  = @('Black','White','Gray','Cyan','Green','Yellow', '0B1626','F0F6FF','A5BCD4','51D8FF','65E7B0','FFCD7F')
    Orchid = @('Black','White','Gray','Magenta','Cyan','Yellow', '1E132D','FFF3FF','C5B1DE','E3A6FF','83E7E1','FFD08A')
    Amber  = @('Black','White','Gray','Yellow','Green','Cyan', '211911','FFF3DD','D9BDA7','FFB64D','A7E792','8DE6FF')
    Paper  = @('White','Black','DarkGray','DarkBlue','DarkGreen','DarkRed', 'F3F6FB','15273B','495C71','1848A4','08744F','A3400D')
}
$ui = @{ Theme=$Theme; Motion=!$NoAnimation; Active=$false; Tick=0; Index=0; Offset=0; Page='Agents'; Note='' }
function Test-Terminal {
    try {
        return $Host.Name -eq 'ConsoleHost' -and ![Console]::IsInputRedirected -and
            ![Console]::IsOutputRedirected -and [Console]::WindowWidth -ge 62 -and
            [Console]::WindowHeight -ge 20 -and $null -ne [Console]::KeyAvailable
    } catch { return $false }
}

function Set-Palette {
    $colors = $themes[$ui.Theme]
    $ui.Colors = $colors
    $ui.Rgb = @()
    foreach ($hex in $colors[6..11]) {
        $n = [convert]::ToInt32($hex,16)
        $ui.Rgb += ('{0};{1};{2}' -f ($n -shr 16), (($n -shr 8) -band 255), ($n -band 255))
    }
}

function Write-PanelRow($Row, $Text, $Ink=1, $Fill=0) {
    $width = $ui.Width
    if ([Console]::WindowWidth -le $width -or [Console]::WindowHeight -lt 19) {
        throw [IO.IOException]::new('Terminal resized.')
    }
    if ($Text.Length -gt $width-4) { $Text = $Text.Substring(0,$width-7) + '...' }
    $line = ('  ' + $Text).PadRight($width)
    [Console]::SetCursorPosition($ui.Left, ($ui.Top + $Row))
    if ($ui.Vt) {
        $esc = [char]27
        [Console]::Write(('{0}[38;2;{1};48;2;{2}m{3}{0}[0m' -f $esc,$ui.Rgb[$Ink],$ui.Rgb[$Fill],$line))
    } else {
        [Console]::ForegroundColor = $ui.Colors[$Ink]
        [Console]::BackgroundColor = $ui.Colors[$Fill]
        [Console]::Write($line)
    }
}

function Show-Timeline {
    $length = $ui.Width - 4
    $position = if ($ui.Motion) { $ui.Tick % $length } else { [int]($length / 3) }
    $rail = ('=' * $position) + '|>' + ('-' * ($length - $position))
    $rail = $rail.Substring(0,$length)
    Write-PanelRow 1 $rail 3
}

function Write-SetupHeading($Title) {
    $banner = "  //  CUTLANE   $Title    "
    if ($ui.Active) {
        Write-Host $banner -ForegroundColor $ui.Colors[0] -BackgroundColor $ui.Colors[3]
    } else { Write-Host $banner -ForegroundColor Cyan }
}

function Get-InstallPlan($Targets) {
    'DOWNLOADS'
    if (!$node) { "Private Node.js $nodeVersion from nodejs.org" }
    if ($needsPackage) { 'Cutlane with FFmpeg, FFprobe and skill (GitHub, 84 MiB)' }
    if (!$web) { 'Download and run the Microsoft WebView2 Runtime installer' }
    if ($node -and !$needsPackage -and $web) { 'None required. Existing tools will be checked.' }
    'APP FOLDER'
    $app
    'SKILL FOLDERS'
    foreach ($target in $Targets) { "$($target.Title)  $($target.Dir)" }
    'Changed skill files are backed up. Other agents can read shared folders.'
    if ($Targets | Where-Object { !$_.Path }) { 'Missing agent clients require separate approval.' }
}

function Get-ReviewLines($Targets) {
    $limit = $ui.Width - 4
    foreach ($item in (Get-InstallPlan $Targets)) {
        $rest = $item
        while ($rest.Length -gt $limit) {
            $rest.Substring(0,$limit)
            $rest = $rest.Substring($limit)
        }
        $rest
    }
}

function Show-SetupPanel {
    $chosen = @($clients | Where-Object { $_.Checked })
    $label = "T  $($ui.Theme)   M  " + $(if ($ui.Motion) { 'Motion on' } else { 'Motion off' })
    $brand = '//  CUTLANE    AGENT SETUP'
    Write-PanelRow 0 ($brand.PadRight($ui.Width - 4 - $label.Length) + $label) 0 3
    Show-Timeline
    if ($ui.Page -eq 'Agents') {
        Write-PanelRow 2 '01   Choose agents       02   Review       03   Install' 3
        Write-PanelRow 3 ''
        Write-PanelRow 4 "$($found.Count) detected  /  $($clients.Count) supported       $($chosen.Count) selected"
        for ($i=0; $i -lt $clients.Count; $i++) {
            $client = $clients[$i]
            $mark = if ($client.Checked) { '[x]' } else { '[ ]' }
            $line = '{0}  {1}  {2,-22} {3}' -f ($i+1),$mark,$client.Title,$client.State
            if ($i -eq $ui.Index) { Write-PanelRow (5+$i) ("> $line") 0 3 }
            elseif ($client.Path) { Write-PanelRow (5+$i) ("  $line") 4 }
            else { Write-PanelRow (5+$i) ("  $line") 2 }
        }
        Write-PanelRow 10 ''
        $detail = $clients[$ui.Index].Path
        if (!$detail) { $detail = 'Skill only. Client installation is optional.' }
        Write-PanelRow 11 $detail 2
        Write-PanelRow 12 ''
        $packageState = if ($needsPackage) { 'Download 84 MiB' } else { 'Ready' }
        $nodeStatus = if ($node) { $node } else { 'Download' }
        $webStatus = if ($web) { 'Ready' } else { 'Download' }
        Write-PanelRow 13 "Cutlane   $packageState       Node.js   $nodeStatus" 1
        Write-PanelRow 14 "WebView2  $webStatus" 1
        Write-PanelRow 15 $ui.Note 5
        Write-PanelRow 16 'Up/Down  Move    Space  Toggle    A  Detected    C  Clear' 2
        Write-PanelRow 17 'Enter  Review      T  Theme      M  Motion      Esc  Quit' 3
    } else {
        Write-PanelRow 2 '02   Review changes      /      03   Install' 3
        $lines = @(Get-ReviewLines $chosen)
        $last = [Math]::Max(0,($lines.Count-12))
        $ui.Offset = [Math]::Max(0,[Math]::Min($last,[int]$ui.Offset))
        for ($i=0; $i -lt 12; $i++) {
            $line = if (($ui.Offset+$i) -lt $lines.Count) { $lines[$ui.Offset+$i] } else { '' }
            $ink = if ($line -in 'APP FOLDER','SKILL FOLDERS','DOWNLOADS') { 4 } else { 1 }
            Write-PanelRow (3+$i) $line $ink
        }
        $scroll = if ($last) { "Up/Down  Scroll   $($ui.Offset+1)-$($ui.Offset+12) of $($lines.Count)" } else { '' }
        Write-PanelRow 15 $scroll 2
        Write-PanelRow 16 'Install these tools and skills?' 5
        Write-PanelRow 17 'Y  Install      Esc  Back      N  Cancel      T  Theme' 3
    }
}

function Read-SetupKey {
    while ($ui.Motion -and ![Console]::KeyAvailable) {
        Start-Sleep -Milliseconds 85
        $ui.Tick++
        Show-Timeline
    }
    return [Console]::ReadKey($true).Key.ToString()
}

function Invoke-SetupMenu {
    foreach ($client in $clients) { $client.Checked = [bool]$client.Path }
    $count = $clients.Count
    while ($true) {
        Show-SetupPanel
        $key = Read-SetupKey
        $ui.Note = ''
        switch ($key) {
            'T' {
                $names = @($themes.Keys)
                $ui.Theme = $names[(1 + $names.IndexOf($ui.Theme)) % $names.Count]
                Set-Palette
                continue
            }
            'M' { $ui.Motion = !$ui.Motion; continue }
            'Q' { return }
        }
        if ($ui.Page -eq 'Review') {
            switch ($key) {
                'UpArrow'   { $ui.Offset-- }
                'DownArrow' { $ui.Offset++ }
                'PageUp'    { $ui.Offset -= 12 }
                'PageDown'  { $ui.Offset += 12 }
                'Escape'    { $ui.Page = 'Agents' }
                'Backspace' { $ui.Page = 'Agents' }
                'N'         { return }
                'Y'         { return $clients | Where-Object { $_.Checked } }
            }
            continue
        }
        switch ($key) {
            'Escape'    { return }
            'UpArrow'   { $ui.Index = ($ui.Index + $count - 1) % $count }
            'DownArrow' { $ui.Index = ($ui.Index + 1) % $count }
            'Spacebar'  { $clients[$ui.Index].Checked = !$clients[$ui.Index].Checked }
            'A'         { foreach ($item in $clients) { $item.Checked = [bool]$item.Path } }
            'C'         { foreach ($item in $clients) { $item.Checked = $false } }
            'Enter' {
                if ($clients | Where-Object { $_.Checked }) { $ui.Page = 'Review'; $ui.Offset = 0 }
                else { $ui.Note = 'Select at least one agent with Space.' }
            }
        }
    }
}

function Select-TerminalAgents {
    $oldInk = [Console]::ForegroundColor
    $oldFill = [Console]::BackgroundColor
    $visible = [Console]::CursorVisible
    $ui.Width = [Math]::Min(78,[Console]::WindowWidth-2)
    $ui.Left = [Console]::WindowLeft
    $ui.Vt = [bool]$Host.UI.SupportsVirtualTerminal
    try {
        [Console]::CursorVisible = $false
        [Console]::Write(("`r`n" * 18))
        $ui.Top = [Console]::CursorTop - 18
        return Invoke-SetupMenu
    } finally {
        [Console]::ForegroundColor = $oldInk
        [Console]::BackgroundColor = $oldFill
        [Console]::CursorVisible = $visible
        # Only clear the rows reserved by setup. Keep existing terminal history.
        try {
            $clearWidth = [Math]::Min($ui.Width,[Console]::WindowWidth-1)
            for ($row=0; $row -lt 18; $row++) {
                [Console]::SetCursorPosition($ui.Left,($ui.Top + $row))
                [Console]::Write(' ' * $clearWidth)
            }
            [Console]::SetCursorPosition($ui.Left,$ui.Top)
        } catch { [Console]::WriteLine() }
    }
}

function Format-PackageProgress($Bytes) {
    $percent = [int][Math]::Floor(100 * [Math]::Min(1.0,($Bytes / $packageBytes)))
    $cells = [int][Math]::Floor($percent / 5)
    $bar = ('=' * $cells).PadRight(20,'-')
    return '[{0}] {1,3}%   {2,4:N1} / {3:N1} MiB' -f $bar,$percent,($Bytes / 1MB),($packageBytes / 1MB)
}

function Invoke-TerminalDownload($Curl, $Uri, $File) {
    # Start curl in the same terminal and show bytes actually written to the staged file.
    $options = @('-q','-fsSL','--proto','=https','--proto-redir','=https','--retry','2','-o',('"{0}"' -f $File),$Uri)
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $Curl
    $start.Arguments = $options -join ' '
    $start.UseShellExecute = $false
    $job = [Diagnostics.Process]::Start($start)
    try {
        $size = New-Object IO.FileInfo($File)
        $timer = [Diagnostics.Stopwatch]::StartNew()
        $delay = if ($ui.Motion) { 140 } else { 1000 }
        while (!$job.WaitForExit($delay)) {
            $size.Refresh()
            $bytes = if ($size.Exists) { $size.Length } else { 0 }
            $icon = if ($ui.Motion) { $ui.Tick++; '|/-\'[$ui.Tick % 4] } else { '>' }
            $status = if ($Uri -eq $packageUrl) { Format-PackageProgress $bytes }
                else { '{0,7:N1} MiB   {1,4:N0}s' -f ($bytes / 1MB),$timer.Elapsed.TotalSeconds }
            Write-Host ("`r  $icon  " + $status.PadRight(50)) -ForegroundColor $ui.Colors[3] -BackgroundColor $ui.Colors[0] -NoNewline
        }
        if ($job.ExitCode -ne 0) { throw "Download failed for $Uri (curl $($job.ExitCode))." }
        $size.Refresh()
        $saved = if ($Uri -eq $packageUrl) { Format-PackageProgress $size.Length }
            else { '{0,7:N1} MiB   saved' -f ($size.Length / 1MB) }
        Write-Host ("`r  +  " + $saved.PadRight(50)) -ForegroundColor $ui.Colors[4] -BackgroundColor $ui.Colors[0]
    } finally {
        if (!$job.HasExited) { $job.Kill(); $job.WaitForExit() }
        $job.Dispose()
    }
}

function Get-WebViewVersion {
    $client = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    foreach ($root in 'HKCU:\Software','HKLM:\Software\WOW6432Node','HKLM:\Software') {
        $version = (Get-ItemProperty -LiteralPath "$root\$client" -Name pv -ErrorAction SilentlyContinue).pv
        if ($version -match '^\d+\.\d+\.\d+\.\d+$' -and [version]$version -gt [version]'0.0.0.0') { return $version }
    }
    foreach ($root in $env:LOCALAPPDATA,${env:ProgramFiles(x86)},$env:ProgramFiles) {
        if (!$root) { continue }
        $exe = Get-Item "$root\Microsoft\EdgeWebView\Application\*\msedgewebview2.exe" -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($exe) { return $exe.Directory.Name }
    }
}

function Find-Program($Name, $Extensions) {
    # Inspect shims without invoking any AI client or reading its configuration.
    foreach ($extension in $Extensions) {
        $cmd = Get-Command "$Name.$extension" -CommandType Application,ExternalScript -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($cmd) { return $cmd.Source }
    }
    foreach ($directory in $searchDirs) {
        foreach ($extension in $Extensions) {
            $file = Join-Path $directory "$Name.$extension"
            if (Test-Path -LiteralPath $file -PathType Leaf) { return $file }
        }
    }
}

function Get-NodeVersion($Path) {
    if (!$Path -or !(Test-Path -LiteralPath $Path -PathType Leaf)) { return }
    try {
        $v = & $Path --version 2>$null
        if ($LASTEXITCODE -eq 0 -and $v -match '^v(\d+)\.\d+\.\d+$' -and [int]$Matches[1] -ge 24) { return $v }
    } catch { return }
}

function Get-VerifiedDownload($Uri, $File, $Hash) {
    $curl = Get-Command curl.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    Write-Host ("  Downloading {0} from {1}" -f (Split-Path -Leaf $File),([uri]$Uri).Host)
    if ($ui.Active -and $curl) {
        Invoke-TerminalDownload $curl.Source $Uri $File
    } elseif ($curl) {
        & curl.exe -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --output $File $Uri
        if ($LASTEXITCODE -ne 0) { throw "Download failed for $Uri (curl $LASTEXITCODE)." }
    } else {
        Invoke-WebRequest -UseBasicParsing -Uri $Uri -OutFile $File
    }
    if ($Hash -and (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash -ne $Hash) {
        throw "SHA-256 mismatch. Refusing to install $Uri."
    }
}

function Confirm-Setup($Question) {
    if ($Yes) { return $true }
    if ($ui.Active) { Write-Host '  OPTIONAL CLIENT' -ForegroundColor $ui.Colors[3] }
    return (Read-Host "$Question [y/N]") -match '^(y|yes)$'
}

function Offer-AgentClient($Target) {
    # Client software is a separate, explicit choice even after the user selects a folder.
    if ($Target.Path -or $Yes) { return }
    $name = $Target.Title
    $winget = Find-Program 'winget' @('exe')
    $npm = Find-Program 'npm' @('cmd')
    if ($Target.Package -and $winget) {
        $command = $winget
        $options = @('install','--source','winget','--exact','--id',$Target.Package,'--no-upgrade')
    } elseif ($Target.Id -eq 'gemini' -and $npm -and $nodePath -ne $privateNode) {
        $command = $npm
        $options = @('install','-g','@google/gemini-cli')
    } else {
        Write-Host "$name was not detected. See $($Target.Help)"
        if (Confirm-Setup "Open the official $name setup instructions in your browser? Your Cutlane skill is already installed.") {
            Start-Process $Target.Help
        }
        return
    }
    $request = "$name was not detected. Download and install this client as well?"
    if (!(Confirm-Setup "$request`r`n`r`n$command $options`r`n`r`nChoose No to keep just the installed Cutlane skill.")) { return }
    Write-Host "Installing $name. Follow any prompts in this terminal."
    & $command @options
    if ($LASTEXITCODE -ne 0) { Write-Warning "$name setup returned $LASTEXITCODE. See $($Target.Help)" }
    elseif (!(Find-Program $Target.Id @('exe','cmd','bat','ps1'))) {
        Write-Host "Open a new terminal and check $($Target.Id) --version."
    } else { Write-Host "$name is available." -ForegroundColor Green }
}

function Select-ConsoleAgents {
    Write-Host 'Choose one or more numbers separated by commas, A for all detected, or Q to cancel.'
    for ($i = 0; $i -lt $clients.Count; $i++) {
        Write-Host ("  {0}. {1}  ({2})" -f ($i+1), $clients[$i].Title, $clients[$i].State)
    }
    while ($true) {
        $choice = (Read-Host 'Install skill for').Trim()
        if (!$choice -or $choice -eq 'q') { return }
        if ($choice -eq 'a' -and $found.Count) { return $found }
        $numbers = $choice -split '[,\s]+'
        if (!($numbers | Where-Object { $_ -notmatch '^[1-9]$' -or [int]$_ -gt $clients.Count })) {
            return $numbers | Sort-Object -Unique | ForEach-Object { $clients[[int]$_ - 1] }
        }
        Write-Host 'Pick a listed number or Q.'
    }
}

function Test-PackageFile($Relative, $Manifest) {
    $path = Join-Path $app $Relative
    if (!(Test-Path -LiteralPath $path -PathType Leaf) -or !$Manifest.$Relative) { return $false }
    return (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -eq $Manifest.$Relative
}

function Test-AgentTools($Directory, $Node) {
    if ($ui.Active) { Write-Host '  Checking CLI tools and renderer...' }
    $cli = Join-Path $Directory 'cutlane-ai-cli.mjs'
    $catalog = & $Node $cli --list-tools | Out-String | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or !$catalog.ok) { throw "CLI self-test failed in $Directory." }
    foreach ($name in 'timeline.cut_range','color.apply_grade','timeline.set_keyframes','audio.master','desktop.remove_background','desktop.export','export.render') {
        if ($name -notin $catalog.tools.name) { throw "Tool missing from the CLI: $name." }
    }
    foreach ($tool in 'ffmpeg','ffprobe') {
        $null = & "$Directory\media-tools\$tool.exe" -version
        if ($LASTEXITCODE -ne 0) { throw "$tool did not start." }
    }
    $null = & "$Directory\cutlane-render.exe" --version
    if ($LASTEXITCODE -ne 0) { throw 'The Cutlane renderer did not start.' }
    Write-Host "Verified $($catalog.tools.Count) CLI tools, renderer, FFmpeg and FFprobe." -ForegroundColor Green
}

function Save-SkillFile($Path, $Text) {
    $directory = Split-Path -Parent $Path
    [void][IO.Directory]::CreateDirectory($directory)
    $id = [guid]::NewGuid().ToString('N')
    $temp = Join-Path $directory ".$id.tmp"
    try {
        [IO.File]::WriteAllText($temp, $Text, $utf8)
        if ([IO.File]::Exists($Path)) {
            if ([IO.File]::ReadAllText($Path) -ceq $Text) { return }
            $backup = "$Path.$id.bak"
            [IO.File]::Replace($temp, $Path, $backup)
            Write-Host "Previous copy saved to $backup"
        } else { [IO.File]::Move($temp, $Path) }
    } finally { if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) } }
}

function Install-AgentSkills {
    # Adapt the exact skill bundled in the verified release for any working directory.
    $sourceDir = Join-Path $app $skillSource
    $text = [IO.File]::ReadAllText("$sourceDir\SKILL.md")
    $yaml = [IO.File]::ReadAllText("$sourceDir\agents\openai.yaml")
    $intro = @'
Use PowerShell from the user's working directory. Set these variables in every new shell. No checkout, global Node, or PATH changes are needed.

```powershell
$node = '__NODE__'
$cutlane = '__APP__'
$cli = Join-Path $cutlane 'cutlane-ai-cli.mjs'
$editor = Join-Path $cutlane 'cutlane.exe'
$probe = Join-Path $cutlane 'media-tools\ffprobe.exe'
```
'@
    $intro = $intro.Replace('__NODE__', $nodePath.Replace("'","''")).Replace('__APP__', $app.Replace("'","''"))
    $start = $text.IndexOf('Use Node 24 from the Cutlane checkout.')
    $end = $text.IndexOf('## Inspect before editing')
    if ($start -lt 0 -or $end -le $start) { throw 'Unexpected skill template in the package.' }
    $text = $text.Substring(0, $start) + $intro + "`n`n" + $text.Substring($end)
    $text = $text -replace '(?m)^Use the Windows build from this branch[^\r\n]*', 'Use the variables above, a saved working copy and a fresh local session directory. The live editor requires Microsoft WebView2.'
    $text = $text -replace '(?m)^\$cli = "\.\\cutlane-ai-cli\.mjs"\r?\n', ''
    $text = $text.Replace('node $cli --','& $node $cli --').Replace('node scripts/cutlane-ai-cli.mjs','& $node $cli')
    $text = $text.Replace('--launch-desktop .\cutlane.exe','--launch-desktop $editor')
    $text = $text.Replace('`ffprobe -v','`& $probe -v').Replace('outside the checkout','across directories')
    foreach ($target in $selected) {
        Save-SkillFile "$($target.Dir)\SKILL.md" $text
        if ($target.Id -eq 'codex') { Save-SkillFile "$($target.Dir)\agents\openai.yaml" $yaml }
        Write-Host "Installed for $($target.Title) in $($target.Dir)" -ForegroundColor Green
    }
}

$searchDirs = @(
    "$env:USERPROFILE\.local\bin", "$env:USERPROFILE\.opencode\bin", "$env:USERPROFILE\.bun\bin",
    "$env:USERPROFILE\scoop\shims", "$env:APPDATA\npm", "$env:LOCALAPPDATA\Microsoft\WinGet\Links",
    "$env:LOCALAPPDATA\pnpm", "$env:ProgramFiles\nodejs"
)
$claudeHome = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { "$env:USERPROFILE\.claude" }
$configHome = if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { "$env:USERPROFILE\.config" }
$clients = @(
    @{ Id='claude'; Title='Claude Code'; Dir="$claudeHome\skills\cutlane"
       Package='Anthropic.ClaudeCode'; Help='https://code.claude.com/docs/en/setup' }
    @{ Id='codex'; Title='Codex'; Dir="$env:USERPROFILE\.agents\skills\cutlane"
       Package='OpenAI.Codex'; Help='https://developers.openai.com/codex/cli/' }
    @{ Id='opencode'; Title='OpenCode'; Dir="$configHome\opencode\skills\cutlane"
       Package='Anomaly.OpenCode'; Help='https://opencode.ai/docs/' }
    @{ Id='copilot'; Title='GitHub Copilot CLI'; Dir="$env:USERPROFILE\.copilot\skills\cutlane"
       Package='GitHub.Copilot'; Help='https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli' }
    @{ Id='gemini'; Title='Gemini CLI'; Dir="$env:USERPROFILE\.gemini\skills\cutlane"
       Help='https://geminicli.com/docs/get-started/installation/' }
)
$ui.Active = !$Console -and !$CheckOnly -and !$Agents -and (Test-Terminal)
Set-Palette
if ($ui.Active) { Write-SetupHeading '01   Checking this PC' }
foreach ($client in $clients) {
    $client.Path = Find-Program $client.Id @('exe','cmd','bat','ps1')
    $client.State = if ($client.Path) { 'detected' } else { 'not detected' }
}
$found = @($clients | Where-Object { $_.Path })
if (!$ui.Active) {
    Write-Host "Cutlane Agent | Windows x64 | $($found.Count) of $($clients.Count) supported CLIs detected" -ForegroundColor Cyan
    foreach ($client in $clients) {
        Write-Host ('  {0,-20} {1,-14} {2}' -f $client.Title, $client.State, $client.Path)
    }
}

$nodePath = Find-Program 'node' @('exe')
$node = Get-NodeVersion $nodePath
if (!$node -and (Test-Path -LiteralPath $privateNode -PathType Leaf) -and (Get-FileHash -LiteralPath $privateNode).Hash -eq $nodeHash) {
    $nodePath = $privateNode
    $node = Get-NodeVersion $nodePath
}
$web = Get-WebViewVersion
$required = [ordered]@{
    'Editor'='cutlane.exe'; 'Renderer'='cutlane-render.exe'; 'Agent CLI'='cutlane-ai-cli.mjs'
    'FFmpeg'='media-tools\ffmpeg.exe'; 'FFprobe'='media-tools\ffprobe.exe'
    'Skill'="$skillSource\SKILL.md"; 'Codex metadata'="$skillSource\agents\openai.yaml"
}
$manifest = $null
$receipt = Join-Path $app 'installed-files.json'
if (Test-Path -LiteralPath $receipt) {
    try { $manifest = [IO.File]::ReadAllText($receipt) | ConvertFrom-Json } catch { Write-Warning 'Package receipt is damaged.' }
}
$missing = @()
foreach ($name in $required.Keys) {
    $ready = Test-PackageFile $required[$name] $manifest
    $state = if ($ready) { 'ready' } else { 'needs package'; $missing += $name }
    if (!$ui.Active) { Write-Host ('  {0,-20} {1}' -f $name, $state) }
}
$needsPackage = $missing.Count -gt 0
if (!$node) { $missing += 'Node.js 24+' }
if (!$web) { $missing += 'WebView2' }
if (!$ui.Active) {
    $nodeState = if ($node) { "$node ($nodePath)" } else { 'missing or incompatible' }
    $webState = if ($web) { $web } else { 'missing' }
    Write-Host "  Node.js 24+          $nodeState"
    Write-Host "  WebView2             $webState"
}
if ($CheckOnly) {
    if (!$needsPackage -and $node) { Test-AgentTools $app $nodePath }
    return [pscustomobject]@{ Detected=@($found | ForEach-Object { $_.Id }); Missing=$missing; Directory=$app; Node=$nodePath; WebView2=$web }
}

if ($ui.Active) {
    try { $selected = @(Select-TerminalAgents) }
    catch [System.IO.IOException], [System.ArgumentOutOfRangeException] {
        Write-Warning 'Console size or input changed. Switching to numbered prompts.'
        $ui.Active = $false
    }
}
if (!$ui.Active) {
    if ($Agents) {
        $selected = @($clients | Where-Object { $_.Id -in $Agents -or ('detected' -in $Agents -and $_.Path) })
        if (!$selected.Count) { throw 'No matching CLIs found. Rerun without -Agents to choose a skill folder.' }
    } else { $selected = @(Select-ConsoleAgents) }
    if ($selected.Count) {
        $plan = @(Get-InstallPlan $selected)
        if (!(Confirm-Setup (($plan + '' + 'Continue with these changes?') -join "`r`n"))) { $selected = @() }
    }
}
if (!$selected.Count) { Write-Host 'Setup canceled. No changes made.'; return }
Write-SetupHeading '03   Installing'
Write-Host ('  Skills for ' + (($selected | ForEach-Object { $_.Title }) -join ', '))
$stage = Join-Path $base ('.setup-' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($stage)
try {
    if (!$node) {
        $download = Join-Path $stage 'node.exe'
        Get-VerifiedDownload $nodeUrl $download $nodeHash
        if (!(Get-NodeVersion $download)) { throw 'The downloaded Node.js runtime did not start.' }
        [void][IO.Directory]::CreateDirectory((Split-Path -Parent $privateNode))
        Move-Item -LiteralPath $download -Destination $privateNode -Force
        $nodePath = $privateNode
    }
    if ($needsPackage) {
        $zip = Join-Path $stage 'Cutlane.zip'
        $newApp = Join-Path $stage 'package'
        Get-VerifiedDownload $packageUrl $zip $packageHash
        Write-Host '  Package verified. Extracting editor and media tools...'
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($zip, $newApp)
        $hashes = @{}
        foreach ($relative in $required.Values) {
            $hashes[$relative] = (Get-FileHash -LiteralPath (Join-Path $newApp $relative) -Algorithm SHA256).Hash
        }
        [IO.File]::WriteAllText("$newApp\installed-files.json", ($hashes | ConvertTo-Json), $utf8)
        Test-AgentTools $newApp $nodePath
        $backup = $null
        if ([IO.Directory]::Exists($app)) {
            $backup = $app + '.backup-' + [guid]::NewGuid().ToString('N')
            [IO.Directory]::Move($app, $backup)
            Write-Host "Kept previous build in $backup"
        }
        try { [IO.Directory]::Move($newApp, $app) }
        catch {
            if ($backup) { [IO.Directory]::Move($backup, $app) }
            throw
        }
    } else { Test-AgentTools $app $nodePath }
    if (!$web) {
        $bootstrapper = Join-Path $stage 'MicrosoftEdgeWebview2Setup.exe'
        Get-VerifiedDownload $webUrl $bootstrapper $null
        $signature = Get-AuthenticodeSignature -LiteralPath $bootstrapper
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)') {
            throw 'WebView2 installer does not have a valid Microsoft signature.'
        }
        $setup = Start-Process -FilePath $bootstrapper -ArgumentList '/silent','/install' -Wait -PassThru
        $web = Get-WebViewVersion
        if (!$web) { throw "WebView2 installation failed ($($setup.ExitCode)). Install the Microsoft WebView2 Runtime and retry setup." }
    }
    Write-Host "WebView2 $web is available."
    Write-Host '  Writing skills...'
    Install-AgentSkills
    foreach ($target in $selected) { Offer-AgentClient $target }
    Write-SetupHeading 'Ready'
    Write-Host 'Restart the selected agent and ask it to use Cutlane to edit a local video.' -ForegroundColor Green
    Write-Host ('& "{0}" "{1}\cutlane-ai-cli.mjs" --list-tools' -f $nodePath,$app)
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
}
} @args
