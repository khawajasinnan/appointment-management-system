# Shared helpers for the Windows (PowerShell + Docker Desktop) scripts.
$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Import-Credentials {
    $file = Join-Path $RepoRoot 'credentials.env'
    if (-not (Test-Path $file)) {
        throw "credentials.env not found. Copy credentials.env.example to credentials.env and fill it in."
    }
    foreach ($line in Get-Content $file) {
        $trimmed = $line.Trim()
        if ($trimmed -eq '' -or $trimmed.StartsWith('#')) { continue }
        $idx = $trimmed.IndexOf('=')
        if ($idx -lt 1) { continue }
        $name = $trimmed.Substring(0, $idx).Trim()
        $value = $trimmed.Substring($idx + 1).Trim()
        Set-Item -Path "Env:$name" -Value $value
    }
}

function Assert-Command([string]$Name, [string]$Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "'$Name' was not found. $Hint"
    }
}

function New-Password([int]$Length = 20) {
    $chars = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $body = -join (1..$Length | ForEach-Object { $chars | Get-Random })
    # Upper, lower, digit and special character: satisfies SonarQube's password policy.
    return "$body-Aa9"
}

function Get-OrNew([string]$Value) {
    if ([string]::IsNullOrWhiteSpace($Value)) { return (New-Password) }
    return $Value
}

function Invoke-Checked([scriptblock]$Block, [string]$What) {
    & $Block
    if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)" }
}
