# 架構說明

## 1. 建置流程

```
data/raw.json ─┐
data/beiyi_raw.json ─┤                        ┌─ src/template.html
data/links.json ─────┼─ scripts/build_data.py ─► data/data.json ─┐   │
data/user_links.json ┤   (+ scripts/pois_def.py)                ├─► scripts/build_html.py ─► index.html
                                                src/styles/*.css ┤      (esbuild bundles src/js/main.js + three)
                                                src/js/**        ┘
                                                data/data.json ─► scripts/make_gpx.py ─► gpx/*.gpx
```

- 成品只有一個檔案，所以**不能用 `fetch()` 讀資料**。原因：在 claude.ai artifact 裡，CSP 會擋掉；用 `file://` 開檔時，瀏覽器也不允許。
- three.js 由 esbuild 打包進去，不從 CDN 載入，這樣離線也能用。

## 2. 模組依賴（只能由上往下）

```
core/      data · state · store · geo · heights · dom · categories
  ▲
model/     time · sun · gpx · exif · photoPlace · track   （純計算）
  ▲
scene/     renderer → palettes/plate/terrain*/routes/nightLights → theme/daylight/hover/camera/tour
  ▲
ui/        album · ride · locate · pins · popup · profile · lists · reminders · refresh · controls · exportCard
  ▲
main.js                                      （也負責把 services 的函式注入給 scene/tour）

services/  notes · photos · tracks · downloads   只依賴 core 與 model；由 ui 與 main 使用
```

下層從不 import 上層。scene 要通知 UI 時用注入的 callback（`configureTour({onKm, save})`）。同一層內有少數模組互相 import，例如 `ui/refresh` 和 `ui/reminders`。這些都只在**函式被呼叫時**才用到對方，不會在 import 當下執行，所以 ES module 的循環依賴在這裡是安全的。

## 3. 狀態與重繪

| 物件 | 內容 | 是否保存 |
|---|---|---|
| `S` | mode、ex、gap、variant、slow、start、stays、sunOn、pal、km | 是（localStorage，`moto0102.*`） |
| `vis` | 各圖層開關 | 是 |
| `rt` | lift、liftT（2D／3D 動畫）、popP（目前開著的卡片） | 部分（lift3d） |

設定改了之後，要呼叫對應的函式重繪：

| 改了什麼 | 呼叫 |
|---|---|
| 出發時間、停留時間、保守估時 | `refreshAll()`：時間卡、時間表、剖面、提醒、加油、道路 |
| 回程路線 | `changeVariant()`：路線、計數、統計，最後再 `refreshAll()` |
| 地形模式 | `applyMode()`：高度、路線、燈海 |
| 高度誇張、爆炸間距 | 對應的 `set*Heights()`，加上 `rebuildRoutes()` 和 `placeLights()` |

`model/time.js` 的 `sim()` 有快取，key 是出發時間、回程、保守估時和停留時間。所以每一幀都呼叫 `clockAt()` 也不會變慢。

## 4. 3D 場景

- **座標**：`X(lon)=(lon-121.64)*101.06`、`Z(lat)=-(lat-24.84)*110.9`，單位是公里。
- **world group**：裡面是地形、路線和燈海，`scale.y = rt.lift`（3D 時是 1，2D 時是 0.04）。HTML 標記用 `project()` 換算位置時，也會乘上 lift。
- **寫實地形**：440×310 的格點 mesh，搭配自訂 shader（色帶、`fwidth` 抗鋸齒等高線、Blinn-Phong 高光、fresnel、hover 光暈、夜色），最後要做 sRGB 編碼（`pow(1/2.2)`）。
- **分層地形**：每一層由兩部分組成。
  - 頂面：一個大平面，shader 用 `texelFetch` 對平滑後的 DEM 做雙線性取樣，低於這層高度的就 discard，所以輪廓很圓滑。
  - 側牆：用 marching squares 找出等高線段，拉成直立的四邊形。
  - 爆炸間距和 hover 浮起只改各層 group 的 `position.y`，不重建幾何。
- **圓角地圖**：`rrSD()` 和 GLSL 的 `rsd()` 是同一個 signed distance 函式。shader 會 discard 圓角外的片段；分層模式的 DEM 在圓角外會先被壓到很低，所以等高線沿著圓角邊緣閉合。
- **光影**：`model/sun.js` 算出太陽方位，`scene/daylight.js` 依此設定 `U.ldir`、`sunI`、`night`、太陽光顏色、燈海和 `--sky`。
- **Hover**：不對 mesh 做 raycast，而是讓滑鼠射線和水平面相交。分層模式從最高層往下找，第一個 DEM 有覆蓋到交點的層就是被 hover 的那層。

## 5. HTML 疊圖

`ui/pins.js` 每一幀做以下事情：
1. 把路牌、pin、地名投影到螢幕上。
2. 用方框做簡單的防重疊：路牌優先，其次是 A–E，再依 `pri` 排序；被擋住的標籤藏起來，只留圓點。
3. 更新騎士位置和 popup 的位置。

## 6. 我的連結（services/notes.js）

