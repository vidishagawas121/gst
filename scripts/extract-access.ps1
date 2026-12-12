# Read-only extraction from SARVAR.mdb into JSON for idempotent MongoDB migration.
# Must be run in 32-bit PowerShell (SysWOW64) where Microsoft.Jet.OLEDB.4.0 is available.
param(
    [string]$MdbPath = "d:\GST AG PLY\SARVAR.mdb",
    [string]$OutPath = "d:\GST AG PLY\mern-erp\scripts\extracted-legacy-data.json"
)

if ([IntPtr]::Size -ne 4) {
    $ps32 = Join-Path $env:SystemRoot "SysWOW64\WindowsPowerShell\v1.0\powershell.exe"
    & $ps32 -NoProfile -ExecutionPolicy Bypass -File $MyInvocation.MyCommand.Path -MdbPath $MdbPath -OutPath $OutPath
    exit $LASTEXITCODE
}

$conn = New-Object System.Data.OleDb.OleDbConnection("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$MdbPath;Mode=Read;")
$conn.Open()

$tables = @(
    "company", "TUSER", "type", "brand", "size_master",
    "client_master", "client_master_p",
    "PRODUCT_MASTER", "P", "item_master",
    "sales_order", "sales_order_details",
    "sales_order_r", "sales_order_details_r",
    "purchase_order", "purchase_order_details",
    "chalan_order", "chalan_order_details",
    "quotation_order", "quotation_order_details",
    "estimate_order", "estimate_order_details",
    "tran_ac", "tran_ac_p", "status"
)

$export = [ordered]@{
    extractedAt = (Get-Date).ToString("o")
    sourceMdb = $MdbPath
    tables = [ordered]@{}
}

foreach ($t in $tables) {
    try {
        $cmd = $conn.CreateCommand()
        $cmd.CommandText = "SELECT * FROM [$t]"
        $da = New-Object System.Data.OleDb.OleDbDataAdapter($cmd)
        $dt = New-Object System.Data.DataTable
        [void]$da.Fill($dt)
        $rows = New-Object System.Collections.ArrayList
        foreach ($r in $dt.Rows) {
            $obj = [ordered]@{}
            foreach ($c in $dt.Columns) {
                $val = $r[$c]
                if ($val -is [DBNull]) {
                    $obj[$c.ColumnName] = $null
                } elseif ($val -is [DateTime]) {
                    $obj[$c.ColumnName] = $val.ToString("o")
                } else {
                    $obj[$c.ColumnName] = $val
                }
            }
            [void]$rows.Add($obj)
        }
        $export.tables[$t] = $rows
        Write-Host "Extracted ${t}: $($rows.Count) rows"
    } catch {
        Write-Warning "Skipping ${t}: $($_.Exception.Message)"
        $export.tables[$t] = @()
    }
}

$conn.Close()
$json = $export | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText($OutPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Wrote extracted legacy data to $OutPath"
