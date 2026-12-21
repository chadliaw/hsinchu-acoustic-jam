# 掃描 posts/*.md 的開頭資訊（front matter），自動產生 data/posts.json。
# 部署時（GitHub Actions）與本機預覽（serve.ps1）都會自動執行，不需要手動跑。
#
# 文章開頭格式（全部欄位都可省略，會自動補上）：
# ---
# title: 文章標題          ← 省略時用內文第一個「# 標題」，再沒有就用檔名
# category: 吉他           ← 可寫中文分類名稱或英文 id；省略為「其他」
# date: 2026-12-22        ← 省略時用 Git 最後修改日期
# author: 你的名字
# summary: 列表上的摘要    ← 省略時取內文第一段
# ---
# 檔名以底線開頭（例如 _template.md）的檔案不會出現在網站上。
#
# 英文版：檔名加上 .en，例如 la-pompe-basics.en.md 就是 la-pompe-basics.md 的英文版。
# 只有英文、沒有中文版的文章也可以，同樣用 .en.md 結尾。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$categories = [System.IO.File]::ReadAllText((Join-Path $root 'data/blog-categories.json'), $utf8) | ConvertFrom-Json

function Resolve-Category([string]$value) {
  if (-not $value) { return 'other' }
  $v = $value.Trim()
  foreach ($c in $categories) {
    if ($c.id -ieq $v -or $c.label -eq $v -or ($c.en -and $c.en.label -ieq $v)) { return $c.id }
  }
  Write-Warning "未知的分類「$v」，已歸到「其他」。可用的分類：$(($categories | ForEach-Object { $_.label + '／' + $_.en.label }) -join '、')"
  return 'other'
}

$posts = @()
Get-ChildItem (Join-Path $root 'posts') -Filter '*.md' | Where-Object { -not $_.Name.StartsWith('_') } | ForEach-Object {
  $file = $_
  $text = [System.IO.File]::ReadAllText($file.FullName, $utf8) -replace "`r`n", "`n"
  $meta = @{}
  $body = $text

  if ($text -match '^\uFEFF?---\n([\s\S]*?)\n---\n?') {
    $frontLength = $Matches[0].Length
    foreach ($line in ($Matches[1] -split "`n")) {
      if ($line -match '^\s*([A-Za-z]+)\s*[:\uFF1A]\s*(.*)$') {
        $meta[$Matches[1].ToLower()] = $Matches[2].Trim().Trim('"', "'")
      }
    }
    $body = $text.Substring($frontLength)
  }

  $title = $meta['title']
  if (-not $title -and $body -match '(?m)^#\s+(.+)$') { $title = $Matches[1].Trim() }
  if (-not $title) { $title = $file.BaseName }

  $date = $meta['date']
  if (-not $date) {
    $date = (git -C $root log -1 --format=%cs -- "posts/$($file.Name)" 2>$null)
    if (-not $date) { $date = (Get-Date -Format 'yyyy-MM-dd') }
  }

  $summary = $meta['summary']
  if (-not $summary) {
    $para = ($body -split "\n\s*\n" | Where-Object { $_.Trim() -and $_.Trim() -notmatch '^(#|```|\||>|-|<|\d+\.)' } | Select-Object -First 1)
    $plain = ($para -replace '\[([^\]]*)\]\([^)]*\)', '$1' -replace '[*_`]', '' -replace '\s+', ' ').Trim()
    $summary = if ($plain.Length -gt 80) { $plain.Substring(0, 80) + '…' } else { $plain }
  }

  $isEn = $file.BaseName -match '\.en$'
  $posts += [ordered]@{
    slug     = $file.BaseName
    base     = $file.BaseName -replace '\.en$', ''
    lang     = if ($isEn) { 'en' } else { 'zh' }
    title    = $title
    category = Resolve-Category $meta['category']
    date     = "$date"
    author   = if ($meta['author']) { $meta['author'] } else { 'Hsinchu Acoustic Jam' }
    summary  = $summary
  }
}

$posts = @($posts | Sort-Object { $_.date } -Descending)
$out = [ordered]@{
  '$comment' = '此檔由 scripts/build-posts.ps1 自動產生，請勿手動編輯。新增文章只要在 posts/ 放 .md 檔。'
  categories = @($categories)
  posts      = $posts
}
$json = ConvertTo-Json -InputObject $out -Depth 5
[System.IO.File]::WriteAllText((Join-Path $root 'data/posts.json'), $json, $utf8)
Write-Host "已產生 data/posts.json：$($posts.Count) 篇文章"
