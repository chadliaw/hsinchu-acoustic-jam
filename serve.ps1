# 本機預覽用的極簡靜態伺服器（不需安裝 Python / Node）
# 用法：在專案資料夾執行  powershell -ExecutionPolicy Bypass -File .\serve.ps1
# 然後打開 http://127.0.0.1:8000
param([int]$Port = 8000)

$root = $PSScriptRoot

# 先整理網誌文章索引，讓本機預覽也看得到新文章
& (Join-Path $root 'scripts/build-posts.ps1')
& (Join-Path $root 'scripts/build-scores.ps1')
& (Join-Path $root 'scripts/build-practice.ps1')
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8';   '.json' = 'application/json; charset=utf-8'
  '.abc' = 'text/plain; charset=utf-8'; '.md' = 'text/markdown; charset=utf-8'
  '.svg' = 'image/svg+xml'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.ico' = 'image/x-icon'
}

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Start()
Write-Host "Serving $root at http://127.0.0.1:$Port/  (Ctrl+C 停止)"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ($path -eq '' -or $path.EndsWith('/')) { $path += 'index.html' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $path))
    $res = $ctx.Response
    if ($file.StartsWith($root) -and (Test-Path $file -PathType Leaf)) {
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $ext = [System.IO.Path]::GetExtension($file).ToLower()
      $res.ContentType = if ($mime[$ext]) { $mime[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-cache')
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
    }
    $res.Close()
  }
} finally {
  $listener.Stop()
}
