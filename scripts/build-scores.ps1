# 掃描 scores/ 資料夾，自動產生曲庫清單 data/scores.json。
# 支援 .mxl（MuseScore 等軟體匯出的壓縮 MusicXML）、.musicxml、.xml、.abc。
# 檔名（不含副檔名）就是曲目 id，例如 scores/autumn-leaves.mxl → id = autumn-leaves。
# 同一個 id 同時有 .mxl 與 .abc 時，以 .mxl 為準。
# 部署時（GitHub Actions）與本機預覽（serve.ps1）都會自動執行。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Read-MusicXmlFromMxl([string]$path) {
  $zip = [System.IO.Compression.ZipFile]::OpenRead($path)
  try {
    $target = $null
    $container = $zip.GetEntry('META-INF/container.xml')
    if ($container) {
      $reader = New-Object System.IO.StreamReader($container.Open(), $utf8)
      $xml = $reader.ReadToEnd(); $reader.Close()
      if ($xml -match 'full-path="([^"]+)"') { $target = $zip.GetEntry($Matches[1]) }
    }
    if (-not $target) {
      $target = $zip.Entries | Where-Object { $_.FullName -notlike 'META-INF*' -and $_.FullName -match '\.(musicxml|xml)$' } | Select-Object -First 1
    }
    if (-not $target) { return $null }
    $reader = New-Object System.IO.StreamReader($target.Open(), $utf8)
    $text = $reader.ReadToEnd(); $reader.Close()
    return $text
  } finally { $zip.Dispose() }
}

$majorByFifths = 'Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'
$minorByFifths = 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'

function Get-XmlInfo([string]$xml) {
  $title = $null; $bpm = $null; $key = $null
  if ($xml -match '<fifths>\s*(-?\d+)\s*</fifths>') {
    $f = [int]$Matches[1]
    if ($f -ge -7 -and $f -le 7) {
      $minor = $xml -match '<mode>\s*minor\s*</mode>'
      $key = if ($minor) { $minorByFifths[$f + 7] + 'm' } else { $majorByFifths[$f + 7] }
    }
  }
  foreach ($tag in 'work-title', 'movement-title') {
    if (-not $title -and $xml -match "<$tag>([^<]+)</$tag>") { $title = [System.Net.WebUtility]::HtmlDecode($Matches[1].Trim()) }
  }
  if ($xml -match '<sound[^>]*\stempo="([\d.]+)"') { $bpm = [int][math]::Round([double]$Matches[1]) }
  elseif ($xml -match '<per-minute>([\d.]+)</per-minute>') { $bpm = [int][math]::Round([double]$Matches[1]) }
  return @{ title = $title; bpm = $bpm; key = $key }
}

$byId = [ordered]@{}
$priority = @{ '.mxl' = 3; '.musicxml' = 2; '.xml' = 2; '.abc' = 1 }

Get-ChildItem (Join-Path $root 'scores') -File | Where-Object {
  $priority.ContainsKey($_.Extension.ToLower()) -and -not $_.Name.StartsWith('_')
} | Sort-Object Name | ForEach-Object {
  $file = $_
  $ext = $file.Extension.ToLower()
  $id = $file.BaseName.ToLower()
  if ($byId.Contains($id) -and $priority[$byId[$id].ext] -ge $priority[$ext]) {
    Write-Warning "scores/$($file.Name) 與 $($byId[$id].file) 同名，已略過（以 MXL 為優先）"
    return
  }

  $info = @{ title = $null; bpm = $null; key = $null }
  try {
    if ($ext -eq '.abc') {
      $abc = [System.IO.File]::ReadAllText($file.FullName, $utf8)
      if ($abc -match '(?m)^T:\s*(.+)$') { $info.title = $Matches[1].Trim() }
      if ($abc -match '(?m)^Q:\s*(?:\d+/\d+=)?(\d+)') { $info.bpm = [int]$Matches[1] }
      if ($abc -match '(?m)^K:\s*([A-G][#b]?)\s*(m(?:in(?:or)?)?(?![a-z]))?') { $info.key = $Matches[1] + $(if ($Matches[2]) { 'm' } else { '' }) }
    } else {
      $xml = if ($ext -eq '.mxl') { Read-MusicXmlFromMxl $file.FullName } else { [System.IO.File]::ReadAllText($file.FullName, $utf8) }
      if (-not $xml) { throw '找不到 MusicXML 內容' }
      $info = Get-XmlInfo $xml
    }
  } catch {
    Write-Warning "讀取 scores/$($file.Name) 失敗：$($_.Exception.Message)"
  }

  $byId[$id] = [ordered]@{
    id    = $id
    file  = "scores/$($file.Name)"
    ext   = $ext
    title = if ($info.title) { $info.title } else { $file.BaseName }
    bpm   = $info.bpm
    key   = $info.key
  }
}

$list = @($byId.Values | ForEach-Object { $_.Remove('ext'); $_ })
$out = [ordered]@{
  '$comment' = '此檔由 scripts/build-scores.ps1 自動產生，請勿手動編輯。新增曲目只要在 scores/ 放 .mxl 或 .abc 檔。'
  scores     = $list
}
[System.IO.File]::WriteAllText((Join-Path $root 'data/scores.json'), (ConvertTo-Json -InputObject $out -Depth 5), $utf8)
Write-Host "已產生 data/scores.json：$($list.Count) 首曲目"
