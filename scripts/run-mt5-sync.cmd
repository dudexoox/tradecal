@echo off
setlocal
rem ============================================================
rem  Desktop MT5 -> Supabase sync (run by the "tradecal-mt5-sync"
rem  scheduled task). Keeps the Vercel-hosted journal fresh.
rem
rem  Schedule:  every 30 minutes. Change with:
rem    schtasks /Change /TN tradecal-mt5-sync /MO <minutes>
rem ============================================================
cd /d "%~dp0.."

rem A transient DNS/TLS failure used to abort the whole run and leave the
rem hosted journal stale until the next schedule. Retrying is safe because
rem both trades and candles are upserted by stable keys.
set "ATTEMPT=0"
:retry
set /a ATTEMPT+=1
node scripts\sync-mt5-to-supabase.mjs >> sync.log 2>&1
set "RESULT=%ERRORLEVEL%"
if "%RESULT%"=="0" exit /b 0
if %ATTEMPT% GEQ 4 exit /b %RESULT%
>> sync.log echo Sync attempt %ATTEMPT% failed with exit code %RESULT%; retrying in 15 seconds...
timeout /t 15 /nobreak >nul
goto retry
