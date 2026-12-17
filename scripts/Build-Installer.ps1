[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Payload,
    [Parameter(Mandatory)] [string] $Output
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$source = Join-Path $repo 'src-tauri/installer'
$Payload = (Resolve-Path -LiteralPath $Payload).Path
$Output = [System.IO.Path]::GetFullPath($Output)
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'Visual Studio C++ build tools are required to build the installer launcher.' }

$build = Join-Path ([System.IO.Path]::GetTempPath()) ('cutlane-setup-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $build | Out-Null
try {
    foreach ($file in @('launcher.cpp', 'launcher.rc', 'launcher.manifest', 'cover.jpg', 'tip-keyframes.jpg', 'tip-cutout.jpg', 'tip-xml.jpg', 'tip-color.jpg')) {
        Copy-Item -LiteralPath (Join-Path $source $file) -Destination $build
    }
    Copy-Item -LiteralPath (Join-Path $repo 'src-tauri/icons/icon.ico') -Destination $build
    Copy-Item -LiteralPath $Payload -Destination (Join-Path $build 'payload.exe')
    @"
@echo off
call "$vs\Common7\Tools\VsDevCmd.bat" -no_logo -arch=x64 -host_arch=x64
if errorlevel 1 exit /b 1
rc.exe /nologo /fo launcher.res launcher.rc
if errorlevel 1 exit /b 1
cl.exe /nologo /O2 /MT /W4 /EHsc /utf-8 /std:c++20 /DUNICODE /D_UNICODE launcher.cpp launcher.res /link /SUBSYSTEM:WINDOWS /MANIFEST:NO /OUT:Cutlane-Setup.exe user32.lib gdi32.lib gdiplus.lib ole32.lib shell32.lib shlwapi.lib comctl32.lib advapi32.lib uuid.lib
exit /b %errorlevel%
"@ | Set-Content -LiteralPath (Join-Path $build 'build.cmd') -Encoding ascii
    Push-Location $build
    try {
        & cmd.exe /d /c build.cmd
        if ($LASTEXITCODE -ne 0) { throw 'Could not build the Cutlane setup launcher.' }
        Copy-Item -LiteralPath './Cutlane-Setup.exe' -Destination $Output
    } finally {
        Pop-Location
    }
} finally {
    Remove-Item -LiteralPath $build -Recurse -Force
}
