# setup-host.ps1
# Script to configure local hosting for AdGen Studio with ngrok and Windows startup.

$ErrorActionPreference = "Stop"

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "         AdGen Studio Local Host Setup" -ForegroundColor Cyan
Write-Host "===================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check and Install Ngrok if needed
Write-Host "[*] Checking for ngrok installation..." -ForegroundColor Yellow
try {
    # Check if ngrok is in the environment
    $null = Get-Command ngrok -ErrorAction Stop
    $ngrokVer = ngrok --version
    Write-Host "[+] Ngrok is already installed: $ngrokVer" -ForegroundColor Green
} catch {
    Write-Host "[-] Ngrok not found in PATH. Installing using winget..." -ForegroundColor Yellow
    winget install Ngrok.Ngrok --silent --accept-source-agreements --accept-package-agreements
    # Refresh environment variables for the current session
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
    try {
        $ngrokVer = ngrok --version
        Write-Host "[+] Ngrok successfully installed: $ngrokVer" -ForegroundColor Green
    } catch {
        Write-Host "[!] Installed ngrok but couldn't run it immediately. You might need to restart this terminal later." -ForegroundColor Red
    }
}

# 2. Configure Ngrok Authtoken
Write-Host ""
Write-Host "To expose your local server, ngrok requires an Authtoken." -ForegroundColor Cyan
Write-Host "If you don't have one, sign up for free at https://dashboard.ngrok.com" -ForegroundColor Cyan
$authToken = Read-Host "Enter your ngrok Authtoken (leave empty if already configured)"

if ($authToken) {
    Write-Host "[*] Configuring ngrok authtoken..." -ForegroundColor Yellow
    ngrok config add-authtoken $authToken
    Write-Host "[+] Authtoken configured successfully!" -ForegroundColor Green
} else {
    Write-Host "[~] Skipping authtoken configuration (assuming already configured)." -ForegroundColor Gray
}

# 3. Configure Ngrok Static Domain
Write-Host ""
Write-Host "Every ngrok free account gets 1 free static domain (e.g. my-app.ngrok-free.app)." -ForegroundColor Cyan
Write-Host "Setting this up ensures your client URL remains the same even after restarting." -ForegroundColor Cyan
$staticDomain = Read-Host "Enter your ngrok static domain (leave empty for dynamic URL)"

$batPath = Join-Path $PSScriptRoot "run-host.bat"
$batContent = Get-Content $batPath -Raw

if ($staticDomain) {
    # Clean the static domain if they pasted the whole URL
    $staticDomain = $staticDomain -replace "https://", ""
    $staticDomain = $staticDomain -replace "http://", ""
    $staticDomain = $staticDomain -replace "/", ""
    
    Write-Host "[*] Configuring static domain in run-host.bat: $staticDomain" -ForegroundColor Yellow
    $batContent = $batContent -replace 'set NGROK_DOMAIN=.*', "set NGROK_DOMAIN=$staticDomain"
    Set-Content $batPath $batContent
    Write-Host "[+] Domain saved to run-host.bat" -ForegroundColor Green
} else {
    Write-Host "[*] Cleaning placeholder in run-host.bat..." -ForegroundColor Yellow
    $batContent = $batContent -replace 'set NGROK_DOMAIN=.*', "set NGROK_DOMAIN="
    Set-Content $batPath $batContent
    Write-Host "[~] Run-host configured for dynamic URLs (will change on restart)." -ForegroundColor Gray
}

# 4. Build the Next.js production app
Write-Host ""
Write-Host "[*] Running production build for AdGen Studio..." -ForegroundColor Yellow
cd "$PSScriptRoot\.."
npm install
npm run build
Write-Host "[+] Next.js production build completed!" -ForegroundColor Green

# 5. Configure Windows Startup Shortcut
Write-Host ""
Write-Host "[*] Creating Windows Startup shortcut..." -ForegroundColor Yellow

$startupFolder = [System.IO.Path]::Combine($env:APPDATA, 'Microsoft\Windows\Start Menu\Programs\Startup')
$shortcutPath = Join-Path $startupFolder "AdGenStudioHost.lnk"

if (Test-Path $shortcutPath) {
    Remove-Item $shortcutPath -Force
}

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($shortcutPath)
$Shortcut.TargetPath = $batPath
$Shortcut.WorkingDirectory = $PSScriptRoot
$Shortcut.Description = "Starts AdGen Studio Next.js and Ngrok host automatically on startup"
$Shortcut.Save()

Write-Host "[+] Shortcut created in Windows Startup folder:" -ForegroundColor Green
Write-Host "    $shortcutPath" -ForegroundColor Gray
Write-Host ""
Write-Host "===================================================" -ForegroundColor Green
Write-Host "  Setup Complete! AdGen Studio is ready to host." -ForegroundColor Green
Write-Host "  The host will automatically start when you boot your laptop." -ForegroundColor Green
Write-Host "  To start it manually right now, run:" -ForegroundColor Green
Write-Host "    & '$batPath'" -ForegroundColor Yellow
Write-Host "===================================================" -ForegroundColor Green
