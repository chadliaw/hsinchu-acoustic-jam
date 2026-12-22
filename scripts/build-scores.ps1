# 掃描 scores/ 資料夾，自動產生曲庫清單 data/scores.json。
# 網站上的譜一律是 ABC：只讀 .abc 檔。檔名（不含副檔名）就是曲目 id，例如 scores/autumn-leaves.abc → id = autumn-leaves。
# MuseScore 的 MXL / MusicXML 請先到樂譜頁的「新增樂譜」轉成 ABC 再放進來；放進來的 MXL 會被略過並顯示警告。
# 檔名以 _ 開頭的檔案會被略過（可以用來暫時下架一首歌）。
# 部署時（GitHub Actions）與本機預覽（serve.ps1）都會自動執行。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$list = @()
Get-ChildItem (Join-Path $root 'scores') -File | Where-Object { -not $_.Name.StartsWith('_') } | Sort-Object Name | ForEach-Object {
  $file = $_
  $ext = $file.Extension.ToLower()
  if ($ext -in '.mxl', '.musicxml', '.xml') {
    Write-Warning "scores/$($file.Name) 是 MusicXML，網站只讀 .abc。請到樂譜頁的「新增樂譜」把它轉成 ABC。"
    return
  }
  if ($ext -ne '.abc') { return }

  $id = $file.BaseName.ToLower()
  if ($id -notmatch '^[a-z0-9]+(-[a-z0-9]+)*$') {
    Write-Warning "scores/$($file.Name)：檔名建議只用英文小寫、數字和連字號（例如 autumn-leaves.abc），網址才好分享。"
  }

  $title = $null; $bpm = $null; $key = $null
  $abc = [System.IO.File]::ReadAllText($file.FullName, $utf8)
  if ($abc -match '(?m)^T:\s*(.+)$') { $title = $Matches[1].Trim() }
  if ($abc -match '(?m)^Q:\s*(?:\d+/\d+=)?(\d+)') { $bpm = [int]$Matches[1] }
  if ($abc -match '(?m)^K:\s*([A-G][#b]?)\s*(m(?:in(?:or)?)?(?![a-z]))?') { $key = $Matches[1] + $(if ($Matches[2]) { 'm' } else { '' }) }

  $list += [ordered]@{
    id    = $id
    file  = "scores/$($file.Name)"
    title = if ($title) { $title } else { $file.BaseName }
    bpm   = $bpm
    key   = $key
  }
}

$out = [ordered]@{
  '$comment' = '此檔由 scripts/build-scores.ps1 自動產生，請勿手動編輯。新增曲目只要在 scores/ 放 .abc 檔。'
  scores     = $list
}
[System.IO.File]::WriteAllText((Join-Path $root 'data/scores.json'), (ConvertTo-Json -InputObject $out -Depth 5), $utf8)
Write-Host "已產生 data/scores.json：$($list.Count) 首曲目"
