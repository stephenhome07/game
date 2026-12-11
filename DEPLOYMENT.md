# Hoyu Science Mystery Dungeon

這是一個可直接放到 GitHub Pages 的純靜態 HTML5 遊戲原型。入口是 `index.html`，題庫位於 `battleQuiz.json`，遊戲程式和樣式分別位於 `src/app.js` 與 `styles.css`。

## 本地測試

不要直接雙擊 `index.html`，因為瀏覽器會限制 `fetch('./battleQuiz.json')`。在專案根目錄執行：

```bash
python3 -m http.server 4173
```

然後開啟 `http://localhost:4173/`。離線展示登入可用：

```text
demo / 0000
```

## GitHub Pages

1. 將整個專案目錄的內容推送到 GitHub repository。
2. 在 repository 的 **Settings → Pages**，選擇 **Deploy from a branch**。
3. 選擇 `main` 分支及 `/ (root)`，儲存後等待 GitHub Pages 建立網站。
4. 若使用子目錄網址，所有現有路徑已使用 `./` 相對路徑，不需要改 `base`。
5. 確認 `index.html`、`styles.css`、`src/app.js`、`battleQuiz.json` 及 `assets/sprites/` 一起提交。

## Firebase

`src/app.js` 會先嘗試以 Firebase Web SDK 連接物理資料庫的 `meta/gameHubConfig`，讀不到時使用預設 RTDB URL。Firebase 連接失敗不會阻止遊戲，畫面會顯示 `LOCAL MODE`。

正式上線前，請在 Firebase Console 完成：

- Firestore：物理與化學資料庫的 `meta/studentRoster`、`students/{sid}`。
- Firestore：`hoyu-rpg-hub` 的 `players/{sid}`，使用 merge 更新，保留原有跨科自習欄位。
- Realtime Database：`leaderboard`、`lobbyBroadcasts` 與 `lobbyChat`。
- Firebase Security Rules：限制學生只能讀寫自己的玩家資料，留言限制長度與頻率，教師管理操作使用獨立管理流程。
- 生產環境不要把管理碼寫死在前端；改以受保護的 `meta/adminConfig` 或正式身份驗證取代展示用預設碼。

目前原型的離線展示會以 `localStorage` 保存玩家與留言，以 `sessionStorage` 保存迷宮流程。Firebase 雲端寫入只在回城或死亡結算時嘗試，對應每局最多兩次 Firestore 寫入的設計方向。

## 教師預覽

在登入頁按右上角「教師」，輸入預設展示管理碼：

```text
hoyu_sci_admin_2026
```

教師模式不扣學生積分，也不會把預覽進度寫回學生帳戶。正式部署時請改用受保護的管理設定，並同步收緊 Firestore 與 RTDB 規則。

## 目前可試玩的內容

- 繁中／英文切換、PC 鍵盤與手機觸控 D-pad。
- 三個理科職業、7 選 4 技能、自由屬性點與雙流派天賦介面。
- 隨機迷宮、13×13 視野、迷你地圖、腰帶道具、普通怪物與 20 隻 BOSS 名單。
- 技能與 BOSS 攻擊的 12 秒雙語概念題，包含 60 題物理／化學題庫。
- 1–100F 經驗、金幣、積分入場、回城結算、死亡金幣懲罰、商店與酒館留言板。
- 16-bit 理科像素圖資源位於 `assets/sprites/`。
