# Cờ Tỷ Phú CLB30 (app mới): kiến trúc

Chủ dự án chọn làm **app riêng** (17/12/2026), không gắn vào app 3 chế độ đang chạy ở gốc repo.
App mới nằm trọn trong thư mục `clb30/`: workspace pnpm riêng, lockfile riêng, deploy riêng.
App cũ (`shared/`, `worker/`, `client/` ở gốc repo) giữ nguyên, không bị ảnh hưởng.

## 1. Cấu trúc

```
clb30/
  package.json, pnpm-workspace.yaml   workspace riêng (chạy pnpm trong clb30/)
  docs/
    GAME_RULES.md                     luật đã chốt
    ARCHITECTURE.md                   tài liệu này
  packages/
    engine/                           luật thuần TypeScript, không UI, không mạng
      src/types.ts                    GameState, Action, GameEvent, Rules
      src/economy.ts                  mọi con số (đơn vị k) + luật bàn mặc định
      src/cards.ts                    bộ thẻ Vận may
      src/maps/build.ts               khung bàn 32 ô dùng chung
      src/maps/saigon.ts              bản đồ Sài Gòn
      src/engine.ts                   createGame, applyAction, truy vấn (thuê, giá trị, thắng…)
      src/bot.ts                      botDecision, 3 mức Dễ / Vừa / Khó
      src/rng.ts                      RNG có seed
      test/rules.test.ts              test từng luật
      test/sim.test.ts                mô phỏng 1.000 ván bot với bot
    shared/                           (M2) schema message zod giữa web và server
  apps/
    web/                              Vite + React + TypeScript, bàn 2D SVG
    server/                           (M2) Cloudflare Worker + Durable Object mỗi phòng
```

## 2. Engine

- `applyAction(state, by, action, rng) → { state, events }`. Không sửa state cũ. `by` là id người chơi, hoặc `'system'` (hết giờ ván, máy đi thay khi hết giờ lượt).
- Mọi quyết định của người chơi là một `phase` có kiểu: `roll`, `jail`, `travel`, `buy`, `build`, `buyback`, `startBonus`, `cupHost`, `cardTarget`, `debt`, `gameOver`. UI chỉ cần nhìn `phase` để biết hiện nút gì.
- `events` dùng cho animation (xúc xắc, quân đi), nhật ký và âm thanh. Engine không sinh câu chữ; chữ nằm ở `apps/web/src/content/vi.ts`.
- Đồng hồ (giờ ván, giờ lượt) do host giữ: hết giờ lượt thì gọi `timeoutAction(state)`; hết giờ ván thì gửi `{ type: 'TIME_UP' }` với `by = 'system'`.
- Giá trị ô tính từ cấp (đất + giá các cấp nhà), không lưu riêng: bán ô hoàn đúng giá trị này, mua lại = 2 × giá trị, thuế = 10% tổng giá trị.
- Ruleset 2 đấu 2 (M4) sẽ thêm `teams` vào state và các điểm rẽ: thứ tự lượt, `rentOf` (đất đồng đội = 0), `checkWin` (tính cả đội, 4 nhóm), thẻ chỉ nhắm đối thủ.
- Ruleset Monopoly cổ điển: không làm trong app này (app cũ ở gốc repo đã có chế độ Cổ điển).

## 3. Mốc

| Mốc    | Nội dung                                                                                                             | Trạng thái |
| ------ | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| **M1** | Engine đủ luật + test + mô phỏng 1.000 ván; bản đồ Sài Gòn; chơi trên 1 máy với 1–3 bot (bàn 2D)                     | đang làm   |
| M2     | Server Cloudflare (Durable Object mỗi phòng), tạo bàn / mã / link, phòng chờ, đồng hồ lượt server, kết nối lại, chat |            |
| M3     | Chơi ngay, Các bàn, Lịch sử ván, Cách chơi, Tủ đồ, Cài đặt, i18n VI/EN, PWA, thêm 2–3 bản đồ                         |            |
| M4     | 2 đấu 2, tinh chỉnh bot 3 mức                                                                                        |            |
| M5     | Màn hình chung (QR, tay cầm, rung, lắc để tung)                                                                      |            |
| M6     | Giải đấu, nhạc YouTube chung, bàn 3D                                                                                 |            |

## 4. Deploy (từ M2)

Worker riêng trên Cloudflare, tên khác app cũ (đề xuất `clb30-v2`), **Root directory** là `clb30`.
Mỗi lần push nhánh, Cloudflare dựng bản xem thử.

## 5. Nguyên tắc

- Chỉ học cơ chế của game tham khảo. Không dùng tên, hình, âm thanh, câu chữ, mã của game đó; không truy cập trang đó.
- Hình vẽ bằng SVG/CSS tự làm. Asset ngoài (nếu có) ghi nguồn + giấy phép ở `clb30/ASSETS.md`.
- Không quảng cáo, không nạp tiền, không tài khoản bắt buộc.
