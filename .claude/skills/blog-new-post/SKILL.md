---
name: blog-new-post
description: Create or edit a blog post in this repo (content/posts/<category>/<slug>.md) with correct frontmatter, category path, media, and the ```music / ```video blocks. Use when the user asks to write, draft, add, move, or fix a post, or to insert music/images/videos into one.
---

# 新增 / 編輯文章

文章是 `content/posts/<分類路徑>/<slug>.md`，build 時被 `frontend/src/lib/posts.ts` 打包。分類路徑決定文章屬於哪個分欄。

## 1. 選分類路徑（只能放在葉節點）

| 分欄 | 路徑 |
| --- | --- |
| Coffee | `coffee` |
| Sport / Badminton | `sport/badminton` |
| Sport / Other | `sport/other` |
| Music | `music` |
| Computer Science / Algorithm | `computer-science/algorithm` |
| Computer Science / MIR | `computer-science/mir` |
| Computer Science / System | `computer-science/system` |
| Computer Science / Others | `computer-science/others` |
| Cooking | `cooking` |
| Art & Craft / Drawing | `art/drawing` |
| Art & Craft / Handcraft | `art/handcraft` |
| Game | `game` |
| Others | `others` |

這張表的真實來源是 `frontend/src/lib/categories.ts`；若兩者不一致，以程式碼為準並更新這張表。不要放在 `sport/`、`computer-science/`、`art/` 這種有子分類的父層，網站不會顯示。

## 2. 檔名（slug）

- 只用英數字、`-`、`_`、中文（後台的驗證規則是 `^[\w\-一-鿿]+$`）
- 優先用英文 kebab-case，例如 `v60-brew-ratio.md`
- 同分類下不可重複；先 `ls content/posts/<分類>/` 確認

## 3. Frontmatter 格式

格式必須和 `frontend/src/lib/frontmatter.ts` 的 `stringifyPost` 一致，字串用 JSON 雙引號，陣列用 JSON：

```markdown
---
title: "文章標題"
date: 2026-10-29
tags: ["標籤一", "標籤二"]
summary: "選填，沒填會自動截取內文"
cover: "media/xxx.jpg"
draft: true
pinned: true
---
內文從這裡開始（不要再寫一個 # 標題，頁面會自動顯示 title）
```

- `title`、`date`（YYYY-MM-DD）、`tags` 必填；`summary`、`cover`、`draft` 沒用到就整行省略
- `draft: true` 的文章不會出現在網站上
- `pinned: true` 置頂：首頁最上方「置頂」區塊顯示，分類頁排最前面，且不重複出現在「最新文章」

## 內文語法

- GitHub Flavored Markdown（表格、task list、刪除線）
- 單一換行會照原樣換行（`remark-breaks`，和 HackMD 一樣）；空一行才是新段落
- 數學式用 KaTeX：行內 `$...$`、獨立區塊 `$$...$$`。內文裡要寫錢字號時用 `\$`
- 不支援 raw HTML（例如 `<u,e,in>` 會被吃掉），角括號放進數學式用 `\langle ... \rangle`，或放在 code 裡
- 數學很多的文章務必寫 `summary`，否則列表卡片的摘要會顯示原始 LaTeX

## 4. 圖片與音檔

- 檔案放 `content/public/media/`，檔名建議 `<timestamp>-<原檔名>`
- 文章內引用 `media/<檔名>`（相對路徑，不要加開頭的 `/`，網站用 HashRouter + `base: './'`）
- 單檔不要超過 50MB（後台上傳的上限，也避免 repo 膨脹）

## 5. 音樂（僅 Music 分類）

需求規定只有 Music 分欄的文章能插入音樂，後台的「插入音樂」按鈕也只在 Music 分類出現。只在 `music` 路徑底下的文章使用：

````markdown
```music
title: 曲名
artist: 演出者
src: media/1730000000000-song.mp3
cover: media/1730000000000-cover.jpg
```
````

- `src` 可以是音檔（mp3/wav/ogg/m4a/flac → 自訂播放器）、YouTube、Spotify（track/album/playlist）、SoundCloud 網址（→ 內嵌 iframe）
- 只有 `src` 必填；`cover` 只對音檔播放器有效
- 解析邏輯在 `frontend/src/components/MusicBlock.tsx`；新增平台支援時改 `detectEmbed`

## 5.4 HackMD 語法（所有分類都可以）

- `:::info` / `:::success` / `:::warning` / `:::danger` … `:::` → 彩色提示框
- `:::spoiler 標題` … `:::` → 可摺疊區塊
- 單獨一行 `[TOC]` → h1–h3 自動目錄（標題 id 由 rehype-slug 產生）
- 巢狀清單：子項目比父項目多縮 2 格或一個 Tab 就好（`1. ` 底下不必縮到 3 格），`preprocessHackmd` 會自動補齊
- Emoji 簡碼 `:smile:`、`:coffee:`、`:+1:`（gemoji / GitHub 名稱，實作在 `frontend/src/lib/emoji.ts`）；不存在的名稱和程式碼裡的會原樣保留
- 實作在 `frontend/src/lib/hackmd.ts`（remark-directive + 自訂外掛）；文中像 `key:value` 這種會被 remark-directive 誤判成 text directive 的寫法會被還原成原文字，不用跳脫

## 5.5 影片（所有分類都可以）

````markdown
```video
src: media/1730000000000-clip.mp4
title: 顯示在影片下方的說明（選填）
poster: media/1730000000000-cover.jpg
```
````

- `src` 可以是影片檔（mp4/webm/mov/m4v/ogv → `<video>` 播放器）、YouTube 或 Vimeo 網址（→ 16:9 iframe）
- 簡寫：`![說明](media/xxx.mp4)`，副檔名是影片時會自動變成播放器
- 影片檔會直接進 repo，單檔上限 50MB；長影片建議放 YouTube 再貼網址
- 解析邏輯在 `frontend/src/components/VideoBlock.tsx`

注意：`others`（頂層「Others」分欄）和 `sport/other`（Sport 底下的 Other）是不同分類。

## 6. 驗證

```bash
cd frontend && npm run build
```

build 成功後可用 `blog-dev` skill 的截圖流程確認 `#/post/<分類路徑>/<slug>` 正常顯示。commit/push 前先問使用者；push 到 main 會自動部署。