- **雲端**：claude.ai artifact 宣告了 `db` capability。連結存在 `notes` collection，每個連結一份文件 `{poi,u,t,s,ts}`，用 `onSnapshot` 即時同步。如果寫入被拒（`invalid_argument`，例如對方只有檢視權限），就改存在本機。
- **本機**：存在 localStorage 的 `moto0102.notes`。
- **匯出／匯入**：JSON 格式為 `{app,version:1,notes:[…]}`。存成 `data/user_links.json` 後重新 build，就會寫進 POI 的 `links`。
- **安全**：只接受 `https://` 網址，所有文字都會經過 `esc()`。

## 7. 擴充方向（對應產品願景）

| 願景 | 建議做法 |
|---|---|
| 輸入任意途經點與日期，自動產生路書 | 把 `scripts/fetch_in_browser.js` 和 `pois_def.py` 的研究步驟做成後端服務（Valhalla、Overpass、地形瓦片，加上 LLM 做社群搜尋與整理），輸出同一份 `data.json` 格式 |
| 即時 GPS 定位 | 獨立網址（PWA）用 `navigator.geolocation.watchPosition`，投影到 `X()`／`Z()` 後畫一個 marker。claude.ai artifact 沙盒不能取得定位 |
| 騎乘照片 | 照片存在 `assets` 或物件儲存空間；metadata 存 `{lat,lon,time,poi?}`，依時間或 GPS 對到路線 km；再加一個「旅程相簿」面板 |

## 8. 我的照片（services/photos.js、model/exif.js、model/photoPlace.js、ui/album.js）

```
File ─► readExif(原始 bytes) ─► createImageBitmap ─► canvas 縮成 1600px／360px JPEG
                                                      │
                            placePhoto(exif) ◄────────┘   GPS → 2 km 內最近的點；離路線 3 km 內就沿路線找最近的點
                                 │                        只有時間 → 預定時間表推算 km；都沒有 → 未歸位
                                 ▼
        cloud：assets.upload ×2 → db.doc('photos/<id>').set({poi, how, lat, lon, km, time, a, th, sig…})
        local：IndexedDB 'moto0102' / 'photos'（meta 和兩個 Blob 存同一筆）
```

- 走 cloud 的條件是 `db` 和 `assets` 都拿得到（只有編輯者以上才有 `assets`）。其他人會讀到雲端照片，但新照片存在本機。
- 顯示網址：雲端用 `"/_blob/" + id`，本機用 `URL.createObjectURL(blob)`。
- 用 `sig = 檔名|大小|修改時間` 避免同一批照片重複上傳。
- 刪除時先刪資料庫那一筆，再刪兩個 asset。這樣就算 asset 刪除失敗，也只會留下沒人指向的檔案，不會出現破圖。
- 其他模組要打開相簿並選取某張照片：`document.dispatchEvent(new CustomEvent('photo:open', {detail: id}))`。
- 沙盒會擋 `confirm()`／`alert()`，所以所有刪除都用「按兩次」確認。

## 9. 騎乘紀錄與我在哪（model/track.js、services/tracks.js、scene/track.js、ui/ride.js、ui/locate.js）

**GPX 匯入**
```
File(.gpx) ─► parseGpx（regex 讀 trkpt／rtept：lat、lon、ele、time）─► 抽稀（每 15 m 或每 30 s 留一點）＋累積 km
          ─► cloud：assets.upload(JSON {v:1, pts:[[lat,lon,ele,t,km]…]}) ＋ db.doc('tracks/<id>').set({name,a,km,start,end,n,ts})
             local：IndexedDB 'tracks'（同樣的 pack 格式）
          ─► photos.replaceWithTrack(track)：how 為 time／none／track 的照片重新歸位
          ─► onTracksChange → scene/track.buildTrack ＋ ui/ride.renderRide
```
- `compareWithPlan`：停靠點依 km 排序，**依序**比對。每站從上一站的「抵達點」開始往後找，第一次進入半徑（400 m 加上 `p.off`）就算抵達，離開後騎超過 1 km 沒回來才算離開。終點只在軌跡後半段尋找，避免起點和終點都在台北而互相誤判。
- 時間：GPX 是 UTC，換成 epoch ms 後以**瀏覽器時區**顯示。照片 EXIF 沒有時區，`Date.parse` 也當成本地時間，所以兩者可以直接比較。
- `activeTrack()` 對雲端軌跡採延遲載入（`fetch('/_blob/'+a)`），載入完成會再觸發一次 change。

**我在哪**
- `navigator.geolocation.watchPosition`：`enableHighAccuracy`、`maximumAge 10 s`、`timeout 20 s`。`visibilitychange` 時暫停或恢復，不記錄任何點。
- 資訊卡：`nearestOnRoute` 算出路線 km → 下一個 wp／有停留的點 → 下一個 `gas && rec` 加上 `status(p, ETA)` → 還沒過大曼就用 `GATE.win` 找趕得上的那一班。ETA 用 `rideMin` 差值。
- claude.ai artifact 的 iframe 沒有 geolocation 權限，會直接回 `PERMISSION_DENIED`（code 1），這時顯示改用 GitHub Pages 的說明。
