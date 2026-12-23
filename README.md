# 路書 Moto Roadbook — 1/2 北橫・礁溪・夜騎回台北

一個 3D 機車路書。目前收錄的是 2027/1/2 一日環線，所有地形、路線、停靠點、時間表和連結都包在**一個 `index.html`** 裡，雙擊就能開。

![寫實地形](docs/preview.png)
![分層等高線](docs/preview_layered.png)

路線：台北 → 台3線大溪 → **台7線北橫**（蘇樂橋、巴陵、12:00 過大曼、明池、777）→ **礁溪泡溫泉** → 回程二選一：**北宜公路看夜景**，或**濱海＋平溪**。

---

## 目錄
1. [怎麼看、怎麼分享](#怎麼看怎麼分享)
2. [功能](#功能)
3. [開發環境與建置](#開發環境與建置)
4. [專案結構](#專案結構)
5. [程式架構](#程式架構)
6. [常見修改怎麼做](#常見修改怎麼做)
7. [資料格式](#資料格式)
8. [資料來源與授權](#資料來源與授權)

---

## 怎麼看、怎麼分享

| 用途 | 做法 |
|---|---|
| 自己看、傳給朋友 | 雙擊 `index.html`，或用 LINE／Email 傳給朋友。程式和資料都在檔案裡；沒網路時字型會改用系統字型。 |
| 給所有人一個網址 | 最快：到 https://app.netlify.com/drop 把 `index.html` 拖進去。長期：開 GitHub Pages（見下面）。 |
| 導航 | `gpx/moto0102_beiyi.gpx`（北宜回程）、`gpx/moto0102_coast.gpx`（濱海平溪），可匯入 Google 我的地圖、OsmAnd、Garmin。 |
| 社群 | `video/flythrough.mp4`：直式 720×1280，可直接上 Reels／Threads。 |

### 放到個人 GitHub 並開 Pages
- 請用**個人帳號、個人憑證** push。可以先設定 `git config user.email "<個人信箱>"`。
- **Private repo 預設不能開 Pages**，要付費方案才行。常見的兩種做法：
  - 直接把 repo 設為 public。這個專案裡只有公開資料。
  - 原始碼放 private repo，另外開一個 public repo，只放 `index.html` 來開 Pages。
- 開法：Settings → Pages → Deploy from a branch → `main` / `(root)` → Save。約 1 分鐘後網址是 `https://<帳號>.github.io/<repo>/`。

```bash
git init && git add . && git commit -m "roadbook"
git branch -M main
git remote add origin https://github.com/<個人帳號>/<repo>.git
git push -u origin main
```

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
| 提醒 | 「騎前提醒」面板：大曼管制、北橫補給中斷、冬季裝備、北宜夜騎注意事項，以及可調的各點停留時間。 |
| 其他 | 高度剖面兼時間軸、加油間距、沿途時間表、行經道路清單、飛越播放（可錄成 WebM）、GPX 下載和複製、右側欄可以收合。 |

### 「我的連結」存在哪裡？
- **在 claude.ai 上開的路書**：存在路書的雲端資料庫，換裝置也看得到。分享對象之中，有編輯或參與權限的人也能新增。
- **單檔 HTML 或 GitHub Pages**：存在這台裝置的瀏覽器。可以用「我的連結備份 → 匯出」把它們存成 JSON。
- 想把連結永久寫進路書：把匯出的 JSON 存成 `data/user_links.json`，再執行 `npm run build`，連結就會併進各點的「別人分享的照片與心得」。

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
npm run smoke        # 無頭瀏覽器冒煙測試：開頁、開卡片、新增／刪除連結、重新載入（需要 playwright）
```

開發的循環：改 `src/` 或 `scripts/` → `npm run build:html` → 在瀏覽器重新整理 `index.html`。

> 為什麼不用 dev server？成品必須是一個可以直接雙擊開啟的檔案。現在的建置流程（esbuild 打包，Python 把東西內嵌進 HTML）只要 1 秒左右，所以沒有另外架 dev server。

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
    scene/                 three.js 3D 場景
      renderer.js          renderer、相機、控制器、燈光、共用 uniform、world group
      palettes.js          三套色系的數值
      theme.js             把色系套用到所有材質
      plate.js             圓角金屬底板
      terrainReal.js       寫實地形 mesh、shader、邊緣側牆
      terrainLayered.js    分層平板（頂面用 shader 裁切，側牆用 marching squares 產生）
      routes.js            路線 tube、道路分色、atKm()
      nightLights.js       夜間燈海
      daylight.js          光影跟著時間變化
      hover.js             滑鼠反光、分層 hover 浮起
      camera.js            預設視角、flyTo、2D／3D 切換
      tour.js              飛越播放、錄影、window.__tour
    ui/                    DOM 介面
      pins.js              pin、地名、路牌、騎士位置（每幀投影＋防重疊）
      popup.js             停靠點卡片＋我的連結表單
      profile.js           高度剖面兼時間軸（setScrub）
      lists.js             加油間距、沿途時間表、行經道路
      reminders.js         騎前提醒與停留時間
      refresh.js           統計、出發時間卡、refreshAll／applyMode／changeVariant
      controls.js          所有控制項的事件綁定
      exportCard.js        GPX、飛越、連結備份
    services/
      notes.js             我的連結：雲端（claude.ai db）或 localStorage，加上匯出／匯入
      downloads.js         存檔（claude.ai downloads capability 或一般下載）
scripts/
  pois_def.py              ★ 停靠點、道路分段、提醒、大曼時段（要改內容就改這裡）
  build_data.py            合併路線、地形、POI、連結，產生 data/data.json
  build_html.py            esbuild 打包＋內嵌，產生 index.html
  make_gpx.py              產生 gpx/*.gpx
  render_video.py          飛越影片
  fetch_in_browser.js      重新抓原始路線、地形、OSM（在瀏覽器 Console 執行）
data/
  raw.json                 主環線：Valhalla 路線、地形網格、OSM 店家
  beiyi_raw.json           礁溪→北宜→台北：路線與 OSM
  links.json               研究整理出的分享連結（依 POI 名稱）
  user_links.json          （選用）從 App 匯出的「我的連結」
  data.json                建置產物
docs/                      截圖、ARCHITECTURE.md
gpx/  video/               輸出
```

---

## 程式架構

詳見 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。重點如下：

- **單向依賴**：`core` ← `model` ← `scene` ← `ui` ← `main`；`services` 只依賴 `core`，由 `ui` 和 `main` 使用。`model` 不碰 DOM，也不碰 three.js。scene 需要通知 UI 時（例如飛越播放時移動時間軸），由 `main.js` 注入 callback（`configureTour`）。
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
