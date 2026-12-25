# Hsinchu Acoustic Jam｜新竹不插電即興聚會

純靜態網站（HTML + ES Modules + JSON + ABC Notation），不需要建置流程，直接部署到 GitHub Pages。
外觀是 Real Book 樂譜本風格（米黃紙、黑墨、手寫標題），支援中文／英文切換與手機、平板閱讀。

## 網站結構

| 頁面 | 內容 |
| --- | --- |
| `index.html` | 首頁：本期聚會、三大板塊入口、最新文章、合奏禮儀 |
| `scores.html` | 樂譜：五線譜＋和弦記號、C/Bb/Eb 記譜、升降 Key、試聽、和弦循環伴奏 |
| `practice.html` | 練習：Lick、音階模進、琶音……循環播放、自動跑 12 個調、調速度、節拍器 |
| `chords.html` | 吉他和弦：按難度分類的按法，簡單（開放、封閉、三和弦轉位）、中等（開放七和弦、drop 2、drop 3），可試聽 |
| `tools.html` | 小工具：工具目錄（本站＋外部）、五度圈、音階查詢、節拍器 |
| `blog.html` / `post.html` | 網誌：分類列表、Markdown 文章（可嵌入可播放樂譜） |

```
├─ data/
│  ├─ event.json      ← 本期聚會資訊（每期改這裡）
│  ├─ scores.json     ← 曲庫清單（自動產生，勿手動編輯）
│  ├─ practice.json   ← 練習清單（自動產生，勿手動編輯）
│  ├─ songs.json      ← 曲目補充資訊（選填：曲風、提示、參考連結；可用「✎ 編輯這首」的表單修改）
│  ├─ site.json       ← 網站設定（GitHub repo 名稱）
│  ├─ tools.json      ← 小工具目錄（含外部連結）
│  ├─ blog-categories.json ← 網誌分類
│  └─ posts.json      ← 網誌索引（自動產生，勿手動編輯）
├─ scores/            ← 每首歌的譜（.abc，檔名就是曲目代號）
├─ practice/          ← 每個練習的譜（.abc；分類、風格、難度寫在檔頭的註解行）
├─ posts/*.md         ← 網誌文章（Markdown；英文版是 *.en.md）
├─ assets/
│  ├─ css/main.css    ← 全站樣式（顏色、字體都在最上面的 :root）
│  └─ js/
│     ├─ i18n.js      ← 中英文切換與介面文字（兩種語言並排寫在一起）
│     ├─ pages/       ← 每一頁的進入點
│     ├─ tools/       ← 五度圈、音階查詢
│     ├─ music.js     ← 和弦解析、移調、從 ABC 抽出和弦與段落
│     ├─ theory.js    ← 音階定義（含正確拼法）、五度圈資料
│     ├─ audio.js     ← 共用 AudioContext、前瞻排程器、撥弦音色
│     ├─ editor.js    ← 樂譜編輯器：新增（MXL → ABC）、編輯、直接存回 GitHub
│     ├─ github.js    ← 從網站存檔到 GitHub（金鑰設定、防止蓋掉別人的修改；樂譜頁和練習頁共用）
│     ├─ practice-*.js ← 練習頁：資料格式、播放器（循環、12 個調）、編輯器
│     ├─ score.js / chord-looper.js / metronome.js / state.js
│     └─ ui.js        ← 共用導覽列、頁尾、報名彈窗
├─ scripts/
│  ├─ build-posts.ps1  ← 從 posts/*.md 產生網誌索引
│  ├─ build-scores.ps1 ← 從 scores/ 產生曲庫清單
│  └─ build-practice.ps1 ← 從 practice/ 產生練習清單
├─ assets/js/mxl.js   ← MusicXML / MXL → ABC 轉換器（「新增樂譜」用，在瀏覽器執行）
├─ .github/workflows/pages.yml ← 自動部署（先產生索引再上線）
└─ serve.ps1          ← 本機預覽伺服器（啟動時會先產生索引）
```

## 本機預覽

網站用 `fetch()` 讀 JSON 與譜檔，**直接雙擊 HTML 會載入失敗**，請用本機伺服器：

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

