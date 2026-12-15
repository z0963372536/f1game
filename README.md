# APEX GP — 3D F1 Time Trial

基於 **Vite + TypeScript + Three.js** 打造的網頁端 3D F1 單人計時賽遊戲，支援電腦鍵盤與手機多點觸控操作，具備多視角切換、GT 風格儀表板與 Web Audio 即時引擎聲浪。

## 操作方式

- **電腦鍵盤**：
  - `W` / `↑`：油門
  - `S` / `↓`：煞車 / 倒車
  - `A` `D` / `←` `→`：轉向
  - `C`：切換視角（`T-CAM` / `COCKPIT` 駕駛艙 / `CHASE` 車後追尾）
  - `R`：重置回賽道
- **手機觸控**：橫屏自動顯示左下虛擬方向鍵與右下油門／煞車踏板。

## 本地開發與建置

```bash
npm install
npm run dev
```

建置生產版本：

```bash
npm run build
```

## 3D 模型來源與致謝（Credits）

- **F1 賽車模型**：[LuizZed36](https://sketchfab.com/LuizZed36)
- **樹木模型 1**：[Daniel](https://sketchfab.com/danielpetrov)
- **樹木模型 2**：[denoises](https://sketchfab.com/denoises)
