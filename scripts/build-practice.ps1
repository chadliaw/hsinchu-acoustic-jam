# 掃描 practice/ 資料夾，自動產生練習清單 data/practice.json。
# 每個練習是一個 .abc 檔，檔名（不含副檔名）就是 id。分類、風格、難度寫在檔頭的註解行：
#   %type: lick   （lick / scale / triads / sevenths / arpeggio / rhythm / technique / other）
#   %style: Gypsy Jazz, Blues
#   %level: 1     （1 入門、2 中級、3 進階）
# 檔名以 _ 開頭的檔案會被略過。部署時（GitHub Actions）與本機預覽（serve.ps1）都會自動執行。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'practice'

$list = @()
if (Test-Path $dir) {
  Get-ChildItem $dir -File -Filter '*.abc' | Where-Object { -not $_.Name.StartsWith('_') } | Sort-Object Name | ForEach-Object {
    $file = $_
    $id = $file.BaseName.ToLower()
    if ($id -notmatch '^[a-z0-9]+(-[a-z0-9]+)*$') {
      Write-Warning "practice/$($file.Name)：檔名建議只用英文小寫、數字和連字號。"
    }
    $abc = [System.IO.File]::ReadAllText($file.FullName, $utf8)
    $get = {
      param($pattern)
      if ($abc -match $pattern) { $Matches[1].Trim() } else { $null }
    }
    $title = & $get '(?m)^T:\s*(.+)$'
    $bpm = & $get '(?m)^Q:\s*(?:\d+/\d+=)?(\d+)'
    $key = $null
    if ($abc -match '(?m)^K:\s*([A-G][#b]?)\s*(m(?:in(?:or)?)?(?![a-z]))?') { $key = $Matches[1] + $(if ($Matches[2]) { 'm' } else { '' }) }
    $level = & $get '(?m)^%level:[ \t]*(\d)'

    $list += [ordered]@{
      id    = $id
      file  = "practice/$($file.Name)"
      title = if ($title) { $title } else { $file.BaseName }
      type  = & $get '(?m)^%type:[ \t]*(\S+)'
      style = & $get '(?m)^%style:[ \t]*(.+)$'
      level = if ($level) { [int]$level } else { $null }
      bpm   = if ($bpm) { [int]$bpm } else { $null }
      key   = $key
    }
  }
}

$out = [ordered]@{
  '$comment' = '此檔由 scripts/build-practice.ps1 自動產生，請勿手動編輯。新增練習只要在 practice/ 放 .abc 檔（或在練習頁按「新增練習」）。'
  practice   = $list
}
[System.IO.File]::WriteAllText((Join-Path $root 'data/practice.json'), (ConvertTo-Json -InputObject $out -Depth 5), $utf8)
Write-Host "已產生 data/practice.json：$($list.Count) 個練習"
