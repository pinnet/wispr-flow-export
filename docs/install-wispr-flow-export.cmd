@echo off
rem Installs or updates wispr-flow-export: https://pinnet.github.io/wispr-flow-export/
rem It runs the PowerShell installer from the project's GitHub repository:
rem https://github.com/pinnet/wispr-flow-export/blob/main/install.ps1
title Install wispr-flow-export
echo Installing wispr-flow-export, which saves your Wispr Flow dictation history.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/pinnet/wispr-flow-export/main/install.ps1 | iex"
if errorlevel 1 (
  echo.
  echo Something went wrong. See the message above, or visit
  echo https://pinnet.github.io/wispr-flow-export/ for help.
)
echo.
pause
