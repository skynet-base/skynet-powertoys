Write-Host "Creating Desktop Shortcut..." -ForegroundColor Green

$CurrentDir = $PWD.Path
$DesktopPath = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $DesktopPath "Ultimate Trading Dashboard.lnk"

$WShell = New-Object -ComObject WScript.Shell
$Shortcut = $WShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = Join-Path $CurrentDir "ULTIMATE-START.bat"
$Shortcut.WorkingDirectory = $CurrentDir
$Shortcut.Description = "Professional Trading Dashboard"
$Shortcut.Save()

Write-Host "Desktop shortcut created successfully!" -ForegroundColor Green
Write-Host "Location: $ShortcutPath" -ForegroundColor Cyan