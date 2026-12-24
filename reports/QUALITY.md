# 品質報告

✅ 全部通過・2026-12-23 00:17・commit `（尚未 commit）`

| 檢查 | 標準 | 結果 | |
|---|---|---|---|
| 單元測試 | 全部通過 | 102 通過 | ✅ |
| 覆蓋率（core＋model） | 行 ≥ 90% | 行 98.5%・分支 95.1% | ✅ |
| CRAP（複雜度×沒測到） | 每個函式 ≤ 10 | 64 個函式，最高 9.0（`buildGpx`） | ✅ |
| 重複程式碼 | 相似度 < 0.8 | 沒有重複 | ✅ |
| 依賴方向 | core ← model ← scene/services ← ui | 全部符合 | ✅ |

**變異測試（2026-12-23 手動執行一次，尚未處理）**：439 個變異，殺死 255、存活 184（58%）。存活的大多是「測試有跑到但沒有驗證精確值」，待下一階段補測試。

這次沒有執行：變異測試（加 --mutation）、瀏覽器冒煙測試（加 --smoke）。

## CRAP 最高的 10 個函式

| 函式 | 檔案 | 複雜度 | 覆蓋率 | CRAP |
|---|---|---|---|---|
| `buildGpx` | model.gpx | 9 | 93.3% | 9.0 |
| `readExif` | model.exif | 9 | 100.0% | 9.0 |
| `compareWithPlan` | model.track | 8 | 91.7% | 8.0 |
| `findVisit` | model.track | 8 | 100.0% | 8.0 |
| `byTimetable` | model.photoPlace | 7 | 83.3% | 7.2 |
| `status` | model.time | 7 | 100.0% | 7.0 |
| `pointOf` | model.track | 7 | 100.0% | 7.0 |
| `byPosition` | model.photoPlace | 6 | 83.3% | 6.2 |
| `positionAt` | model.track | 6 | 87.5% | 6.1 |
| `readGps` | model.exif | 6 | 100.0% | 6.0 |

怎麼看這份報告：見 `docs/QUALITY_GUIDE.md`。
