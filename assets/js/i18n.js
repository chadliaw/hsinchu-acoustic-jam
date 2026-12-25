// 中英文切換。
// - 語言來源：網址 ?lang=en / ?lang=zh → 上次選擇（localStorage）→ 瀏覽器語言。
// - 頁面上的固定文字：<span data-i18n="key"></span>（純文字）或 data-i18n-html（含連結、粗體）。
// - 程式裡的文字：t('key', { 變數 })。
// - 資料檔（event.json、songs.json、tools.json…）的英文寫在每筆資料的 "en": { … } 裡，用 pick() 取用。

const STORE = 'hsj-lang';

function detect() {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (fromUrl === 'en' || fromUrl === 'zh') {
    try { localStorage.setItem(STORE, fromUrl); } catch { /* 無痕模式 */ }
    return fromUrl;
  }
  try {
    const saved = localStorage.getItem(STORE);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch { /* 無痕模式 */ }
  return (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export const lang = detect();
document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';

export function setLang(next) {
  try { localStorage.setItem(STORE, next); } catch { /* 無痕模式 */ }
  // 網址有 #錨點 時直接改 location.href 不會重新載入，所以改用 reload
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  history.replaceState(null, '', url);
  location.reload();
}

/** 資料檔的英文覆寫：{ title: '中文', en: { title: 'English' } } → 依目前語言合併 */
export function pick(obj) {
  if (!obj || lang === 'zh' || !obj.en) return obj;
  return { ...obj, ...obj.en };
}

const STRINGS = {
  // ===== 共用版面 =====
  'site.name': ['Hsinchu Acoustic Jam', 'Hsinchu Acoustic Jam'],
  'site.tagline': ['新竹的不插電 Jam。看同一份譜，輪流伴奏和 Solo。', 'An acoustic jam in Hsinchu. One chart, everyone takes turns comping and soloing.'],
  'nav.home': ['本期聚會', 'Next jam'],
  'nav.scores': ['樂譜', 'Charts'],
  'nav.practice': ['練習', 'Practice'],
  'nav.chords': ['和弦', 'Chords'],
  // ===== 練習頁 =====
  'practice.title': ['練習', 'Practice'],
  'practice.intro': ['Lick、音階模進、琶音……每個練習都能循環播放、自動跑 12 個調，也能調整速度。', 'Licks, scale patterns, arpeggios… Loop any exercise, run it through all 12 keys, and change the tempo.'],
  'practice.list': ['練習', 'Exercise'],
  'practice.all': ['全部', 'All'],
  'practice.empty': ['沒有符合條件的練習。', 'No exercises match.'],
  'practice.loadFailed': ['練習清單載入失敗：{msg}', 'Couldn’t load the exercises: {msg}'],
  'practice.type.lick': ['樂句 Lick', 'Licks'],
  'practice.type.scale': ['音階模進', 'Scale patterns'],
  'practice.type.diatonic': ['順接和弦', 'Diatonic chords'],
  'practice.section': ['段落', 'Section'],
  'practice.whole': ['全部', 'All'],
  'practice.type.arpeggio': ['琶音', 'Arpeggios'],
  'practice.type.rhythm': ['節奏', 'Rhythm'],
  'practice.type.technique': ['技巧', 'Technique'],
  'practice.type.other': ['其他', 'Other'],
  'practice.level.0': ['未分級', 'Any level'],
  'practice.level.1': ['入門', 'Beginner'],
  'practice.level.2': ['中級', 'Intermediate'],
  'practice.level.3': ['進階', 'Advanced'],
  'practice.keys': ['調性', 'Keys'],
  'practice.keysOne': ['只練目前的調', 'Current key only'],
  'practice.keysFourths': ['12 個調（五度圈：C F B♭ E♭…）', 'All 12 keys (cycle of 4ths: C F B♭ E♭…)'],
  'practice.keysChromatic': ['12 個調（每次升半音）', 'All 12 keys (up by half steps)'],
  'practice.repeats': ['每個調', 'Each key'],
  'practice.repeatsUnit': ['次', 'times'],
  'practice.click': ['節拍器', 'Click'],
  'practice.play': ['開始練習', 'Start'],
  'practice.stop': ['停止', 'Stop'],
  'practice.preparing': ['準備音色中…', 'Loading sounds…'],
  'practice.countingIn': ['預備拍……', 'Count-in…'],
  'practice.nowKey': ['現在：<b>{key}</b>（第 {n} / {total} 個調）　下一個：{next}', 'Now: <b>{key}</b> (key {n} of {total})   Next: {next}'],
  'practice.nowLoop': ['循環播放中：<b>{key}</b>', 'Looping in <b>{key}</b>'],
  'practice.editThis': ['✎ 編輯這個練習', '✎ Edit this exercise'],
  'practice.new': ['＋ 新增練習', '+ Add an exercise'],
  'practice.newTitle': ['新增練習', 'New exercise'],
  'practice.editing': ['正在編輯', 'Editing'],
  'practice.editorHelp': ['用 ABC 寫譜，改了上面的譜就會跟著變。速度寫在 <code>Q:</code>、調性寫在 <code>K:</code>；和弦寫在音符前的引號裡，例如 <code>"Am6"</code>，播放時會一起伴奏。', 'Write the music in ABC; the exercise above updates as you type. Tempo goes in <code>Q:</code> and key in <code>K:</code>. Put chords in quotes before a note, e.g. <code>"Am6"</code>; they’re played along.'],
  'practice.info': ['練習資訊', 'Exercise info'],
  'practice.type': ['分類', 'Type'],
  'practice.level': ['難度', 'Level'],
  'practice.style': ['風格（可以填好幾個，用逗號分開）', 'Styles (comma-separated)'],
  'practice.stylePh': ['例如：Gypsy Jazz, Blues', 'e.g. Gypsy Jazz, Blues'],
  'practice.note': ['說明（中文）', 'Description (Chinese)'],
  'practice.noteEn': ['說明（英文）', 'Description (English)'],
  'practice.template': ['X:1\nT:New Lick\nM:4/4\nL:1/8\nQ:1/4=100\nK:C\n"C"CDEF GABc | c8 |]\n', 'X:1\nT:New Lick\nM:4/4\nL:1/8\nQ:1/4=100\nK:C\n"C"CDEF GABc | c8 |]\n'],
  'practice.previewTag': ['預覽', 'Preview'],
  'practice.abcOk': ['✓ {bars} 小節，原調 {key}', '✓ {bars} bars, original key {key}'],
  'practice.abcBad': ['✗ 這段 ABC 看起來有問題：{msg}', '✗ This ABC looks wrong: {msg}'],
  'practice.nameOk': ['分享連結會是 practice.html?ex={name}', 'Its link will be practice.html?ex={name}'],
  'practice.nameExists': ['已經有一個叫 {name} 的練習了，請換個檔名。', 'There is already an exercise called {name}. Pick another name.'],
  'practice.fixedName': ['編輯現有練習時不能改檔名。', 'The file name can\'t change while editing an existing exercise.'],
  'nav.tools': ['小工具', 'Tools'],
  'nav.blog': ['網誌', 'Journal'],
  'nav.signup': ['報名', 'Sign up'],
  'nav.switch': ['English', '中文'],
  'footer.credit': ['樂譜以 ABCjs 繪製。', 'Notation rendered with ABCjs.'],
  'common.close': ['關閉', 'Close'],
  'common.loading': ['載入中…', 'Loading…'],
  'common.loadFailed': ['無法載入 {path}（HTTP {status}）', 'Could not load {path} (HTTP {status})'],
  'common.bars': ['{n} 小節', '{n} bars'],
  'common.barsPlayed': ['{n} 小節（含反覆共 {played} 小節）', '{n} bars ({played} with repeats)'],
  'common.bar': ['小節', 'bar'],

  // ===== 聚會資訊 =====
  'event.open': ['報名中', 'Open for sign-ups'],
  'event.closed': ['已額滿', 'Full'],
  'event.when': ['時間', 'When'],
  'event.where': ['地點', 'Where'],
  'event.players': ['人數', 'Players'],
  'event.wanted': ['招募', 'Wanted'],
  'event.setlist': ['曲目', 'Setlist'],
  'event.capacity': ['{min} – {max} 人', '{min} – {max} players'],
  'event.list': ['、', ', '],

  // ===== 報名彈窗 =====
  'modal.title': ['報名 {volume}', 'Sign up for {volume}'],
  'modal.body': [
    '這次限 {max} 人，讓每個人都輪得到 Solo，音量也比較平衡。報名前請先看過本期 {n} 首曲目的譜，至少準備好其中 {min} 首。',
    'We cap it at {max} players so everyone gets a solo and the volume stays balanced. Please look through this round\'s {n} charts before signing up, and have at least {min} of them ready.',
  ],
  'modal.form': ['填寫報名表 ↗', 'Open the sign-up form ↗'],
  'modal.charts': ['先去看譜', 'Look at the charts first'],

  // ===== 首頁 =====
  'home.title': ['首頁', 'Home'],
  'home.sub': ['新竹不插電即興聚會', 'Acoustic jam session in Hsinchu'],
  'home.intro': [
    '大家看同一份 Lead Sheet、照著 Form 走，輪流伴奏和 Solo。不是表演，也不是各彈各的 Jam。',
    'We read from the same lead sheet, follow the form, and take turns comping and soloing. Not a gig, and not a free-for-all.',
  ],
  'home.signup': ['填報名表', 'Sign up'],
  'home.seeCharts': ['看譜', 'See the charts'],
  'home.setlist': ['本期曲目', 'Setlist'],
  'home.journal': ['網誌', 'Journal'],
  'home.allPosts': ['全部文章 →', 'All posts →'],
  'home.rules': ['現場怎麼玩', 'How the jam works'],
  'home.rule1.t': ['照著 Form 走', 'Follow the form'],
  'home.rule1.p': [
    '心裡數小節。伴奏時找不到旋律也沒關係，守住每一輪的第一拍和換和弦的位置，整團就不會散。',
    'Count the bars in your head. If you lose the melody while comping, hold on to beat one and the chord changes, and the band stays together.',
  ],
  'home.rule2.t': ['輪流', 'Take turns'],
  'home.rule2.p': [
    'Head → 每人 Solo 一到兩輪 → 四小節輪奏 → Head。不想 Solo 就搖頭，下一位接上。',
    'Head → everyone solos for one or two choruses → trade fours → head. Don\'t want to solo? Shake your head and the next player takes it.',
  ],
  'home.rule3.t': ['讓出空間', 'Leave space'],
  'home.rule3.p': [
    '別人 Solo 時，伴奏音量放小、彈少一點。輪到你的時候，大家也會讓給你。',
    'When someone solos, comp quieter and play less. They\'ll do the same for you.',
  ],
  'home.rule4.t': ['用眼神溝通', 'Use your eyes'],
  'home.rule4.p': [
    'Solo 最後兩小節看向下一位、點個頭。要回主旋律時，指一下頭頂（Head）。',
    'In the last two bars of your solo, look at the next player and nod. To go back to the head, point at the top of your head.',
  ],
  'home.contents': ['目錄', 'Contents'],
  'home.c.scores': ['可移調、可試聽，和弦可以循環播放', 'Transposable, playable, with a chord looper'],
  'home.c.practice': ['Lick、音階模進、琶音，12 個調循環練', 'Licks, scale patterns and arpeggios in all 12 keys'],
  'home.c.chords': ['開放和弦、封閉和弦、drop 2 的按法', 'Open, barre and drop 2 shapes'],
  'home.c.tools': ['五度圈、音階查詢、節拍器', 'Circle of fifths, scale finder, metronome'],
  'home.c.blog': ['樂理、合奏心法、樂器教學', 'Theory, playing together, instrument lessons'],

  // ===== 樂譜頁 =====
  'scores.title': ['樂譜', 'Charts'],
  'scores.intro': [
    '每首都能移調、切換成 Bb / Eb 樂器譜、試聽，也能循環播放和弦來練習。',
    'Every chart can be transposed, switched to a Bb or Eb part, played back, and looped for practice.',
  ],
  'scores.note': [
    '「樂器」只改譜面，不改聲音；「Key」才會改變整團實際演奏的調。網址會記住設定，可以直接貼到群組。',
    '“Part” changes only the written notes, not the sound. “Key” changes the key the whole band plays in. The URL keeps your settings, so you can paste it into the group chat.',
  ],
  'scores.part': ['樂器', 'Part'],
  'scores.key': ['Key', 'Key'],
  'scores.down': ['降半音', 'Down a semitone'],
  'scores.up': ['升半音', 'Up a semitone'],
  'scores.reset': ['回到原調', 'Back to the original key'],
  'scores.play': ['試聽', 'Play'],
  'scores.stop': ['停止', 'Stop'],
  'scores.originalKey': ['原調 {key}', 'Original key {key}'],
  'scores.form': ['{n} 小節', '{n} bars'],
  'scores.youtube': ['YouTube 參考 ↗', 'YouTube ↗'],
  'scores.formMap': ['段落', 'Form'],
  'scores.currentKey': ['目前調性：<b>{key}</b>', 'Key: <b>{key}</b>'],
  'scores.transposed': [
    '實際發聲：<b>{concert}</b>　{part} 譜面：<b>{written}</b>（{hint}）',
    'Sounds in <b>{concert}</b>　{part} part written in <b>{written}</b> ({hint})',
  ],
  'scores.download': ['下載原始譜檔（{ext}）', 'Download the source file ({ext})'],
  'scores.comping': ['伴奏', 'Comping'],
  'scores.solo': ['Solo 與 Form', 'Soloing and form'],
  'scores.noEngine': ['樂譜引擎（ABCjs）還沒載入，可能是網路連線受限。', 'The notation engine (ABCjs) hasn\'t loaded. Your connection may be blocking it.'],
  'scores.noAudio': ['這個瀏覽器不支援試聽，可以改用下方的和弦循環。', 'This browser can\'t play the chart. Try the chord looper below.'],
  'scores.audioFailed': ['音色載入失敗（可能是網路受限），可以先用下方的和弦循環。', 'The instrument sounds didn\'t load (maybe a network issue). Try the chord looper below.'],
  'scores.loadFailed': ['曲庫載入失敗：{msg}', 'Couldn\'t load the charts: {msg}'],
  'scores.localHint': ['如果是直接雙擊打開 HTML 檔，請改用本機伺服器（見 README.md）。', 'If you opened the HTML file directly, run the local server instead (see README.md).'],
  'scores.songFailed': ['《{title}》的譜載入失敗，請稍後再試', 'Couldn\'t load “{title}”. Please try again.'],
  'scores.empty': ['scores/ 資料夾裡還沒有任何曲目', 'There are no charts in the scores/ folder yet'],
  'scores.previewTag': ['預覽', 'Preview'],
  'scores.songs': ['曲目', 'Song'],
  'scores.setlist': ['本期曲目', 'This jam'],
  'scores.noGenre': ['未分類', 'Other'],

  'inst.c': ['吉他、鋼琴、小提琴、長笛、人聲', 'guitar, piano, violin, flute, voice'],
  'inst.bb': ['小號、高音／次中音薩克斯風、單簧管', 'trumpet, soprano/tenor sax, clarinet'],
  'inst.eb': ['中音／上低音薩克斯風', 'alto/baritone sax'],

  // ===== 和弦循環 =====
  'looper.title': ['和弦循環', 'Chord looper'],
  'looper.help': [
    '跟著上方樂譜的曲目和 Key。點一個小節當起點、再點一個當終點，或直接選段落。',
    'Follows the chart and key above. Click one bar for the start and another for the end, or pick a section.',
  ],
  'looper.whole': ['整首', 'Whole tune'],
  'looper.pattern': ['伴奏', 'Pattern'],
  'looper.countIn': ['預備拍', 'Count-in'],
  'looper.start': ['開始循環', 'Start loop'],
  'looper.stop': ['停止循環', 'Stop loop'],
  'looper.counting': ['預備拍 {n} / {total}', 'Count-in {n} / {total}'],
  'looper.pickEnd': ['起點是第 {start} 小節，再點一個終點小節。', 'Start is bar {start}. Now click the end bar.'],
  'looper.range': ['循環：第 {start} – {end} 小節', 'Looping bars {start}–{end}'],
  'looper.pompe': ['La Pompe（吉普賽爵士）', 'La pompe (gypsy jazz)'],
  'looper.strum': ['民謠／流行刷扣', 'Folk / pop strum'],
  'looper.pad': ['抒情長音', 'Ballad pads'],

  // ===== 上傳預覽 =====
  'upload.title': ['新增／編輯樂譜', 'Add or edit a chart'],
  'upload.intro': [
    '網站上的譜一律用 ABC 格式。要改現有的譜，在譜的下方按「✎ 編輯這首」；要新增曲子，把 MuseScore 匯出的 MXL 拖進來，這裡會轉成 ABC。改好按「儲存到網站」，大約一分鐘後就上線。',
    'Every chart on the site is in ABC. To change a chart, click “✎ Edit this chart” under it. To add one, drop in an MXL exported from MuseScore and it is converted to ABC here. Click “Save to the site” and it goes live about a minute later.',
  ],
  'upload.drop': ['把檔案拖到這裡，或點一下選擇檔案', 'Drop a file here, or click to choose one'],
  'upload.formats': ['支援 .mxl、.musicxml、.xml、.abc（MuseScore：檔案 → 匯出 → MusicXML）', 'Accepts .mxl, .musicxml, .xml and .abc (MuseScore: File → Export → MusicXML)'],
  'upload.abcLabel': ['ABC 譜（可以直接修改）', 'ABC (you can edit it)'],
  'upload.abcHelp': [
    '常改的幾行：<code>T:</code> 標題、<code>C:</code> 作曲者、<code>K:</code> 調性（例如 <code>K:Em</code>）、<code>Q:1/4=120</code> 速度、<code>P:A</code> 段落。改完停一下，下面的預覽就會更新。',
    'Lines you may want to change: <code>T:</code> title, <code>C:</code> composer, <code>K:</code> key (e.g. <code>K:Em</code>), <code>Q:1/4=120</code> tempo, <code>P:A</code> section. The preview below updates as you type.',
  ],
  'upload.livePreview': ['預覽', 'Preview'],
  'upload.inList': ['也加到了曲目列表最上面的「預覽」，可以在上方試聽、移調、試和弦循環。', 'It is also at the top of the song list as “Preview”, so you can play it, transpose it and try the chord looper above.'],
  'upload.fileName': ['檔名', 'File name'],
  'upload.nameOk': ['分享連結會是 scores.html?song={name}', 'Its link will be scores.html?song={name}'],
  'upload.nameBad': ['檔名只能用英文小寫、數字和連字號，例如 autumn-leaves', 'Use lowercase letters, numbers and hyphens only, e.g. autumn-leaves'],
  'upload.nameExists': [
    '已經有一首叫 {name} 了。換個檔名；要改那一首，請切到它，在譜的下方按「✎ 編輯這首」。',
    'There is already a chart called {name}. Pick another name, or to change that chart, open it and click “✎ Edit this chart” under the score.',
  ],
  'upload.create': ['在 GitHub 建立這個檔案 ↗', 'Create this file on GitHub ↗'],
  'upload.copy': ['複製 ABC', 'Copy ABC'],
  'upload.copied': ['已複製 ABC', 'ABC copied'],
  'upload.copyFailed': ['瀏覽器不允許複製，請手動選取上面的文字複製', 'Your browser blocked copying. Select the text above and copy it.'],
  'upload.tooLong': ['譜太長，沒辦法直接帶進 GitHub。ABC 已經複製好了，請在 GitHub 的編輯框貼上。', 'The chart is too long to pass to GitHub directly. The ABC is copied; paste it into the editor on GitHub.'],
  'upload.tooLongNoCopy': ['譜太長，沒辦法直接帶進 GitHub。請先按「複製 ABC」，再到 GitHub 的編輯框貼上。', 'The chart is too long to pass to GitHub directly. Click “Copy ABC”, then paste it into the editor on GitHub.'],

  // ===== 編輯樂譜、網站直接存檔 =====
  'editor.editThis': ['✎ 編輯這首', '✎ Edit this chart'],
  'editor.editing': ['正在編輯', 'Editing'],
  'editor.newSong': ['新增曲目', 'New chart'],
  'editor.close': ['結束編輯', 'Close the editor'],
  'editor.previewing': ['預覽已更新：{key}，{bars} 小節。上方的譜和和弦循環也會跟著變（還沒存檔）。', 'Preview updated: {key}, {bars} bars. The score and chord looper above follow your edits (not saved yet).'],
  'editor.fixedName': ['編輯現有曲目時不能改檔名。', 'The file name can\'t change while editing an existing chart.'],
  'editor.save': ['儲存到網站', 'Save to the site'],
  'editor.saveNeedsToken': ['儲存到網站（要先設定）', 'Save to the site (set up first)'],
  'editor.revert': ['還原', 'Undo my changes'],
  'editor.editOnGitHub': ['改到 GitHub 上編輯 ↗', 'Edit on GitHub instead ↗'],
  'editor.pasteOnGitHub': ['ABC 已經複製好了：在 GitHub 的編輯框全選後貼上，再按 Commit changes。', 'The ABC is copied. On GitHub, select all in the editor, paste, then click Commit changes.'],
  'editor.saving': ['儲存中…', 'Saving…'],
  'editor.saved': ['已儲存。大約一分鐘後網站就會更新（其他人可能要重新整理）。', 'Saved. The site updates in about a minute (others may need to refresh).'],
  'editor.savedToast': ['已儲存到網站', 'Saved to the site'],
  'editor.viewCommit': ['看這次的修改 ↗', 'See the change ↗'],
  'editor.noChanges': ['沒有修改，不用儲存。', 'Nothing changed, so there\'s nothing to save.'],
  'editor.reverted': ['已還原成打開時的樣子。', 'Back to how it was when you opened it.'],
  'editor.needToken': ['這台裝置還不能直接存檔：請先在下方設定 GitHub 金鑰（只要一次）。或用「GitHub」按鈕到 GitHub 上存。', 'This device can\'t save yet. Set up a GitHub key below (once), or use the GitHub button to save there.'],
  'editor.confirmDiscard': ['還有沒儲存的修改，確定要放棄嗎？', 'You have unsaved changes. Discard them?'],
  'editor.errToken': ['GitHub 金鑰無效或已過期，請在下方重新設定。', 'The GitHub key is invalid or has expired. Set it up again below.'],
  'editor.errPermission': ['這把金鑰沒有這個 repo 的寫入權限。建立金鑰時要選這個 repo，並把 Contents 設成 Read and write。', 'This key can\'t write to this repository. When creating it, pick this repository and set Contents to Read and write.'],
  'editor.errConflict': ['存檔時和 GitHub 上的版本衝突。請重新整理頁面再改一次。', 'Your save conflicted with the version on GitHub. Refresh the page and try again.'],
  'editor.errChanged': ['GitHub 上的這首在你打開之後被改過了（可能是別人剛存，或剛部署還沒更新）。為了不蓋掉別人的修改，這次沒有存。請先按「複製 ABC」保留你的版本，等一分鐘重新整理後再改。', 'This chart changed on GitHub after you opened it (someone saved, or a deploy is still running). To avoid overwriting it, nothing was saved. Click “Copy ABC” to keep your version, wait a minute, refresh and try again.'],
  'editor.errExists': ['GitHub 上已經有 {name} 了（可能還沒部署到網站）。請換個檔名。', '{name} already exists on GitHub (it may not be on the site yet). Pick another name.'],
  'editor.errMissing': ['GitHub 上找不到 {path}。', '{path} isn\'t on GitHub.'],
  'editor.errOther': ['GitHub 回應錯誤（{status}）：{detail}', 'GitHub returned an error ({status}): {detail}'],
  'editor.errNetwork': ['連不上 GitHub，請檢查網路後再試一次。', 'Couldn\'t reach GitHub. Check your connection and try again.'],
  'editor.tokenTitle': ['網站存檔設定（GitHub 金鑰）', 'Saving from the site (GitHub key)'],
  'editor.tokenSet': ['✓ 這台裝置已設定', '✓ Set up on this device'],
  'editor.tokenNotSet': ['尚未設定', 'Not set up'],
  'editor.tokenWhy': [
    '網站本身沒有伺服器，存檔是直接寫進 GitHub。所以每位編輯者要在自己的瀏覽器裡放一把「只能改這個網站內容」的 GitHub 金鑰，只要設定一次：',
    'The site has no server of its own, so saving writes straight to GitHub. Each editor keeps a GitHub key in their own browser that can only change this site\'s files. You only set it up once:',
  ],
  'editor.tokenSteps': [
    '<li>打開 <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub 的建立金鑰頁面 ↗</a>（要先登入 GitHub）。</li>' +
    '<li><b>Token name</b> 隨便取，例如「jam 網站」。<b>Expiration</b> 選一年（到期再建一把新的）。</li>' +
    '<li><b>Repository access</b> 選 <b>Only select repositories</b>，選 <code>{repo}</code>。</li>' +
    '<li><b>Permissions</b> 裡加上 <b>Contents</b>，設成 <b>Read and write</b>。其他都不用開。</li>' +
    '<li>按 <b>Generate token</b>，複製那串 <code>github_pat_…</code>，貼到下面按「儲存金鑰」。</li>',
    '<li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub\'s new-token page ↗</a> (sign in to GitHub first).</li>' +
    '<li>Give it any <b>Token name</b>, e.g. “jam site”. Set <b>Expiration</b> to a year (make a new one when it expires).</li>' +
    '<li>Under <b>Repository access</b>, choose <b>Only select repositories</b> and pick <code>{repo}</code>.</li>' +
    '<li>Under <b>Permissions</b>, add <b>Contents</b> and set it to <b>Read and write</b>. Nothing else is needed.</li>' +
    '<li>Click <b>Generate token</b>, copy the <code>github_pat_…</code> string, paste it below and click “Save key”.</li>',
  ],
  'editor.tokenSave': ['儲存金鑰', 'Save key'],
  'editor.tokenClear': ['從這台裝置移除', 'Remove from this device'],
  'editor.tokenChecking': ['檢查金鑰中…', 'Checking the key…'],
  'editor.tokenOk': ['金鑰可以用了。現在可以直接按「儲存到網站」。', 'The key works. You can now click “Save to the site”.'],
  'editor.tokenCleared': ['已從這台裝置移除金鑰。', 'The key was removed from this device.'],
  'editor.tokenNote': [
    '金鑰只存在這台裝置的這個瀏覽器裡，不會放進網站，別人看不到。換電腦或手機要再貼一次。不要把金鑰傳給別人或貼到群組；不小心外流的話，到 GitHub 的同一個頁面把它刪掉就好。',
    'The key stays in this browser on this device. It is never put on the site and nobody else can see it. Paste it again on another computer or phone. Don\'t share it or post it in the group chat; if it leaks, delete it on the same GitHub page.',
  ],

  // ===== 曲目資訊（data/songs.json） =====
  'meta.title': ['曲目資訊', 'Song info'],
  'meta.help': [
    '曲風決定曲目列表的分組；伴奏型態是和弦循環預設的節奏。全部選填，和譜一起按「儲存到網站」。曲名、調性、速度請在上面的 ABC 改（T:、K:、Q:）。',
    'The genre sets which group the song is in on the list; the comping style is the chord looper\'s default rhythm. Everything is optional and saves with the chart. Change the title, key and tempo in the ABC above (T:, K:, Q:).',
  ],
  'meta.genre': ['曲風（分類）', 'Genre (group)'],
  'meta.feel': ['和弦循環的伴奏型態', 'Chord looper style'],
  'meta.feelDefault': ['預設（民謠刷扣）', 'Default (folk / pop strum)'],
  'meta.subtitle': ['副標（中文；沒填就顯示作曲者）', 'Subtitle in Chinese (shows the composer if empty)'],
  'meta.subtitleEn': ['副標（英文版）', 'Subtitle in English'],
  'meta.reference': ['參考連結（YouTube 等）', 'Reference link (YouTube etc.)'],
  'meta.comping': ['伴奏提示（中文）', 'Comping tip (Chinese)'],
  'meta.compingEn': ['伴奏提示（英文版）', 'Comping tip (English)'],
  'meta.solo': ['Solo 與 Form 提示（中文）', 'Soloing and form tip (Chinese)'],
  'meta.soloEn': ['Solo 與 Form 提示（英文版）', 'Soloing and form tip (English)'],
  'meta.badUrl': ['參考連結要是 https:// 開頭的網址', 'The reference link must be a web address starting with https://'],
  'meta.errChanged': [
    '這首的曲目資訊在你打開之後，GitHub 上被改過了。為了不蓋掉別人的修改，這次沒有存。請記下你的修改，等一分鐘重新整理後再改。',
    'This song\'s info changed on GitHub after you opened it. To avoid overwriting it, nothing was saved. Note your changes, wait a minute, refresh and try again.',
  ],
  'meta.errBroken': [
    'GitHub 上的 data/songs.json 格式有誤，網站沒辦法安全地修改它。請到 GitHub 修正後再試。',
    'data/songs.json on GitHub isn\'t valid JSON, so the site can\'t safely change it. Fix it on GitHub and try again.',
  ],
  'meta.partial': ['譜已經存好了，但曲目資訊沒有存：{msg}', 'The chart was saved, but the song info wasn\'t: {msg}'],
  'upload.downloadAbc': ['下載 .abc', 'Download .abc'],
  'upload.converting': ['正在轉換 {name}…', 'Converting {name}…'],
  'upload.done': ['轉換完成：《{title}》，{key}，{bars} 小節。', 'Converted “{title}”: {key}, {bars} bars.'],
  'upload.failed': ['轉換失敗：{msg}', 'Conversion failed: {msg}'],
  'upload.downloaded': ['已下載 ABC 檔', 'ABC file downloaded'],

  // ===== 小工具頁 =====
  'tools.title': ['小工具', 'Tools'],
  'tools.intro': [
    '本站做的練習工具，加上夥伴推薦的外部工具。想推薦工具，在 <code>data/tools.json</code> 加一筆就好。',
    'Practice tools built for this site, plus outside tools our members recommend. To add one, add an entry to <code>data/tools.json</code>.',
  ],
  'tools.native': ['本站', 'On this site'],
  'tools.external': ['外部 ↗', 'External ↗'],
  'tools.source': ['來源：{src}', 'From {src}'],
  'tools.circle': ['五度圈', 'Circle of fifths'],
  'tools.circleIntro': ['外圈是大調，內圈是關係小調。點一格會切換過去，並播放主和弦。', 'Major keys on the outside, relative minors on the inside. Click a segment to select it and hear the tonic chord.'],
  'tools.scales': ['音階查詢', 'Scale finder'],
  'tools.scalesIntro': ['音名照樂理拼寫，例如 A Altered 寫成 B♯ 而不是 C，方便對照五線譜。', 'Notes are spelled correctly, so A altered shows B♯ rather than C and matches what you see on the staff.'],
  'tools.metronome': ['節拍器', 'Metronome'],
  'tools.setlistBpm': ['套用本期曲目速度', 'Use a setlist tempo'],
  'tools.start': ['開始', 'Start'],
  'tools.stop': ['停止', 'Stop'],
  'tools.applied': ['已套用：{name}', 'Set to {name}'],
  'tools.loadFailed': ['曲目資料載入失敗', 'Couldn\'t load the setlist'],

  'cof.legendTonic': ['主調', 'Home key'],
  'cof.legendNear': ['順階和弦（IV、V、ii、iii、vi）', 'Diatonic chords (IV, V, ii, iii, vi)'],
  'cof.legendDim': ['vii° 的根音', 'Root of vii°'],
  'cof.relative': ['關係調：{key}', 'Relative key: {key}'],
  'cof.chords': ['順階和弦（點一下試聽）', 'Diatonic chords (click to hear)'],
  'cof.harmonic': ['虛線框的 V7 來自和聲小調（升高第 7 音），是小調裡最常用的屬和弦。', 'The dashed V7 comes from harmonic minor (raised 7th). It\'s the usual dominant chord in a minor key.'],
  'cof.progressions': ['常用進行', 'Common progressions'],
  'cof.tip': [
    '讀圖訣竅：順時針走一格＝升五度（多一個 ♯）。相鄰的三個大調就是 <b>IV – I – V</b>，它們的關係小調在內圈同一個位置。移調時，整個進行在圈上轉動就好。',
    'Reading the circle: one step clockwise is up a fifth (one more ♯). Three neighbouring major keys are <b>IV – I – V</b>, with their relative minors directly inside. To transpose, rotate the whole progression around the circle.',
  ],
  'cof.p1': ['I – V – vi – IV（流行／民謠）', 'I – V – vi – IV (pop / folk)'],
  'cof.p2': ['ii – V – I（爵士基本句）', 'ii – V – I (the jazz cadence)'],
  'cof.p3': ['I – vi – ii – V（Rhythm Changes）', 'I – vi – ii – V (rhythm changes)'],
  'cof.p4': ['i – iv – V7 – i（小調／吉普賽）', 'i – iv – V7 – i (minor / gypsy)'],
  'cof.noSig': ['沒有升降記號', 'No sharps or flats'],
  'cof.sharps': ['{n} 個升記號：{list}', '{n} sharp(s): {list}'],
  'cof.flats': ['{n} 個降記號：{list}', '{n} flat(s): {list}'],

  'sf.root': ['主音', 'Root'],
  'sf.scale': ['音階', 'Scale'],
  'sf.names': ['音名', 'Notes'],
  'sf.degrees': ['級數', 'Degrees'],
  'sf.play': ['上下行試聽', 'Play up and down'],
  'sf.chords': ['適用和弦', 'Use over'],
  'sf.tip': ['即興提示', 'Tip'],
  'sf.keyboard': ['鍵盤', 'Keyboard'],
  'sf.fretboard': ['吉他指板（標準調音，點音符可試聽）', 'Guitar fretboard (standard tuning, click a note to hear it)'],

  // ===== 吉他和弦頁 =====
  'chords.title': ['吉他和弦', 'Guitar chords'],
  'chords.intro': ['按難度分類的和弦按法。點一下和弦圖可以試聽，紅色圓點是根音。', 'Chord shapes sorted by difficulty. Click a diagram to hear it. Red dots are root notes.'],
  'chords.level.easy': ['簡單', 'Easy'],
  'chords.level.medium': ['中等', 'Intermediate'],
  'chords.dots': ['圓點顯示', 'Dots show'],
  'chords.dots.finger': ['手指', 'Fingers'],
  'chords.dots.degree': ['級數', 'Degrees'],
  'chords.dots.note': ['音名', 'Notes'],
  'chords.root': ['根音', 'Root'],
  'chords.quality': ['和弦', 'Chord'],
  'chords.maj': ['大三和弦', 'Major'],
  'chords.m': ['小三和弦', 'Minor'],
  'chords.strings': ['第 {n} 弦', 'Strings {n}'],
  'chords.shape': ['{shape} 指型 · 根音在第 {n} 弦', '{shape} shape · root on string {n}'],
  'chords.inv0': ['原位', 'Root position'],
  'chords.inv1': ['第一轉位', '1st inversion'],
  'chords.inv2': ['第二轉位', '2nd inversion'],
  'chords.inv3': ['第三轉位', '3rd inversion'],
  'chords.open': ['開放和弦', 'Open chords'],
  'chords.openNote': ['用到空弦的基本按法。× 是不彈的弦，○ 是空弦；1 食指、2 中指、3 無名指、4 小指。F 是只彈四條弦的簡化按法。', 'The basic shapes that use open strings. × means don’t play the string, ○ means play it open. 1 is the index finger, 4 the little finger. F is the simplified four-string version.'],
  'chords.barre': ['封閉和弦', 'Barre chords'],
  'chords.barreNote': ['把開放的 E、Em、A、Am 往上移，食指橫按代替空弦。換根音只要整個指型平移。', 'Open E, Em, A and Am moved up the neck, with the index finger barring in place of the open strings. Slide the whole shape to change the root.'],
  'chords.triads': ['三和弦與轉位', 'Triads and inversions'],
  'chords.triadsNote': ['只按三條弦的小指型。小三和弦就是把大三和弦的 3 音降一格。', 'Small three-string shapes. Lower the 3rd of a major triad by one fret to get the minor.'],
  'chords.open7': ['開放七和弦', 'Open 7th chords'],
  'chords.open7Note': ['用到空弦的七和弦，適合從這裡開始。', '7th chords that use open strings. A good place to start.'],
  'chords.drop2': ['Drop 2', 'Drop 2'],
  'chords.drop2Note': ['1-3-5-7 緊密疊起來在吉他上大多張太開、很難按，所以把由上往下第二個音降八度，四個音就落在相鄰的四條弦上。轉位依最低音命名：最低音是 1 為原位、3 為第一轉位、5 為第二轉位、7 為第三轉位。手指編號是建議，可以換成自己順手的。', 'Stacked closely, 1-3-5-7 is mostly too wide a stretch on guitar. Dropping the second-highest note an octave puts the four notes on four neighbouring strings. Inversions are named by the lowest note: 1 is root position, 3 is 1st, 5 is 2nd and 7 is 3rd inversion. Finger numbers are suggestions, so use what feels comfortable.'],
  'chords.drop3': ['Drop 3', 'Drop 3'],
  'chords.drop3Note': ['把由上往下第三個音降八度。低音和上面三個音之間隔一條不彈的弦，低音清楚，適合伴奏。', 'The third-highest note drops an octave. A muted string separates the bass from the other three notes, so the bass line is clear. Good for comping.'],
  'chords.loadFailed': ['和弦資料載入失敗：{msg}', 'Couldn’t load the chords: {msg}'],

  // ===== 網誌 =====
  'blog.title': ['網誌', 'Journal'],
  'blog.intro': [
    '樂理、合奏心法和各種樂器的教學。文章裡可以放能播放的樂譜。',
    'Music theory, playing together, and lessons for different instruments. Posts can include playable notation.',
  ],
  'blog.all': ['全部', 'All'],
  'blog.empty': ['這個分類還沒有文章。', 'No posts in this category yet.'],
  'blog.back': ['← 網誌', '← Journal'],
  'blog.related': ['同分類文章', 'More in this category'],
  'blog.notFound': ['找不到這篇文章', 'Post not found'],
  'blog.loadFailed': ['文章載入失敗', 'Couldn\'t load this post'],
  'blog.backToList': ['回到網誌列表', 'Back to the journal'],
  'blog.zhOnly': ['中文', '中文'],
  'blog.enOnly': ['English', 'English'],
  'blog.onlyZh': ['', 'This post is only available in Chinese.'],
  'blog.onlyEn': ['這篇文章只有英文版。', ''],
};

/** 取字串，{name} 會換成 vars.name */
export function t(key, vars = {}) {
  const entry = STRINGS[key];
  if (!entry) { console.warn('缺少翻譯：', key); return key; }
  const s = entry[lang === 'en' ? 1 : 0];
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** 把頁面上所有 data-i18n / data-i18n-html / data-i18n-title / data-i18n-aria / data-i18n-placeholder 填上文字 */
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}

/** 依語言格式化日期：2027-01-10 → 2027年1月10日 星期日 / Sunday, January 10, 2027 */
export function formatDate(iso, opts = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'zh-TW', opts).format(d);
}

/** 把文字放進 HTML 前先跳脫 */
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 短日期：12.21 */
export function shortDate(iso) {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[1]}.${m[2]}` : iso;
}