然後打開 <http://127.0.0.1:8000>。（裝了 VS Code 的話，用 Live Server 擴充功能也可以。）

## 常見維護工作

### 更新本期聚會
編輯 `data/event.json`，首頁與報名視窗會自動更新：

| 欄位 | 說明 |
| --- | --- |
| `volume` | 期數，例如 `Vol. 02` |
| `open` | `true` 顯示「報名中」，`false` 顯示「已額滿」 |
| `date` | 日期，格式 `2027-02-14`（星期幾會自動算，中英文各自顯示） |
| `start` / `end` | 開始與結束時間 |
| `location` / `locationNote` | 地點與補充說明 |
| `capacityMin` / `capacityMax` | 人數下限與上限 |
| `minPrepared` | 至少要準備幾首 |
| `recruiting` | 招募的樂器 |
| `formUrl` | 報名表網址 |
| `setlist` | 本期曲目代號（也就是 scores/ 裡的檔名） |
| `en` | 英文版的文字，例如 `"en": { "location": "Central Hsinchu" }` |

### 中英文版
- 網站右上角可以切換中文／English，會記住上次的選擇。第一次來的人依瀏覽器語言決定。
- 分享英文版：網址後面加 `?lang=en`，例如 `https://chadliaw.github.io/hsinchu-acoustic-jam/?lang=en`。
- **資料檔**（`event.json`、`songs.json`、`tools.json`、`blog-categories.json`）的英文寫在每一筆的 `"en": { … }` 裡，欄位名稱和中文一樣。沒寫英文的欄位，英文版會顯示中文。
- **網誌**：見下方「英文文章」。
- **介面上的固定文字**（按鈕、標題、說明）在 `assets/js/i18n.js`，每一行是 `'key': ['中文', 'English']`。

### 新增或修改樂譜（在網站上就能做）
網站的譜一律是 ABC。修改和新增都在樂譜頁完成，按「儲存到網站」就會存回 GitHub，大約一分鐘後上線。

**第一次使用：設定 GitHub 金鑰（每台裝置一次）**
網站本身沒有伺服器，存檔是直接寫進 GitHub，所以每位編輯者要在自己的瀏覽器裡放一把只能改這個 repo 內容的金鑰：
1. 打開 <https://github.com/settings/personal-access-tokens/new>（要先登入 GitHub）。
2. Token name 隨便取；Expiration 選一年（到期再建一把）。
3. Repository access 選 **Only select repositories** → `hsinchu-acoustic-jam`。
4. Permissions 加上 **Contents**，設成 **Read and write**，其他都不用開。
5. 按 Generate token，複製 `github_pat_…`，貼到樂譜頁「網站存檔設定（GitHub 金鑰）」裡按「儲存金鑰」。

金鑰只存在那台裝置的瀏覽器裡（localStorage），不會進網站程式。換電腦或手機要再貼一次。要讓其他團員也能編輯：到 GitHub repo 的 Settings → Collaborators 邀請對方，對方再用自己的帳號建一把金鑰。金鑰外流的話，到同一個 GitHub 頁面刪掉就好。

**修改現有的譜**：在樂譜頁切到那一首，按譜下方的「**✎ 編輯這首**」。直接改 ABC，上方的譜、和弦循環、下方的預覽都會跟著變；改好按「儲存到網站」。不想要了按「還原」或「結束編輯」。如果 GitHub 上的版本在你打開之後被改過（例如別人剛存），網站會停下來不蓋掉，請先複製自己的版本、重新整理再改。

**曲目資訊（曲風、副標、伴奏型態、參考連結、練習提示）**：同樣在「✎ 編輯這首」裡，ABC 下方的「曲目資訊」表單。中英文分開填，和譜一起按「儲存到網站」；網站只會改 `data/songs.json` 裡這一首的那一筆，不會動到其他曲子。曲風決定曲目列表的分組，伴奏型態是和弦循環預設的節奏。曲名、調性、速度一律寫在譜裡（`T:`、`K:`、`Q:`）。

