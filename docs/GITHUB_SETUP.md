# 上傳到 GitHub、開啟自動檢查（CI）與 Pages：一步一步（Windows）

整個流程只要做一次，約 20 分鐘。之後每次更新只要做「第 5 步」。

---

## 第 0 步：準備（只做一次）

1. **GitHub 帳號**：用個人帳號（不要用公司帳號）。
2. **安裝 Git**：https://git-scm.com/download/win ，全部用預設選項。安裝完會多一個「Git Bash」，下面的指令用 Git Bash 或 PowerShell 都可以。
3. **設定 Git 的名字和信箱**（用個人信箱）：
   ```bash
   git config --global user.name "你的名字"
   git config --global user.email "你的個人信箱"
   ```

## 第 1 步：在 GitHub 建立空的 repo

1. 登入 GitHub → 右上「+」→「New repository」。
2. Repository name 填 `moto-roadbook`（或你喜歡的名字）。
3. 選 **Public**（GitHub Pages 免費版只支援 public；專案裡只有公開資料）。
4. **不要**勾「Add a README」或任何初始檔案（我們已經有了）。
5. 按「Create repository」，畫面上會出現 repo 網址：`https://github.com/<你的帳號>/moto-roadbook.git`。

## 第 2 步：先自己看一遍要上傳什麼

把 `moto0102-3d-roadbook.zip` 解壓縮到例如 `D:\projects\moto-roadbook`，然後檢查：
- `README.md`：專案說明
- `CLAUDE.md`：AI 的工作約定
- `docs/QUALITY_GUIDE.md`：品質報告怎麼看
- `reports/QUALITY.md`：最近一次的品質報告
- `.gitignore` 已經排除 `node_modules/`、`.tools/`、`coverage/` 等不需要上傳的東西

## 第 3 步：上傳

在解壓縮的資料夾裡，按右鍵 →「Open Git Bash here」（或在 PowerShell 用 `cd` 切到那個資料夾）：

```bash
git init
git add .
git status                      # 看一下要上傳的檔案清單，確認沒有私人檔案
git commit -m "路書：3D 地圖、照片、騎乘紀錄、品質閘門"
git branch -M main
git remote add origin https://github.com/<你的帳號>/moto-roadbook.git
git push -u origin main
```

第一次 push 會跳出 GitHub 登入視窗，用**個人帳號**登入即可。

## 第 4 步：看 CI 自動執行（不用另外設定）

專案裡已經有 `.github/workflows/ci.yml`。**GitHub 看到這個檔案就會自動啟用**，每次 push 都會跑全部檢查。

1. 打開 repo 頁面 → 上方「**Actions**」分頁。
2. 會看到一筆正在跑的「CI」（黃色圓圈，約 5–8 分鐘）。
3. 跑完會變成 ✅（綠勾）或 ❌（紅叉）。點進去 →「**Summary**」往下捲，就會看到品質報告表格。
4. 同一頁最下方「Artifacts」→ `quality-report` 可以下載完整報告。打開裡面的 `coverage/index.html`，可以看到每一行有沒有被測到（綠色有、紅色沒有）。

**讓 README 的徽章生效**：打開 `README.md`，把第 3 行的 `<帳號>/<repo>` 換成你的，例如 `randy/moto-roadbook`，再 commit。之後 repo 首頁就會顯示 CI passing 或 failing。

**變異測試**（比較慢，每週一凌晨自動跑一次）：想手動跑的話，「Actions」→ 左側「Mutation testing」→ 右側「Run workflow」→ 綠色按鈕。

> 如果 Actions 分頁顯示「Workflows aren’t being run on this repository」，按「I understand my workflows, go ahead and enable them」。

## 第 5 步：開 GitHub Pages（「我在哪」藍點要用）

1. repo →「Settings」→ 左側「Pages」。
2. Source 選「Deploy from a branch」，Branch 選 `main`、資料夾 `/(root)` → Save。
3. 約 1–2 分鐘後，頁面上方會出現網址 `https://<你的帳號>.github.io/moto-roadbook/`。
4. 用手機瀏覽器打開，加到主畫面（README「我在哪」一節有步驟）。

## 之後每次更新

Claude 給你新的 zip 之後：

```bash
# 把新檔案覆蓋到同一個資料夾，然後：
git add .
git status                       # 看改了哪些檔案
git diff --stat                  # 每個檔案改了幾行
git commit -m "（照 Claude 給的 commit 訊息：為什麼、改了什麼、怎麼證明）"
git push
```

push 後到 Actions 看是 ✅ 還是 ❌。❌ 的話，把 Summary 的表格貼給 Claude 就好。

---

## 常見問題

| 狀況 | 怎麼辦 |
|---|---|
| push 時要密碼 | GitHub 已不接受密碼。用跳出的瀏覽器登入視窗，或安裝 GitHub Desktop |
| Actions 一直是黃色 | 第一次要下載 Chrome 和 Uncle Bob 的工具，大約 5–8 分鐘 |
| CI ❌ | 點進去看 Summary 表格是哪一關，再看 `docs/QUALITY_GUIDE.md` 那一關「❌ 時代表」 |
| Pages 404 | 等 2 分鐘；確認 Settings → Pages 有選 `main`；網址最後要有 `/` |
