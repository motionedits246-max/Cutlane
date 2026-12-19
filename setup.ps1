# Cutlane Agent for Windows x64. Compatible with Windows PowerShell 5.1 and PowerShell 7.
# Run with -CheckOnly for a local inventory, or -Console for a text picker.
# Keep parameter validation and helper functions out of the caller when piped to Invoke-Expression.
& {
[CmdletBinding()]
param(
    [ValidateSet('claude','codex','opencode','copilot','gemini','detected')]
    [string[]]$Agents,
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
$nodeVersion = '24.24.0'
$nodeUrl = "https://nodejs.org/dist/v$nodeVersion/win-x64/node.exe"
$nodeHash = '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
$privateNode = Join-Path $base "node-v$nodeVersion\node.exe"
$webUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703'
$skillSource = '.agents\skills\cutlane'
$utf8 = New-Object System.Text.UTF8Encoding($false)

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
    Write-Host "Downloading $Uri"
    if (Get-Command curl.exe -CommandType Application -ErrorAction SilentlyContinue) {
        & curl.exe -q --fail --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --output $File $Uri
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
    if ($graphical) {
        return [Windows.Forms.MessageBox]::Show($Question,'Cutlane Agent setup','YesNo','Question','Button2') -eq 'Yes'
    }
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

function Select-WindowAgents {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $form = New-Object Windows.Forms.Form
    try {
        $form.Text = 'Cutlane Agent setup'
        $form.StartPosition = 'CenterScreen'
        $form.FormBorderStyle = 'FixedDialog'
        $form.MaximizeBox = $false
        $form.MinimizeBox = $false
        $form.Font = New-Object Drawing.Font('Segoe UI', 10)
        $form.ClientSize = New-Object Drawing.Size(520, 405)
        $form.AutoScaleMode = 'Dpi'
        function Add-Control($Type, $Text, $X, $Y, $Width, $Height) {
            $control = New-Object "Windows.Forms.$Type"
            $control.SetBounds($X,$Y,$Width,$Height)
            $control.Text = $Text
            $form.Controls.Add($control)
            return $control
        }
        $null = Add-Control Label "Found $($found.Count) of $($clients.Count) supported agent CLIs on this PC." 20 18 485 26
        $picker = Add-Control ComboBox '' 20 51 480 30
        $picker.DropDownStyle = 'DropDownList'
        if ($found.Count) { [void]$picker.Items.Add("All detected ($($found.Count))") }
        foreach ($client in $clients) { [void]$picker.Items.Add("$($client.Title) - $($client.State)") }
        [void]$picker.Items.Add('Custom selection')
        $checks = Add-Control CheckedListBox '' 20 92 480 135
        $checks.CheckOnClick = $true
        foreach ($client in $clients) { [void]$checks.Items.Add($client.Title) }
        $picker.Add_SelectedIndexChanged({
            if ($picker.SelectedIndex -eq $picker.Items.Count - 1) { return }
            $index = $picker.SelectedIndex - [int]($found.Count -gt 0)
            for ($i=0; $i -lt $clients.Count; $i++) {
                $checks.SetItemChecked($i, (($index -lt 0 -and [bool]$clients[$i].Path) -or $i -eq $index))
            }
        })
        $picker.SelectedIndex = if ($found.Count) { 0 } else { $picker.Items.Count - 1 }
        $checks.Add_ItemCheck({ if ($checks.Focused) { $picker.SelectedIndex = $picker.Items.Count - 1 } })
        $null = Add-Control Label "Missing or outdated: $missingText" 20 232 480 52
        $null = Add-Control Label 'Next, review downloads and skill folders. You can also select a skill folder for a CLI that is not installed yet.' 20 287 480 53
        $ok = Add-Control Button 'Next' 285 350 102 35
        $ok.Add_Click({ if ($checks.CheckedIndices.Count) { $form.DialogResult = 'OK' } else {
            [void][Windows.Forms.MessageBox]::Show('Select at least one skill destination.')
        } })
        $cancel = Add-Control Button 'Cancel' 398 350 102 35
        $cancel.DialogResult = 'Cancel'
        $form.AcceptButton = $ok
        $form.CancelButton = $cancel
        if ($form.ShowDialog() -eq 'OK') { foreach ($i in $checks.CheckedIndices) { $clients[$i] } }
    } finally { $form.Dispose() }
}
function Test-PackageFile($Relative, $Manifest) {
    $path = Join-Path $app $Relative
    if (!(Test-Path -LiteralPath $path -PathType Leaf) -or !$Manifest.$Relative) { return $false }
    return (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -eq $Manifest.$Relative
}

function Test-AgentTools($Directory, $Node) {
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
foreach ($client in $clients) {
    $client.Path = Find-Program $client.Id @('exe','cmd','bat','ps1')
    $client.State = if ($client.Path) { 'detected' } else { 'not detected' }
}
$found = @($clients | Where-Object { $_.Path })
Write-Host "Cutlane Agent | Windows x64 | $($found.Count) of $($clients.Count) supported CLIs detected" -ForegroundColor Cyan
foreach ($client in $clients) {
    Write-Host ('  {0,-20} {1,-14} {2}' -f $client.Title, $client.State, $client.Path)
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
    Write-Host ('  {0,-20} {1}' -f $name, $state)
}
$needsPackage = $missing.Count -gt 0
if (!$node) { $missing += 'Node.js 24+' }
if (!$web) { $missing += 'WebView2' }
$nodeState = if ($node) { "$node ($nodePath)" } else { 'missing or incompatible' }
$webState = if ($web) { $web } else { 'missing' }
Write-Host "  Node.js 24+          $nodeState"
Write-Host "  WebView2             $webState"
$missingText = if ($missing.Count) { $missing -join ', ' } else { 'none' }
if ($CheckOnly) {
    if (!$needsPackage -and $node) { Test-AgentTools $app $nodePath }
    return [pscustomobject]@{ Detected=@($found | ForEach-Object { $_.Id }); Missing=$missing; Directory=$app; Node=$nodePath; WebView2=$web }
}

$graphical = $false
if ($Agents) {
    $selected = @($clients | Where-Object { $_.Id -in $Agents -or ('detected' -in $Agents -and $_.Path) })
    if (!$selected.Count) { throw 'No matching CLIs found. Rerun without -Agents to choose a skill folder.' }
} elseif (!$Console -and [Environment]::UserInteractive) {
    try { $selected = @(Select-WindowAgents); $graphical = $true }
    catch { Write-Warning "Window unavailable. Opening console picker. $_" }
}
if (!$Agents -and !$graphical) { $selected = @(Select-ConsoleAgents) }
if (!$selected.Count) { Write-Host 'Setup canceled.'; return }

$plan = @("Install in $app", '', 'Skill folders:')
foreach ($target in $selected) { $plan += "$($target.Title)  $($target.Dir)" }
$plan += 'Changed skill files will be backed up. Other agents may read shared folders.'
if (!$node) { $plan += "Download private Node.js $nodeVersion for Cutlane from nodejs.org." }
if ($needsPackage) { $plan += 'Download Cutlane, renderer, CLI, skill, FFmpeg and FFprobe from GitHub (84 MiB).' }
if (!$web) { $plan += 'Download and run the Microsoft WebView2 installer for the live editor.' }
if (!(Confirm-Setup (($plan + '' + 'Continue with these changes?') -join "`r`n"))) {
    Write-Host 'Setup canceled. No changes made.'
    return
}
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
    Install-AgentSkills
    foreach ($target in $selected) { Offer-AgentClient $target }
    Write-Host 'Ready. Restart the selected agent and ask it to use Cutlane to edit a local video.' -ForegroundColor Green
    Write-Host ('& "{0}" "{1}\cutlane-ai-cli.mjs" --list-tools' -f $nodePath,$app)
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
}
} @args
