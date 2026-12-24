# 給 AI 助手（Claude）的開發筆記

先讀 `README.md`（專案結構、常見修改）、`docs/ARCHITECTURE.md`（依賴、狀態、3D 細節）和 `docs/QUALITY_GUIDE.md`（品質閘門）。

## 工作約定（改編自 Uncle Bob 的 ub-mode，每次改動都照做）

專案擁有者不會逐行讀程式碼，他看的是**測試名稱、品質報告和 commit 紀錄**。所以這三樣必須誠實、清楚。

**先讓它能動**
1. **先寫會失敗的測試**，確認它是因為預期的原因失敗，再寫最小的改動讓它通過。測試名稱用中文描述使用者看得到的行為（例如「08:25 出發會在大曼等 12:00 那班」）。
2. 先想清楚資料結構，再寫邏輯。新的需求不要硬塞進舊設計；如果一開始就知道這個需求會怎麼設計，就照那樣重構。
3. 計算放在 `model/` 的純函式裡；外部資料（GPX、EXIF、使用者輸入）在入口解析一次，裡面就信任它。
4. 能刪就先刪：加東西之前，先拿掉不需要的複雜度。

**再讓它正確**
5. 修 bug 要先重現、找到根因。用 try/catch 或判斷式把錯誤藏起來不算修好。
6. 測**行為**，不測實作。如果每個函式都回傳空值，這個測試還會通過，就把它丟掉重寫。
7. 跑 `python scripts/quality/run.py`，全部 ✅ 才算完成：
   - CRAP > 10 → 拆函式或補測試
   - 相似度 ≥ 0.8 → 合併重複程式碼
   - 有存活的變異體 → 補能抓到它的測試；真的是等價變異（改了也完全一樣）才記進 `scripts/quality/mutants_allowed.txt`，並寫理由
   - 依賴方向違規 → 改回正確方向
8. 重構時，先用測試把現有行為釘住，再改結構，最後證明行為沒變。

**工作習慣**
9. 小而有順序的 commit，每個 commit 訊息都寫三件事：**為什麼**、**改了什麼**、**怎麼證明**（哪些測試、品質報告的哪幾項）。
10. 完成時回報：做了什麼、品質報告表格、畫面截圖（指標測不到 3D 外觀）、還有哪些風險或沒做的事。
11. 不要為了讓閘門變綠而降低門檻、刪除測試，或把變異體加進允許清單卻不寫理由。

## 規則
- 成品是**一個檔案** `index.html`，不能用 `fetch()` 讀外部資料或 CDN。要新增資料，就經過 `build_data.py` 寫進 `data.json`。
- 依賴方向是 `core ← model ← scene/services ← ui ← main`（`scripts/quality/check_layers.mjs` 會自動檢查）。`core/`、`model/` 不碰 DOM、storage，也不碰 three.js，所以可以在 Node 上做單元測試。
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
