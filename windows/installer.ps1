# Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
# Astra (Windows) : installe le compagnon pour ton compte (pas besoin d'être administrateur).
# Clic droit > « Exécuter avec PowerShell », ou : powershell -ExecutionPolicy Bypass -File installer.ps1
$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:LOCALAPPDATA 'Astra'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Force (Join-Path $PSScriptRoot 'Astra.ps1') (Join-Path $dest 'Astra.ps1')
Unblock-File (Join-Path $dest 'Astra.ps1')

$ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments = "-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dest\Astra.ps1`""

# Lancement à l'ouverture de session : raccourci dans le dossier Démarrage.
$demarrage = [Environment]::GetFolderPath('Startup')
$shell = New-Object -ComObject WScript.Shell
$raccourci = $shell.CreateShortcut((Join-Path $demarrage 'Astra.lnk'))
$raccourci.TargetPath = $ps
$raccourci.Arguments = $arguments
$raccourci.WindowStyle = 7
$raccourci.Description = 'Astra : protection des identifiants en appel'
$raccourci.Save()

# On arrête une ancienne copie, puis on lance.
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*Astra.ps1*' -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Process -FilePath $ps -ArgumentList $arguments -WindowStyle Hidden
Write-Host "Astra est installé et lancé (icône bouclier dans la zone de notification)."
Write-Host "Il reste l'extension : edge://extensions ou chrome://extensions > Mode développeur > Charger l'extension non empaquetée > dossier 'extension'."