**新增一首曲目**
網站只讀 `scores/` 裡的 `.abc` 檔。MuseScore 的 MXL 只是「匯入格式」：先在網站上轉成 ABC，再把 ABC 存進 GitHub。

1. 在 MuseScore（或 Finale、Sibelius、Dorico）完成 Lead Sheet：旋律＋**和弦記號（Chord Symbol）**，段落用**排練記號（Rehearsal Mark）** A、B…。
2. 匯出：MuseScore 選「檔案 → 匯出 → MusicXML（.mxl）」。
3. 打開網站樂譜頁最下方的「**新增／編輯樂譜**」，把 .mxl 拖進去：
   - 會轉成可以直接修改的 ABC 文字，下面有即時預覽；曲目列表最上面也會多一首「預覽」，可以試聽、移調、試和弦循環。
   - 常改的地方：`K:` 調性（小調要寫 `K:Em`，MuseScore 常常沒標大小調）、`C:` 作曲者、`Q:1/4=120` 速度。
   - 檔名會依曲名自動填好（英文小寫和連字號，例如 `autumn-leaves`）。檔名就是曲目代號，用於 `event.json` 的 setlist 與網址。
4. 按「**儲存到網站**」。（還沒設定金鑰的裝置，可以按「在 GitHub 建立這個檔案」：GitHub 會打開新增檔案的頁面，檔名和內容都已經填好，按 **Commit changes** 就完成。）
5. 大約一分鐘後就會出現在網站上。曲名、調性、拍號、速度都從 ABC 讀取（速度是 `Q:1/4=120` 那行）。
6. （選填）存檔前在「曲目資訊」填曲風、副標、伴奏型態、參考連結、練習提示，會一起存進 `data/songs.json`。之後也可以隨時用「✎ 編輯這首」修改。沒填曲風的曲子放在曲目列表的「未分類」。

也可以照舊到 GitHub 打開 `scores/<id>.abc`，按鉛筆圖示直接改。

**MXL 轉換支援**：調號、拍號、速度、高音／低音譜號、臨時記號、附點、三連音等連音、延音線、和聲音、和弦記號（含 b9、#11、轉位低音）、排練記號 → 段落、反覆記號與 1./2. 房、終止線、文字標示、弱起小節、曲中換調、八分音符的 beam（照 MuseScore 裡的設定）。
**不支援／會略過**：只取第一個樂器的第一個聲部（多聲部、鋼琴左手會略過）、歌詞、力度、倚音。移調樂器（例如 Bb 單簧管分譜）請匯出**音樂會音高（Concert Pitch）**版本。

也可以直接寫 ABC：在 `scores/` 新增 `<id>.abc`，例如：
   ```
   X:5
   T:Autumn Leaves
   M:4/4
   L:1/4
   Q:1/4=120
   K:Gm
   P:A
   |: "Cm7"z G A B | "F7"e4 | ... |1 "D7"... :|2 "D7"... ||
   P:B
   ...
   ```
   - `K:` 決定原調（網站自動顯示「原調：G minor」）
   - `"Cm7"` 這種和弦記號會被「和弦循環伴奏」自動讀取
   - `P:A`、`P:B` 是段落標記，會出現在譜上、Form 段落地圖與循環段落按鈕
   - `|:`、`:|` 是反覆記號，`[1`、`[2`（或 `|1`、`:|2`）是第 1、2 房。和弦格會照譜畫出反覆記號和房的括線，和弦循環會照實際順序彈（第一次走 1 房，回到反覆起點，第二次走 2 房）
   - 寫完可以先貼到 <https://editor.drawthedots.com> 檢查

`scores/` 裡如果放了 .mxl，網站會略過它（部署紀錄裡會出現警告）。檔名以 `_` 開頭的 .abc 也會被略過，可以用來暫時下架一首歌。

> ⚠️ 版權提醒：仍在版權保護期的歌曲，建議只放和弦進行與結構（或很短的動機），完整旋律請連到官方影音。

### 新增或修改練習（Lick、音階模進、琶音）

