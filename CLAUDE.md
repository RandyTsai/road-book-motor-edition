# 給 AI 助手（Claude）的開發筆記

先讀 `README.md`（專案結構、常見修改）和 `docs/ARCHITECTURE.md`（依賴、狀態、3D 細節）。

## 規則
- 成品是**一個檔案** `index.html`，不能用 `fetch()` 讀外部資料或 CDN。要新增資料，就經過 `build_data.py` 寫進 `data.json`。
- 依賴方向是 `core ← model ← scene ← ui ← main`。`model/` 不碰 DOM，也不碰 three.js。
- 資料或使用者輸入的文字放進 HTML 前，一律經過 `esc()`。連結只允許 `isSafeUrl()`（https）。
- 自訂 shader 的輸出要做 sRGB 轉換（`pow(c, 1/2.2)`），因為 uniform 的顏色是線性空間。
- 改完 `src/` 後執行 `npm run format && npm run build:html`；改了 `scripts/` 或 `data/` 就執行 `npm run build`。
- 驗證方式：用無頭 Chrome 開 `index.html`，等 `window.__ready`，再截圖檢查。WebGL 要加參數 `--use-angle=swiftshader --enable-unsafe-swiftshader`。

## 原始資料
- `data/raw.json` 和 `data/beiyi_raw.json` 是在使用者的瀏覽器裡呼叫 Valhalla、AWS terrarium、Overpass 抓下來的。Claude 的雲端環境連不到這些服務，所以要重抓時，請使用者在瀏覽器 Console 執行 `scripts/fetch_in_browser.js`，或用 Claude 的瀏覽器工具。
- `raw.json.grid`：440×310，W121.20 E122.08 S24.53 N25.15，資料是 base64 Int16。

## 時效資訊（出發前要再確認）
- 大曼管制時段：08:00、12:00、17:30（2026/11/9 起），設定在 `pois_def.py` 的 `GATE`。
- 明池：2026 起由六福接手，開放狀態待確認。

## claude.ai artifact
- 已宣告的 capability：`downloads`（GPX、錄影、備份）、`db`（`notes` 我的連結、`photos` 照片資料、`tracks` 軌跡資料）、`assets`（照片檔與軌跡 JSON，只有編輯者能上傳）。
- artifact 沙盒不允許 geolocation；「我在哪」只在 https 的獨立網址（GitHub Pages）能用。
- 沙盒會擋 `confirm()`、`alert()`、`prompt()`，確認動作請在頁面內做（例如按兩次）。
- 更新時用 `publish_files` 上傳 `index.html`。artifact 已分享給特定人，所以要加 `shared_live: "users"`。
