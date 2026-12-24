# 路書 Moto Roadbook — 1/2 北橫・礁溪・夜騎回台北

![CI](https://github.com/<帳號>/<repo>/actions/workflows/ci.yml/badge.svg)
<!-- 上傳到 GitHub 後，把上面的 <帳號>/<repo> 換成你的，這個徽章就會顯示最新一次檢查是綠色或紅色。 -->

一個 3D 機車路書。目前收錄的是 2027/1/2 一日環線，所有地形、路線、停靠點、時間表和連結都包在**一個 `index.html`** 裡，雙擊就能開。

![寫實地形](docs/preview.png)
![分層等高線](docs/preview_layered.png)

路線：台北 → 台3線大溪 → **台7線北橫**（蘇樂橋、巴陵、12:00 過大曼、明池、777）→ **礁溪泡溫泉** → 回程二選一：**北宜公路看夜景**，或**濱海＋平溪**。

---

## 目錄
1. [怎麼看、怎麼分享](#怎麼看怎麼分享)
2. [功能](#功能)
3. [旅程相簿：上傳照片與儲存機制](#旅程相簿怎麼上傳照片照片存在哪裡)
4. [騎乘當天怎麼用](#騎乘當天怎麼用strava-記錄路書看藍點事後匯入-gpx)
5. [開發環境與建置](#開發環境與建置)
6. [品質閘門（測試與檢查）](#品質閘門測試與檢查)
7. [專案結構](#專案結構)
8. [程式架構](#程式架構)
9. [常見修改怎麼做](#常見修改怎麼做)
10. [資料格式](#資料格式)
11. [資料來源與授權](#資料來源與授權)

---

## 怎麼看、怎麼分享

| 用途 | 做法 |
|---|---|
| 自己看、傳給朋友 | 雙擊 `index.html`，或用 LINE／Email 傳給朋友。程式和資料都在檔案裡；沒網路時字型會改用系統字型。 |
| 給所有人一個網址 | 最快：到 https://app.netlify.com/drop 把 `index.html` 拖進去。長期：開 GitHub Pages（見下面）。 |
| 導航 | `gpx/moto0102_beiyi.gpx`（北宜回程）、`gpx/moto0102_coast.gpx`（濱海平溪），可匯入 Google 我的地圖、OsmAnd、Garmin。 |
| 社群 | `video/flythrough.mp4`：直式 720×1280，可直接上 Reels／Threads。 |

### 放到個人 GitHub：上傳、自動檢查（CI）、開 Pages
完整步驟見 [`docs/GITHUB_SETUP.md`](docs/GITHUB_SETUP.md)，寫給 Windows、第一次用 GitHub Actions 的人。重點如下：
- 請用**個人帳號、個人憑證** push，不要用公司的。
- 上傳後，**CI 不需要另外設定**：`.github/workflows/ci.yml` 已經在專案裡，GitHub 看到它就會在每次 push 時自動執行品質閘門。
- Pages（給「我在哪」用的 https 網址）要到 Settings → Pages 開一次。Private repo 要付費方案才能開 Pages。

---

## 功能

| 區塊 | 功能 |
|---|---|
| 地形 | **寫實地形**：色帶、100m 和 500m 等高線、山影、金屬光澤，可調高度誇張。**分層等高線**：每 200m 一層平板，可調爆炸間距，滑鼠移過的那層會浮起。 |
| 2D／3D | 底部按鈕切換「拆開成 3D 立體」和「收回成平面地圖」，切換時有動畫。 |
| 色系 | 晨光、海岸、夕霞三套，底板是圓角金屬板。 |
| 路線 | 北宜／濱海兩種回程可切換，另一條會以灰色顯示。道路會分色，並標出省道藍盾、縣道白方牌。 |
| 時間 | 出發時間滑桿，上面有「建議出發」標記（算法是 11:40 前到大曼，排 12:00 那班）。會模擬大曼放行等候、店家還沒開門時的等待，以及打烊時自動略過。日落之後的時間會標成深色。 |
| 光影 | 依 2027/1/2 的太陽位置打光，日落後地形會變暗，城鎮燈海亮起。 |
| 停靠點 | 點開 pin 可以看到：說明、營業時間、開門狀態，以及研究找到的 Threads／IG／圖文連結。 |
| **我的連結** | 在每個點貼上自己找到的 Threads／IG／FB／新聞網址並儲存，pin 上會顯示數量，也可以匯出、匯入備份。 |
| **旅程相簿** | 整批上傳整趟的照片，依照片 GPS 或拍攝時間**自動分到各停靠點**，再依「起點 → A → B …」排成時間軸。點照片，地圖會飛到拍照位置。停靠點卡片裡也有「我的照片」分頁。詳見下一節。 |
| **騎乘紀錄** | 騎完匯入 Strava、Garmin 的 GPX：地圖上畫出實際路線，逐站比對「預估幾點到、實際幾點到、停了多久」。沒有 GPS 的照片會改用實際軌跡重新歸位。 |
| **我在哪** | 騎乘中打開路書按「📍 我在哪」：藍點、路線第幾 km、下一站、下個加油站（到達時有沒有開）、大曼趕不趕得上。**需要用 GitHub Pages 版本開啟**，claude.ai 上不能定位。 |
| 提醒 | 「騎前提醒」面板：大曼管制、北橫補給中斷、冬季裝備、北宜夜騎注意事項，以及可調的各點停留時間。 |
| 其他 | 高度剖面兼時間軸、加油間距、沿途時間表、行經道路清單、飛越播放（可錄成 WebM）、GPX 下載和複製、右側欄可以收合。 |

### 「我的連結」存在哪裡？
- **在 claude.ai 上開的路書**：存在路書的雲端資料庫，換裝置也看得到。分享對象之中，有編輯或參與權限的人也能新增。
- **單檔 HTML 或 GitHub Pages**：存在這台裝置的瀏覽器。可以用「我的連結備份 → 匯出」把它們存成 JSON。
- 想把連結永久寫進路書：把匯出的 JSON 存成 `data/user_links.json`，再執行 `npm run build`，連結就會併進各點的「別人分享的照片與心得」。

---

## 旅程相簿：怎麼上傳照片、照片存在哪裡

### 上傳照片
有兩個入口：

| 入口 | 用法 | 照片會放到哪個點 |
|---|---|---|
| **整批上傳**（推薦，騎完一次上傳） | 按右上「📷 旅程相簿」→「＋ 整批上傳照片」，一次選好整趟的照片（手機可多選） | **自動歸位**（規則見下面） |
| **單一停靠點** | 點地圖上的停靠點 → 卡片切到「我的照片」分頁 →「＋ 上傳照片到這裡」 | 直接放在這個點 |

上傳完成後，畫面下方會顯示結果，例如「已加入 48 張，45 張依 GPS，2 張依時間，1 張未歸位」。同一張照片重複上傳會自動略過。

### 自動歸位的規則
1. **照片有 GPS**：放到 2 km 內最近的停靠點。如果附近沒有停靠點，但照片離路線在 3 km 內，就放到「沿路線最接近」的停靠點。離路線更遠的照片（例如別趟旅程的）放進「未歸位」。這些照片在地圖上也會以圓形縮圖標出拍攝位置（圖層「我的照片」）。
2. **照片沒有 GPS、但有拍攝時間**：拿拍攝時間（只看幾點幾分）對照**預定時間表**，推算當時騎到哪裡，再放到最接近的停靠點。實際行程和時間表差很多時，可能會放錯點，請到相簿手動修正。
3. **兩者都沒有**：放進「未歸位」。

（已匯入騎乘軌跡時，第 2 條會改用**實際軌跡**推算，準確很多，見下一節。）

任何照片都可以手動修正：在旅程相簿點一下照片，用「放到」下拉選單改成別的停靠點。

> **手機注意事項**
> - **iPhone**：照片預設是 HEIC 格式，Chrome 讀不了；從 Safari 上傳時，iOS 會自動轉成 JPEG。如果遇到「無法讀取」，可以到「設定 → 相機 → 格式」改成「最相容」。
> - **GPS 資訊**：有些手機在網頁選擇照片時會拿掉位置資訊（iOS 的選擇畫面要點「選項」並開啟「位置」）。少了 GPS 的照片會改用拍攝時間歸位。
> - **通訊軟體**：從 LINE、Messenger 傳過來的照片通常已經沒有 EXIF（GPS 和時間都被拿掉），請上傳手機相簿裡的原始照片。

### 處理與儲存機制
每張照片在**你的瀏覽器裡**先做三件事，再上傳或儲存：
1. 從原始檔讀出 GPS 和拍攝時間（EXIF）。原始檔不會被上傳。
2. 壓縮成長邊 1600px 的 JPEG（約 200–500 KB），另外做一張 360px 的縮圖。
3. 自動歸位。

照片存在哪裡，取決於你在哪裡打開路書：

| 開在哪裡 | 照片存在 | 誰看得到 | 注意 |
|---|---|---|---|
| **claude.ai 路書，而且你有編輯權限**（擁有者或編輯者） | 路書的**檔案空間**存圖片檔，**資料庫**（`photos` collection）每張照片一筆，記錄停靠點、GPS、時間和圖片 id | 這個路書的所有分享對象，換裝置也看得到 | 相簿上方會顯示已用空間／上限 |
| **claude.ai 路書，但只有檢視權限** | 這台裝置的瀏覽器（IndexedDB） | 只有你自己 | 看得到擁有者上傳的雲端照片，但自己的照片只存在本機 |
| **單檔 HTML、GitHub Pages** | 這台裝置的瀏覽器（IndexedDB） | 只有你自己、只在這台裝置 | 不會上傳到任何地方。**清除瀏覽器的網站資料會一起刪除**，換瀏覽器或換電腦也看不到 |

刪除照片要按兩次（「刪除」→「確定刪除？」），因為刪除後就救不回來了：會一併刪掉資料庫那一筆和兩個圖片檔。

### 未來可以擴充
- 獨立網頁版改存到雲端空間（例如 Cloudflare R2），就能跨裝置。只要在 `services/photos.js` 加一個 backend。
- 一鍵輸出「旅程圖卡」，或讓飛越影片搭配照片。

---

## 騎乘當天怎麼用：Strava 記錄＋路書看藍點＋事後匯入 GPX

### 使用步驟
1. **出發前**：手機開 Strava（或 Garmin 手錶、OsmAnd、Geo Tracker），按「開始記錄」，再開 Google Maps 導航。Strava 會在背景記錄，螢幕關掉也照記。
2. **騎乘中**：休息時打開路書網頁，按地圖下方「**📍 我在哪**」，幾秒內會出現藍點和資訊卡：
   - 你在路線第幾 km、離路線多遠
   - 下一站還有幾 km
   - 下個加油站還有幾 km、預估到達時有沒有開
   - 還沒過大曼的話：預估幾點到、趕得上哪一班放行
   再按一次按鈕就停止定位。關掉螢幕或切到別的 App 會自動暫停，回到路書時會自動接著定位。
3. **騎完後**：從 Strava 匯出 GPX，在右側欄「**騎乘紀錄**」按「＋ 匯入 GPX 軌跡」。

### 怎麼從各 App 拿到 GPX
| App | 步驟 |
|---|---|
| Strava | 用**電腦瀏覽器**打開 strava.com 的這次活動 → 左側「⋯」→「匯出 GPX」。手機 App 沒有這個選項。 |
| Garmin Connect | 網頁版打開活動 → 右上齒輪 →「匯出為 GPX」 |
| OsmAnd | 我的位置 → 軌跡 → 長按軌跡 →「分享／匯出」 |
| Geo Tracker（Android） | 軌跡清單 → 選軌跡 →「匯出」→ GPX |

### 匯入後會看到什麼
- **地圖**：深藍綠色的線是實際軌跡，紅色是計畫路線（圖層「實際軌跡（GPX）」可以開關）。
- **比對表**：每個停靠點的「預估到達／實際到達／差幾分鐘／實際停留 vs 預估停留」，最上面一行是出發時間。晚了 5 分鐘以上標紅色，早到標綠色。點一列，地圖會飛到那個點。
  - 判斷「到過這個點」的方式：軌跡進入停靠點 400 m 範圍內（離馬路遠的點會再放寬）就算抵達；離開範圍、騎超過 1 km 都沒再回來才算離開。
  - 同一個鎮上的點（例如礁溪溫泉、礁溪晚餐）可能共用同一段停留。
- **照片**：已經上傳、但沒有 GPS 的照片，會改用「拍攝時間 → 那時軌跡在哪」重新歸位，標示為「🛰 依實際軌跡」。之後上傳的照片也一樣。有 GPS 或你手動指定過的照片不會被改動。
- **儲存**：只存解析後的軌跡點（經緯度、海拔、時間），**原始 GPX 不會上傳**。存放位置和照片一樣：在 claude.ai 而且你有編輯權限時，存在路書的檔案空間＋資料庫；否則存在這台裝置的瀏覽器。可以匯入多份軌跡，用下拉選單切換。

### 「我在哪」為什麼要用 GitHub Pages 版本
藍點用的是瀏覽器的 **Geolocation API**：手機 GPS 晶片算出位置，瀏覽器在你按「允許」之後交給網頁。限制有三個：
- **網址必須是 https**：GitHub Pages、Netlify 都可以。直接打開單檔 HTML（`file://`）在手機上多半不行。
- **claude.ai 的路書頁面不允許定位**：它在沙盒裡執行，按了只會看到說明。
- **只有網頁開著時才會定位**：瀏覽器的規定，所以完整軌跡交給 Strava。

**手機版設定步驟（一次就好）：**
1. 照上面「放到個人 GitHub 並開 Pages」的步驟，拿到 `https://<帳號>.github.io/<repo>/` 網址。
2. 用手機瀏覽器打開這個網址（iPhone 用 Safari、Android 用 Chrome）。
3. 加到主畫面，之後就像 App 一樣一點就開：iPhone 按「分享」→「加入主畫面」；Android 按「⋮」→「加到主畫面」。
4. 第一次按「📍 我在哪」時選「允許」。iPhone 如果之前拒絕過，要到「設定 → Safari → 位置」改回「詢問」。

> 位置只在你的手機上計算和顯示，不會傳給任何伺服器，也不會被記錄。

> 注意：GitHub Pages 版本裡的「我的連結、照片、軌跡」存在**那支手機的瀏覽器**，和 claude.ai 上的路書是分開的。騎完要把軌跡放到 claude.ai 路書的話，在電腦上的 claude.ai 路書再匯入一次 GPX 就好。

---

## 開發環境與建置

需要 **Node 18+** 和 **Python 3.9+**（Windows、macOS、Linux 都可以）。

> **Windows**：npm scripts 用的是 `python3`。如果你的電腦只有 `py` 或 `python`，可以在「應用程式執行別名」關掉 Microsoft Store 的 python3 捷徑並安裝官方 Python（會附帶 python3），或直接執行 `python scripts/build_data.py` 等指令。

```bash
npm install          # 安裝 three.js、esbuild、prettier
npm run build        # data/*.json → data/data.json → index.html → gpx/*.gpx
npm run build:html   # 只改了 src/ 的程式或樣式時，用這個比較快
npm run format       # 用 prettier 整理 src/ 的排版
npm run video        # 重新產生飛越影片（需要 playwright 和 ffmpeg）
npm test             # 單元測試（tests/unit，約 1 秒）
python scripts/quality/run.py   # 全部品質閘門 → reports/QUALITY.md（見 docs/QUALITY_GUIDE.md）
npm run smoke        # 無頭瀏覽器冒煙測試：連結、照片、GPX 匯入比對、我在哪（需要 playwright；用 tests/fixtures 的範例檔）
```

開發的循環：改 `src/` 或 `scripts/` → `npm run build:html` → 在瀏覽器重新整理 `index.html`。

> 為什麼不用 dev server？成品必須是一個可以直接雙擊開啟的檔案。現在的建置流程（esbuild 打包，Python 把東西內嵌進 HTML）只要 1 秒左右，所以沒有另外架 dev server。

---

## 品質閘門（測試與檢查）

這個專案用 Uncle Bob 的方式確保 AI 寫的程式碼品質：**每次改動都要通過一組機器檢查**，不靠人逐行讀。

| 檢查 | 標準 |
|---|---|
| 單元測試（`tests/unit`，測試名稱是中文的行為描述） | 全部通過 |
| 覆蓋率（`core/`＋`model/`） | 行 ≥ 90% |
| CRAP：複雜度×沒測到（Uncle Bob 的 crapper） | 每個函式 ≤ 10 |
| 重複程式碼（Uncle Bob 的 dryer） | 相似度 < 0.8 |
| 依賴方向 | core ← model ← scene/services ← ui |
| 變異測試：測試本身有沒有用（Uncle Bob 的 mutator） | 沒有存活的變異體 |
| 瀏覽器冒煙測試 | 全部通過 |

- **設定**：`quality.config.json`（門檻、哪些資料夾算純邏輯、變異測試範圍）。這套檢驗來自可重複使用的 `quality-gates` skill。
- **在哪看結果**：GitHub 的 Actions 頁、README 徽章、`reports/QUALITY.md`。
- **每一關的意思、紅了怎麼辦**：見 [`docs/QUALITY_GUIDE.md`](docs/QUALITY_GUIDE.md)。
- **AI 的工作約定**：見 `CLAUDE.md`。

---

## 專案結構

```
index.html                 建置產物：單一檔案（程式、CSS、資料全部內嵌）。不要手動修改。
src/
  template.html            HTML 骨架，build 時會填入 /*__CSS__*/、__DATA__、__APP__
  styles/                  CSS，依下列順序合併
    base.css               設計 token、三套色系（:root[data-pal]）、基本元素
    map.css                地圖舞台：pin、路牌、標題卡、浮動按鈕、2D／3D 列
    controls.css           左下圖層面板
    popup.css              停靠點卡片、連結列表、「我的連結」表單
    reminders.css          騎前提醒面板
    album.css              旅程相簿、照片縮圖、地圖上的照片標記
    ride.css               騎乘紀錄卡、我在哪（藍點與資訊卡）
    panel.css              右側欄
    responsive.css         手機版（寬度 < 900px）
  js/
    main.js                進入點：初始化與 render loop
    core/                  沒有畫面的共用基礎
      data.js              讀取內嵌的資料（D、POIS、ROUTE_PTS、GATE）
      state.js             設定 S、圖層 vis、執行期 rt，以及 route()、total()、inVar()、kmOf()
      store.js             localStorage 包裝（key 前綴 moto0102.）
      geo.js               DEM 解碼與取樣、經緯度轉場景座標、圓角地圖範圍
      heights.js           海拔換算成場景高度（寫實／分層）
      dom.js               $、esc（防 XSS）、isSafeUrl、toast
      categories.js        類別名稱、顏色、來源徽章文字
    model/                 純計算，不碰畫面
      time.js              時間表模擬（騎乘時間、大曼放行、營業時間）
      sun.js               太陽高度與方位角
      gpx.js               產生 GPX
      exif.js              從 JPEG 讀出 GPS 與拍攝時間
      photoPlace.js        照片自動歸位（GPS → 實際軌跡 → 時間表 → 未歸位）
      track.js             GPX 解析、總計、逐站比對計畫、某時刻的位置
    scene/                 three.js 3D 場景
      renderer.js          renderer、相機、控制器、燈光、共用 uniform、world group
      palettes.js          三套色系的數值
      theme.js             把色系套用到所有材質
      plate.js             圓角金屬底板
      terrainReal.js       寫實地形 mesh、shader、邊緣側牆
      terrainLayered.js    分層平板（頂面用 shader 裁切，側牆用 marching squares 產生）
      routes.js            路線 tube、道路分色、atKm()
      track.js             實際軌跡 tube
      nightLights.js       夜間燈海
      daylight.js          光影跟著時間變化
      hover.js             滑鼠反光、分層 hover 浮起
      camera.js            預設視角、flyTo、2D／3D 切換
      tour.js              飛越播放、錄影、window.__tour
    ui/                    DOM 介面
      pins.js              pin、地名、路牌、照片標記、騎士位置（每幀投影＋防重疊）
      popup.js             停靠點卡片：我的連結／我的照片分頁
      album.js             旅程相簿面板（上傳、時間軸分組、檢視、移動、刪除）
      ride.js              騎乘紀錄卡（匯入 GPX、比對表）
      locate.js            我在哪（Geolocation 藍點＋下一站／加油／大曼資訊）
      profile.js           高度剖面兼時間軸（setScrub）
      lists.js             加油間距、沿途時間表、行經道路
      reminders.js         騎前提醒與停留時間
      refresh.js           統計、出發時間卡、refreshAll／applyMode／changeVariant
      controls.js          所有控制項的事件綁定
      exportCard.js        GPX、飛越、連結備份
    services/
      notes.js             我的連結：雲端（claude.ai db）或 localStorage，加上匯出／匯入
      photos.js            我的照片：壓縮、歸位、雲端（assets＋db）或 IndexedDB
      idb.js               IndexedDB 小工具（photos、tracks 兩個 store）
      tracks.js            騎乘軌跡：雲端（assets＋db）或 IndexedDB，多份軌跡切換
      downloads.js         存檔（claude.ai downloads capability 或一般下載）
scripts/
  pois_def.py              ★ 停靠點、道路分段、提醒、大曼時段（要改內容就改這裡）
  build_data.py            合併路線、地形、POI、連結，產生 data/data.json
  build_html.py            esbuild 打包＋內嵌，產生 index.html
  make_gpx.py              產生 gpx/*.gpx
  render_video.py          飛越影片
  smoke_test.py            無頭瀏覽器冒煙測試
  fetch_in_browser.js      重新抓原始路線、地形、OSM（在瀏覽器 Console 執行）
data/
  raw.json                 主環線：Valhalla 路線、地形網格、OSM 店家
  beiyi_raw.json           礁溪→北宜→台北：路線與 OSM
  links.json               研究整理出的分享連結（依 POI 名稱）
  user_links.json          （選用）從 App 匯出的「我的連結」
  data.json                建置產物
tests/unit/                單元測試（vitest；測試名稱用中文描述行為）
tests/fixtures/            測試用範例：照片（有 GPS、只有時間、沒有 EXIF 各一張）、一份模擬騎乘 GPX
docs/                      截圖、ARCHITECTURE.md、QUALITY_GUIDE.md（品質閘門怎麼看）、GITHUB_SETUP.md
reports/QUALITY.md         最近一次的品質報告
quality.config.json        品質閘門設定（門檻、範圍、指令）
scripts/quality/           品質閘門：run.py（總指揮）、check_layers.mjs（依賴方向）、mutants_allowed.txt（等價變異與理由）
.github/workflows/         CI：ci.yml（每次 push）、mutation.yml（每週＋手動）
gpx/  video/               輸出
```

---

## 程式架構

詳見 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。重點如下：

- **單向依賴**：`core` ← `model` ← `scene` ← `ui` ← `main`；`services` 只依賴 `core` 和 `model`，由 `ui` 和 `main` 使用。`model` 不碰 DOM，也不碰 three.js。scene 需要通知 UI 時（例如飛越播放時移動時間軸），由 `main.js` 注入 callback（`configureTour`）。
- **狀態**：使用者設定都在 `S`（會存進 localStorage），圖層開關在 `vis`，動畫用的暫存值在 `rt`。改完設定之後，呼叫 `ui/refresh.js` 的 `refreshAll()`、`applyMode()` 或 `changeVariant()` 重新繪製。
- **座標**：場景單位是公里，x 朝東、z 朝南、y 朝上。`world` group 的 `scale.y` 就是 2D／3D 的「抬升」程度。
- **安全**：所有來自資料或使用者輸入的文字，都要先經過 `esc()` 才能放進 HTML。連結只允許 `https://` 開頭（`isSafeUrl`）。

---

## 常見修改怎麼做

| 想做的事 | 改哪裡 |
|---|---|
| 新增或修改停靠點、營業時間、停留時間 | `scripts/pois_def.py` 的 `POIS`，改完 `npm run build` |
| 加研究找到的連結 | `data/links.json`（key 是 POI 名稱，或 POI 的 `lk`） |
| 大曼開放時段改了 | `scripts/pois_def.py` 的 `GATE['win']`（以當天分鐘數表示） |
| 提醒內容 | `scripts/pois_def.py` 的 `REMIND` |
| 道路分段、路牌 | `scripts/pois_def.py` 的 `ROADS`，顏色在 `src/js/scene/routes.js` 的 `ROAD_COLOR` |
| 新色系 | `src/js/scene/palettes.js`，再到 `src/styles/base.css` 加一組 `:root[data-pal=…]` |
| 換一條新路線 | 改 `scripts/fetch_in_browser.js` 的 `WAYPOINTS`，在瀏覽器 Console 執行 → 把下載的 JSON 放進 `data/` → 更新 `pois_def.py` → `npm run build` |
| 調整騎乘速度的假設 | `src/js/model/time.js` 的 `rideMin()`（405/491 這個比例） |

---

## 資料格式

`data/data.json`（由 `build_data.py` 產生）：

| key | 內容 |
|---|---|
| `grid` | 地形：`{w:440,h:310,W,E,S,N,b64}`，b64 是 Int16 公尺、北邊第一列 |
| `routes.<variant>` | `pts:[[lon,lat,km]]`、`legs:[{km,min}]`、`prof:[[km,elev]]`（每 200m）、`total` |
| `pois[]` | `name, short, cat(wp/sign/scenic/cafe/store/gas), lat, lon, km, off, pri(1–3), v(all/coast/beiyi), stay, plan, open, close, hours, note, tip, links[], letter, rec` |
| `roads.<variant>` | `[起km, 迄km, 類型 p/c/u, 編號, 說明]` |
| `remind[]` | `{id,t,items[],v?,links?}` |
| `gate` | `{km, win:[[開,關]], arrive_before}`，時間以當天的分鐘數表示 |
| `lights` | 夜間燈點 `[[lon,lat]]` |

---

## 資料來源與授權
- 地形：AWS Terrain Tiles（Mapzen terrarium；SRTM 等開放資料）
- 路線：Valhalla（FOSSGIS 公開伺服器），底層資料 © OpenStreetMap 貢獻者（ODbL）
- 店家、加油站、超商：© OpenStreetMap 貢獻者，以及網路分享整理
- 管制與路況：中央社、自由時報、公路局；騎士攻略 Corner Speed
- 3D：three.js（MIT）
- 營業時間有部分是 2023–2026 年的網路資料，出發前請再確認。
