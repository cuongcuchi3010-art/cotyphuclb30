# Chế độ CLB30: kiến trúc và cách gắn vào repo

Lệnh gốc cho hai đường: repo mới, hoặc gắn thành **một chế độ** trong app hiện có (mục 10 của lệnh).
Repo này đã có sẵn gần hết hạ tầng mốc M2–M3 của lệnh, nên đề xuất **gắn thành chế độ `clb30`**.

## 1. Repo hiện có cho sẵn những gì

| Lệnh yêu cầu                                           | Đã có trong repo                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Server giữ luật, client gửi hành động, RNG phía server | `worker/src/room.ts` (1 Durable Object / phòng), `shared/src/engine.ts` `applyAction(state, by, action, rng)` |
| Tạo phòng, mã phòng, link mời, phòng chờ, chủ phòng    | `Lobby.tsx`, `RoomPage.tsx`, `worker/src/index.ts`                                                            |
| Kết nối lại đúng ghế, reload không mất ván             | token ghế + tài khoản (`accounts.ts`), DO storage                                                             |
| Đồng hồ lượt chạy trên server, hết giờ máy đi thay     | `room.ts` alarm + `timeoutAction`                                                                             |
| Bot chạy trên server, người rời thì bot thay           | `shared/src/bot.ts` `botDecision`, `room.ts` `autoPlan`                                                       |
| Chat, chống spam, khán giả                             | có                                                                                                            |
| Giới hạn thời gian ván, xếp hạng tài sản khi hết giờ   | `gameEndsAt`, `standings`                                                                                     |
| Deploy Cloudflare từ GitHub                            | README, `worker/wrangler.toml`                                                                                |
| Ruleset "Monopoly cổ điển" (mục 2 của lệnh)            | chính là chế độ **Cổ điển** đang có: không cần làm lại                                                        |

Những gì **chưa có** và chế độ CLB30 cần: bàn 32 ô, đơn vị tiền "k", mua đất kèm cấp nhà, mua lại, ô bay, ô đăng cai, điều kiện thắng nhanh, 2 đấu 2, Màn hình chung (QR), Giải đấu, i18n EN, PWA.

## 2. Quyết định chính: engine CLB30 tách riêng

`shared/src/engine.ts` (~3.000 dòng) phục vụ 3 chế độ trên bàn 40 ô, rẽ nhánh bằng `isFreestyle` / `isXhcn`.
Luật CLB30 khác từ gốc (32 ô, mua kèm cấp, mua lại, thắng theo cạnh, không thế chấp/đấu giá/giao dịch).
Nhồi thêm nhánh `isClb30` vào engine cũ sẽ làm rối và dễ làm hỏng 3 chế độ đang chạy.

**Đề xuất:** engine CLB30 là module thuần riêng, không import gì từ `engine.ts`:

```
shared/src/clb30/
  types.ts        Clb30State, Clb30Action, Clb30Event, Clb30Rules
  economy.ts      mọi con số: lương, phạt, giá, thuê, hệ số Cúp, đồng hồ
  cards.ts        bộ thẻ Vận may (hiệu ứng + số lá)
  maps/
    index.ts      danh sách bản đồ
    saigon.ts     bản đồ đầu tiên (tên ô, nhóm màu, giá)
  engine.ts       createClb30Game, applyClb30Action(state, by, action, rng) → { state, events }
  rules.ts        hook theo ruleset: onLand, calcRent, checkWin, canBuy, maxLevel…
  bot.ts          clb30BotDecision (3 mức)
  timeout.ts      clb30TimeoutAction
  log.vi.ts       mô tả sự kiện bằng tiếng Việt
shared/test/clb30/
  *.test.ts       test từng luật (Vitest)
  sim.test.ts     mô phỏng 1.000 ván bot với bot: không treo, bất biến tiền, cân bằng
```

- Hook ruleset (`rules.ts`) để sau này thêm biến thể 2 đấu 2 mà không sửa lõi: 2v2 thay `checkWin`, `calcRent` (đất đồng đội = 0), thứ tự lượt.
- Engine giữ số nguyên (đơn vị k). Chữ hiển thị chỉ ở `log.vi.ts` và file chữ client.

