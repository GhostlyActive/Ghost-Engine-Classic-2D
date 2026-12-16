@echo off
rem Starts the simulator and opens it in the browser.

cd /d "%~dp0"
set "PATH=%USERPROFILE%\.bun\bin;%PATH%"

where bun >nul 2>nul
if errorlevel 1 goto bun_missing

call bun install --frozen-lockfile
if errorlevel 1 goto stop

call bun run dev --open
goto stop

:bun_missing
echo The simulator needs Bun. Install it with this command:
echo.
echo   powershell -c "irm bun.sh/install.ps1 | iex"
echo.
echo Then start the simulator again.

:stop
pause
