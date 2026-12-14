<#
.SYNOPSIS
  Gives THIS terminal its own gcloud and Firebase CLI logins and its own default project.
  Nothing global is changed: close the terminal (or run Exit-ProjectProfile) and you are back to normal.

.DESCRIPTION
  Why: gcloud and the Firebase CLI keep ONE global login and one default project. With several Google accounts or
  projects (for example LinkedLoom and another product) a command can silently run against the wrong account or
  project. A profile keeps each project's logins in its own folder, so a terminal can only see its own project.

  Logins live in  $HOME\.cli-profiles\<name>\  (outside the repo, so tokens can never be committed).

.EXAMPLE
  . .\scripts\use-project.ps1                       # note the leading dot and space; profile "linkedloom"
  . .\scripts\use-project.ps1 -Name other -Project other-project-id   # a second project in another terminal

.NOTES
  First time in a profile you sign in once (the browser opens):
      gcloud auth login
      gcloud auth application-default login      # only needed for scripts that use Google credentials
      firebase login
  Sign in with the Google account that owns the project. After that this profile remembers it.
#>
param(
    [string]$Name = "linkedloom",
    [string]$Project
)

if (-not $Project) {
    $rc = Join-Path $PSScriptRoot "..\functions\.firebaserc"
    if (Test-Path $rc) { $Project = (Get-Content $rc -Raw | ConvertFrom-Json).projects.default }
    if (-not $Project) { $Project = $Name }
}

$base = Join-Path $HOME ".cli-profiles\$Name"
New-Item -ItemType Directory -Force -Path (Join-Path $base "gcloud"), (Join-Path $base "config") | Out-Null

$env:CLOUDSDK_CONFIG       = Join-Path $base "gcloud"   # gcloud logins, settings and application-default credentials
$env:XDG_CONFIG_HOME       = Join-Path $base "config"   # Firebase CLI login (stored by its configstore)
$env:CLOUDSDK_CORE_PROJECT = $Project                   # gcloud default project for this terminal

# Show the profile name in the prompt so it is obvious which project this terminal belongs to.
if (-not $global:LLProfileOrigPrompt) { $global:LLProfileOrigPrompt = (Get-Command prompt).ScriptBlock }
$global:LLProfileName = $Name
function global:prompt { "[$global:LLProfileName] " + (& $global:LLProfileOrigPrompt) }

function global:Exit-ProjectProfile {
    Remove-Item Env:CLOUDSDK_CONFIG, Env:XDG_CONFIG_HOME, Env:CLOUDSDK_CORE_PROJECT -ErrorAction SilentlyContinue
    if ($global:LLProfileOrigPrompt) {
        Set-Item -Path function:prompt -Value $global:LLProfileOrigPrompt
        Remove-Variable LLProfileOrigPrompt, LLProfileName -Scope Global -ErrorAction SilentlyContinue
    }
    Write-Host "Left the profile: this terminal uses your normal global gcloud and Firebase settings again."
}

# Say what is (not) signed in inside THIS profile. Only reports yes/no, never account names.
$gcloudIn = @(gcloud auth list --format="value(account)" 2>$null).Count -gt 0
$firebaseIn = (firebase login:list 2>&1 | Out-String) -match "@"
Write-Host ""
Write-Host "Profile '$Name' is active in this terminal only. Default project: $Project" -ForegroundColor Green
Write-Host ("  gcloud   : " + $(if ($gcloudIn) { "signed in" } else { "not signed in yet  ->  gcloud auth login   (then: gcloud auth application-default login)" }))
Write-Host ("  firebase : " + $(if ($firebaseIn) { "signed in" } else { "not signed in yet  ->  firebase login" }))
Write-Host "  leave it : Exit-ProjectProfile   (or just close this terminal)"
Write-Host ""