## 3. Gắn vào phòng chơi (worker)

`room.ts` đang gọi thẳng các hàm của engine cũ. Thêm một lớp **adapter theo chế độ**:

```ts
interface RulesetAdapter<S, A> {
  create(players, rules, rng): { state: S; events };
  apply(state: S, by, action: A, rng): { state: S; events };
  timeoutAction(state: S): { by; action: A } | null;
  botDecision(state: S, botId): Plan<A> | null;
  deadlineKey(state: S): string;
  describe(ev, state: S): string;
  isOver(state: S): boolean;
}
```

- `snap.game` thành union có thẻ: `{ ruleset: 'classic', state: GameState } | { ruleset: 'clb30', state: Clb30State }`.
- Ván cũ đã lưu trong DO (không có `ruleset`) được đọc là `classic`: không mất ván đang chơi khi deploy.
- Giao thức (`protocol.ts`, zod): thêm nhánh hành động `clb30` vào message `action`; message `state` mang `ruleset`.
- Phòng chờ, chat, khán giả, kick, tài khoản, cổng BÁO DANH: dùng chung, không đổi.

## 4. Giao diện (client)

- Phòng chờ: thêm nút chế độ **CLB30** cạnh Cổ điển / Freestyle / Cờ Chủ tịch; panel Luật bàn riêng (mục 10 luật).
- Màn chơi riêng `Clb30Game.tsx`, dùng lại khung trang, danh sách người chơi, chat, menu.
- Bàn cờ 2D mới `Clb30Board.tsx` (SVG): hình học chung cho bàn N ô (`ringGeometry(n)`), không đụng `Board.tsx` / `Board3D.tsx` của bàn 40 ô.
- Popup: mua đất + tích cấp nhà (hiện tổng tiền), trả thuê + mua lại, thẻ Vận may, chọn ô trên bàn (bán, bay, đăng cai, mục tiêu thẻ), thưởng dừng đúng Xuất phát, thông tin ô (giá, thuê từng cấp, chủ, hệ số).
- Đơn vị tiền: thêm `'k'` vào `format.ts` (`setMoneyUnit('k')`), hiển thị `300k`, `1.250k`.
- Chữ: `client/src/strings.clb30.vi.ts` (tên ô đặc biệt, nút, popup). Khi làm i18n EN thì thêm `strings.clb30.en.ts`.
- Hình: SVG/CSS tự vẽ. Asset ngoài (nếu có) ghi nguồn và giấy phép ở `ASSETS.md`.

## 5. Mốc đề xuất cho Phase 2

Vì hạ tầng online đã có, gộp M1 + M2 của lệnh thành một mốc, bỏ chế độ hot-seat một máy (chơi với bot đã chạy được qua phòng online).

| Mốc      | Nội dung                                                                      | Xong khi                                                                       |
| -------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **P2.1** | Engine CLB30 đủ luật mục 3–9 + test từng luật + mô phỏng 1.000 ván            | `pnpm test` xanh, 1.000 ván không treo                                         |
| **P2.2** | Adapter trong worker + giao thức + bot Vừa                                    | test tích hợp phòng: tạo phòng CLB30, chơi hết ván với bot, reload về đúng ghế |
| **P2.3** | Giao diện: bàn 32 ô, popup, Luật bàn, màn kết quả, bản đồ đầu tiên            | chơi hết 1 ván trên điện thoại dọc                                             |
| P2.4     | 2 đấu 2, bot 3 mức, thêm 2 bản đồ                                             |                                                                                |
| P3       | Màn hình chung (QR, tay cầm, rung, lắc), Giải đấu, i18n EN, PWA, nhạc YouTube |                                                                                |

Sau mỗi mốc: ghi `DECISIONS.md` (mục CLB30), chạy `pnpm test`, `pnpm lint`, `pnpm typecheck`, push nhánh để Cloudflare dựng bản xem thử.

## 6. Không làm / ngoài phạm vi

- Không đổi luật, dữ liệu, giao diện của Cổ điển, Freestyle, Cờ Chủ tịch.
- Không sao chép tên, hình, âm thanh, câu chữ, mã của game tham khảo; không truy cập trang đó.
- Không quảng cáo, nạp tiền.
