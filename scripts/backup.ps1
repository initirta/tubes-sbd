param(
    [ValidateSet("full", "binlog")]
    [string]$Mode = "full",
    [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"
$mysqlBin = "C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin"
$backupRoot = "C:\backup\siakad"
$ts = Get-Date -Format "yyyyMMdd_HHmmss"
$logFile = "$backupRoot\logs\backup_$Mode.log"

if ($Mode -eq "full") {
    $outFile = "$backupRoot\full\siakad_full_$ts.sql"
    & "$mysqlBin\mysqldump.exe" -u root -h 127.0.0.1 -P 3306 --single-transaction --routines --triggers --databases siakad --result-file="$outFile"
    Compress-Archive -Path $outFile -DestinationPath "$outFile.zip" -Force
    Remove-Item $outFile -Force
    Add-Content $logFile "[$ts] FULL backup sukses: $outFile.zip"
    Get-ChildItem "$backupRoot\full\*.zip" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } | Remove-Item -Force
}
else {
    & "$mysqlBin\mysql.exe" -u root -h 127.0.0.1 -P 3306 -e "FLUSH BINARY LOGS;"
    Copy-Item "C:\laragon\data\mysql-8\binlog.*" "$backupRoot\binlog\" -Force
    Add-Content $logFile "[$ts] BINLOG backup sukses"
    Get-ChildItem "$backupRoot\binlog\*" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } | Remove-Item -Force
}
