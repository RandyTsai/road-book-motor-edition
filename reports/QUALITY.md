# 品質報告

✅ 全部通過・2026-12-23 18:07・commit `（尚未 commit）`

| 檢查 | 標準 | 結果 | |
|---|---|---|---|
| 單元測試 | 全部通過 | 141 通過 | ✅ |
| 覆蓋率（src/js/model、src/js/core） | 行 ≥ 90% | 行 98.5%・分支 96.1% | ✅ |
| CRAP（複雜度×沒測到） | 每個函式 ≤ 10 | 65 個函式，最高 9.0（`buildGpx`） | ✅ |
| 重複程式碼 | 相似度 < 0.8 | 沒有重複 | ✅ |
| 依賴方向 | core ← model ← scene/services ← ui | 全部符合 | ✅ |
| 變異測試 | 沒有存活的變異體 | 244 個變異：殺死 224、存活 0（另 20 個已註記）・分數 92% | ✅ |
| 冒煙／端到端測試 | 全部通過 | 20 通過 | ✅ |

## CRAP 最高的 10 個函式

| 函式 | 檔案 | 複雜度 | 覆蓋率 | CRAP |
|---|---|---|---|---|
| `buildGpx` | model.gpx | 9 | 93.3% | 9.0 |
| `readExif` | model.exif | 9 | 100.0% | 9.0 |
| `findVisit` | model.track | 8 | 100.0% | 8.0 |
| `status` | model.time | 7 | 100.0% | 7.0 |
| `compareWithPlan` | model.track | 7 | 100.0% | 7.0 |
| `pointOf` | model.track | 7 | 100.0% | 7.0 |
| `positionAt` | model.track | 6 | 87.5% | 6.1 |
| `readGps` | model.exif | 6 | 100.0% | 6.0 |
| `placePhoto` | model.photoPlace | 6 | 100.0% | 6.0 |
| `keep` | model.track | 6 | 100.0% | 6.0 |

## 存活的變異體（測試沒抓到的改動）

（沒有）

另有 20 個已確認無法殺死的變異體（等價變異），理由見 `scripts/quality/mutants_allowed.txt`。

怎麼看這份報告：見 `docs/QUALITY_GUIDE.md`。
