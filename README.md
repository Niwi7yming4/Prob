# 機統複習前端

本專案整理 Assignment 5-8 的指定題目解法，以及第 9 章到第 10 章考試範圍重點。

## 本地啟動

```bash
npm install
npm run dev
```

## 建置

```bash
npm run build
npm run preview
```

Vite 設定使用 `base: './'`，build 後會輸出到 `docs/`，上傳到 GitHub Pages 子路徑時也能正常載入靜態資源。

## GitHub Pages

### 最簡單方式：Deploy from branch

推到 GitHub 後：

1. 進入 GitHub repo 的 `Settings`。
2. 點左側 `Pages`。
3. 在 `Build and deployment` 的 `Source` 選 `Deploy from a branch`。
4. `Branch` 選 `main`，資料夾選 `/docs`，按 `Save`。
5. 部署完成後，Pages 網址通常會是 `https://niwi7yming4.github.io/Prob/`。

不要選 `/root`，因為 repo 根目錄的 `index.html` 是 Vite 本地開發用，GitHub Pages 直接讀它時會去抓 `/src/main.tsx`，造成 404。

### 進階方式：GitHub Actions

本專案也提供 GitHub Actions 部署設定。若要用 Actions：

1. 進入 GitHub repo 的 `Settings`。
2. 點左側 `Pages`。
3. 在 `Build and deployment` 的 `Source` 選 `GitHub Actions`。
4. 回到 `Actions` 分頁，等待 `Deploy Vite site to Pages` 跑完。
5. 部署完成後，Pages 網址通常會是 `https://niwi7yming4.github.io/Prob/`。

## 編碼

所有原始碼以 UTF-8 without BOM 儲存。若在 Windows PowerShell 讀取中文檔，請使用 `-Encoding UTF8`。

## SMT 影像判讀預試

[開啟預試](https://niwi7yming4.github.io/Prob/safety-quiz/)

- 直接開始練習。左方向鍵選無偏移，右方向鍵選有偏移。再按同一方向鍵或 Enter 確認，也可點同一個選項兩下。
- 題本、匿名代碼與順序自動分配，預設昏暗版比同一張明亮版低 4 EV。施測者可用 `?setup=1` 指定設定。
- 題庫使用藍色電路板的 R0805 俯視照片，統一判斷元件位置偏移。兩組練習各 8 題，練習中的 AI 建議都正確。正式題 48 題，其中 34 則 AI 建議正確，作答後填 TiA 問卷。
- 結果可在本機匯出 JSON 或 CSV。頁面無後端資料收集。
- 維護 `public/safety-quiz/`，Vite 會複製到 `docs/safety-quiz/`。影像的原圖出處、授權及重建方式見該目錄的 `image-credits.txt`。
