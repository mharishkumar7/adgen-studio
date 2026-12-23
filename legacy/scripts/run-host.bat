@echo off
:: Ensure we are running from the workspace root directory
cd /d "%~dp0.."

echo ===================================================
echo   AdGen Studio Local Host Starter
echo ===================================================

:: Check if the project is built
if not exist ".next" (
    echo [INFO] Production build not found. Building project...
    call npm run build
)

:: Start the Next.js server in a new window
echo [INFO] Starting Next.js Production Server on port 3000...
start "AdGen Next.js Server" cmd /k "npx next start -p 3000"

:: Wait a couple of seconds for Next.js to initialize
timeout /t 3 /nobreak > nul

:: Read ngrok configurations
echo [INFO] Starting Ngrok Tunnel...
set NGROK_DOMAIN=amplify-hurricane-dynamic.ngrok-free.dev

if "%NGROK_DOMAIN%"=="" (
    echo [WARNING] No static domain configured. Launching with a dynamic URL...
    ngrok http 127.0.0.1:3000
) else (
    echo [INFO] Launching tunnel with static domain: %NGROK_DOMAIN%
    ngrok http 127.0.0.1:3000 --domain=%NGROK_DOMAIN%
)

pause

