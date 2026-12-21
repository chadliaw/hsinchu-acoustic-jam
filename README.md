# Hsinchu Acoustic Jam｜新竹不插電即興聚會

純靜態網站（HTML + ES Modules + JSON + ABC Notation），不需要建置流程，直接部署到 GitHub Pages。

## 網站結構

| 頁面 | 內容 |
| --- | --- |
| `index.html` | 首頁：本期聚會、三大板塊入口、最新文章、合奏禮儀 |
| `scores.html` | 樂譜：五線譜＋和弦記號、C/Bb/Eb 記譜、升降 Key、試聽、和弦循環伴奏 |
| `tools.html` | 小工具：工具目錄（本站＋外部）、五度圈、音階查詢、節拍器 |
| `blog.html` / `post.html` | 網誌：分類列表、Markdown 文章（可嵌入可播放樂譜） |

```
├─ data/
│  ├─ event.json      ← 本期聚會資訊（每期改這裡）
│  ├─ songs.json      ← 曲庫中繼資料
│  ├─ tools.json      ← 小工具目錄（含外部連結）
│  ├─ blog-categories.json ← 網誌分類
│  └─ posts.json      ← 網誌索引（自動產生，勿手動編輯）
├─ scores/*.abc       ← 每首歌的譜（純文字 ABC Notation）
├─ posts/*.md         ← 網誌文章（Markdown）
├─ assets/
│  ├─ css/main.css
│  └─ js/
│     ├─ pages/       ← 每一頁的進入點
│     ├─ tools/       ← 五度圈、音階查詢
│     ├─ music.js     ← 和弦解析、移調、從 ABC 抽出和弦與段落
│     ├─ theory.js    ← 音階定義（含正確拼法）、五度圈資料
│     ├─ audio.js     ← 共用 AudioContext、前瞻排程器、撥弦音色
│     ├─ score.js / chord-looper.js / metronome.js / state.js
│     └─ ui.js        ← 共用導覽列、頁尾、報名彈窗
├─ scripts/build-posts.ps1 ← 從 posts/*.md 產生網誌索引
├─ .github/workflows/pages.yml ← 自動部署
└─ serve.ps1          ← 本機預覽伺服器（啟動時會先產生網誌索引）
```

## 本機預覽

網站用 `fetch()` 讀 JSON 與譜檔，**直接雙擊 HTML 會載入失敗**，請用本機伺服器：

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

然後打開 <http://127.0.0.1:8000>。（裝了 VS Code 的話，用 Live Server 擴充功能也可以。）

## 常見維護工作

### 更新本期聚會
編輯 `data/event.json`：日期、地點、報名表 `formUrl`、`setlist`（填 songs.json 的 id）。首頁與報名彈窗會自動更新。

### 新增一首曲目
1. 在 `scores/` 新增 `<id>.abc`，例如：
   ```
   X:5
   T:Autumn Leaves
   M:4/4
   L:1/4
   Q:1/4=120
   K:Gm
   P:A
   "Cm7"z G A B | "F7"e4 | ...
   P:B
   ...
   ```
   - `K:` 決定原調（網站自動顯示「原調：G minor」）
   - `"Cm7"` 這種和弦記號會被「和弦循環伴奏」自動讀取
   - `P:A`、`P:B` 是段落標記，會出現在譜上、Form 段落地圖與循環段落按鈕
   - 寫完可以先貼到 <https://editor.drawthedots.com> 檢查
2. 在 `data/songs.json` 的 `songs` 加一筆（`id` 要和檔名一致；`feel` 可填 `pompe` / `strum` / `pad`）。

> ⚠️ 版權提醒：仍在版權保護期的歌曲，建議只放和弦進行與結構（或很短的動機），完整旋律請連到官方影音。

### 新增外部小工具
在 `data/tools.json` 加一筆 `"type": "external"`，填 `title`、`href`、`description`、`tags`、`source`。

### 寫一篇網誌（只要一個 .md 檔）
1. 在 GitHub 網頁進到 `posts/` 資料夾 → **Add file → Create new file**（或 Upload files 上傳寫好的 .md）。
2. 檔名用英文小寫與連字號，例如 `my-first-post.md`（檔名就是文章網址）。
3. 檔案開頭寫幾行文章資訊（可參考 `posts/_template.md`），然後寫內文：
   ```markdown
   ---
   title: 文章標題
   category: 吉他
   date: 2026-12-22
   author: 你的名字
   summary: 列表上的摘要
   ---

   內文從這裡開始……
   ```
   - 全部欄位都可省略：沒寫 `title` 會用內文第一個 `# 標題`；沒寫 `summary` 會取第一段；沒寫 `date` 用上傳日期；沒寫 `category` 歸到「其他」。
   - `category` 可寫：樂理知識、合奏心法、吉他、提琴、鍵盤、管樂與口琴、打擊與 Cajón、人聲、其他（分類清單在 `data/blog-categories.json`）。
4. Commit 後約 1～2 分鐘，網站會自動把新文章加進列表。`data/posts.json` 是自動產生的，**不需要手動編輯**。
5. 文章裡可以直接插入樂譜：
   ````
   ```abc
   X:1
   M:4/4
   L:1/4
   K:C
   "C"C E G c |]
   ```
   ````

## 部署到 GitHub Pages（一步步）

1. **建立 GitHub 帳號與 Repository**：到 <https://github.com/new>，名稱例如 `hsinchu-acoustic-jam`，選 Public，**不要**勾選 README。
2. **在本機初始化 Git 並推上去**（在專案資料夾執行）：
   ```powershell
   git init
   git add .
   git commit -m "Initial site"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/hsinchu-acoustic-jam.git
   git push -u origin main
   ```
   第一次 push 會跳出瀏覽器要你登入 GitHub。
3. **開啟 Pages**：Repository → Settings → Pages → Source 選「**GitHub Actions**」。部署流程寫在 `.github/workflows/pages.yml`，每次推送都會先自動整理網誌索引再上線。
4. 約 1 分鐘後網站上線於 `https://<你的帳號>.github.io/hsinchu-acoustic-jam/`。
5. **之後每次更新**：
   ```powershell
   git add .
   git commit -m "新增 Autumn Leaves 樂譜"
   git push
   ```

部署進度可在 repository 的 **Actions** 分頁查看；若失敗（紅色叉叉），點進去看是哪一步出錯，最常見的是文章開頭資訊格式寫錯。

### 和夥伴協作
- 把夥伴加為 Collaborator（Settings → Collaborators），或請他們 Fork 後發 Pull Request。
- 只想改文字的夥伴，可以直接在 GitHub 網頁上編輯 `.json`、`.abc`、`.md` 檔並 Commit，不用安裝任何東西。

## 已知限制與未來方向
- Tailwind 目前用 Play CDN（會在 console 顯示「不建議用於正式環境」）。流量變大時可改用 Tailwind CLI 產生靜態 CSS。
- 網誌是前端渲染 Markdown，搜尋引擎收錄較弱；若之後重視 SEO，可遷移到 Astro / Eleventy 等靜態網站產生器，`posts/*.md` 可直接沿用。