**在網站上**：到「練習」頁，按列表下方的「**＋ 新增練習**」，或在練習下方按「**✎ 編輯這個練習**」。
- 上面寫 ABC（速度 `Q:`、調性 `K:`；和弦寫在音符前的引號裡，例如 `"Am6"`，播放時會一起伴奏），下面的表單填分類、難度、風格、中英文說明。
- 改了上方的譜會即時跟著變，按「儲存到網站」就會存進 `practice/<檔名>.abc`。
- 金鑰和樂譜頁共用：同一台裝置設定過一次就好。
- 跟樂譜一樣，如果 GitHub 上的檔案在你打開之後被改過，網站會停下來不蓋掉。

**直接改檔案**也可以：每個練習是 `practice/` 裡的一個 `.abc` 檔，分類、風格、難度、說明寫在檔頭的註解行（`%` 開頭，不影響譜面）：

```
X:1
T:Am6 Arpeggio
%type: arpeggio
%style: Gypsy Jazz, Blues
%level: 1
%note: 中文說明
%note-en: English description
M:4/4
L:1/8
Q:1/4=90
K:Am
"Am6"A,CE^F Ace^f | a^fec A^FEC |]
```

- `type`（列表依這個分組）：`lick`（樂句）、`scale`（音階模進）、`diatonic`（順接和弦）、`arpeggio`（琶音）、`rhythm`（節奏）、`technique`（技巧）、`other`。
- `level`：`1` 入門、`2` 中級、`3` 進階。
- `style`：可以填好幾個，用逗號分開；練習頁上方的篩選按鈕就是從這裡來的。

**練習頁的功能**
- 循環播放沒有空檔；「調性」選 12 個調時，會依五度圈（C F B♭ E♭…）或每次升半音自動換調，譜面也會跟著換，「每個調」設定每個調重複幾次。會低於吉他最低音 E 的調，自動改成高八度。
- 速度可以隨時調（播放中也可以），節拍器、預備拍可以開關；空白鍵開始／停止。
- 一個練習可以有好幾段：在 ABC 裡每段前面加一行 `P:段落名稱`，練習頁就會出現段落按鈕，可以只練其中一段。
- 網址會記住練習、樂器、移調、段落，可以直接分享。

### 新增吉他和弦
`data/chords.json` 的 `open.easy`（簡單）或 `open.medium`（中等）加一筆，例如 `{ "name": "Am", "frets": "x 0 2 2 1 0", "fingers": "0 0 2 3 1 0" }`。由第 6 弦寫到第 1 弦，`x` 不彈、`0` 空弦。
目前支援的和弦種類：大三、`m`、`maj7`、`7`、`m7`、`m7b5`、`dim7`、`m(maj7)`。三和弦轉位、drop 2、drop 3 由 `assets/js/guitar-chords.js` 依音程算出，不用手寫。

### 新增外部小工具
在 `data/tools.json` 加一筆 `"type": "external"`，填 `title`、`href`、`description`、`tags`、`source`，英文寫在 `"en": { "title": …, "description": …, "tags": [ … ] }`。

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
   - `category` 可寫：樂理知識、合奏心法、吉他、提琴、鍵盤、管樂與口琴、打擊與 Cajón、人聲、其他（分類清單在 `data/blog-categories.json`；英文名稱如 `Guitar`、`Strings` 也可以）。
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

### 英文文章
- 檔名加上 `.en`：`la-pompe-basics.en.md` 就是 `la-pompe-basics.md` 的英文版。兩篇會自動配對，文章頁上會出現「Read in English → / 閱讀中文版 →」的連結。
- 英文版網誌列表會顯示英文版；沒有英文版的文章照樣列出，旁邊標「中文」。中文版列表也一樣。
- 只有英文、沒有中文版的文章，也用 `.en.md` 結尾即可。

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
- 手機、平板、電腦的五線譜都照譜檔換行（一行四小節）。手機上字會比較小，橫拿手機或用兩指放大會比較好讀。
- 網誌是前端渲染 Markdown，搜尋引擎收錄較弱；若之後重視 SEO，可遷移到 Astro / Eleventy 等靜態網站產生器，`posts/*.md` 可直接沿用。
