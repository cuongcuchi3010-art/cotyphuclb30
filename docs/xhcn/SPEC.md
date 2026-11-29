# Cờ Xã Hội Chủ Nghĩa (Cờ XHCN): Spec triển khai

Chế độ chơi thứ 3 của Cờ Tỷ Phú CLB30, đứng cạnh `classic` và `freestyle`, với `rules.mode = 'xhcn'`.
Tài liệu này là bản chốt sau khi chủ dự án duyệt. Mọi con số chuẩn nằm trong `xhcn-data.json` ở cùng thư mục. Nếu spec và JSON lệch nhau thì **JSON đúng**.
`xhcn_sim.py` là mô phỏng Python đã dùng để cân bằng số liệu, dùng làm tham chiếu công thức.

---

## 1. Ý tưởng

- Mỗi người chơi là **Chủ tịch một tỉnh**. Mọi tỉnh khởi đầu với ngân sách bằng nhau (1.500 tỷ).
- Tỉnh phát triển 3 ngành: **CN** (Công nghiệp), **NN** (Nông nghiệp – Lương thực), **KT** (Kinh tế – Dịch vụ).
- Ngược với Cờ Tỷ Phú: tỉnh càng lớn thì bộ máy càng tốn. Mối nguy chính đến từ chi duy trì, chi an sinh tăng dần theo kỳ, và mất cân đối giữa các ngành.
- Mọi quyết định chi đầu tư phải giữ công bằng giữa các ngành (Nguyên tắc cân đối).
- Tỉnh có thể **Đổi Mới**, tức chuyển sang kinh tế thị trường định hướng XHCN: thu nhiều hơn, chi nhiều hơn, biến động và áp lực lớn hơn.
- Tỉnh không đủ ngân sách chi trả thì **sụp đổ**. Tỉnh trụ lại cuối cùng thắng.

## 2. Quyết định đã chốt

| # | Quyết định |
| --- | --- |
| X1 | Đổi Mới là lựa chọn **của từng tỉnh**, làm được ở đầu bất kỳ kỳ quyết toán nào (kể cả kỳ 1). Tốn 200 tỷ. **Một chiều**, không quay lại Kế hoạch hoá. |
| X2 | Giữ **3 ngành** (CN, NN, KT). An sinh không thành ngành riêng mà nằm trong khoản chi an sinh `a × k`. |
| X3 | Mỗi người **đặt tên tỉnh** khi vào phòng: tối đa 24 ký tự, mặc định `"Tỉnh " + biệt danh`. Tên tỉnh hiện trên thẻ người chơi, trong nhật ký và ở màn kết quả. |
| X4 | 4 ô METUB, MMusic, MonoX, Melive (5, 15, 25, 35) **đổi thành hạ tầng**: Cảng Biển, Ga Đường Sắt, Sân Bay, Đường Cao Tốc. Logo thương hiệu chỉ dùng ở Classic và Freestyle. |
| X5 | **Đấu thầu** (đấu giá) mặc định **tắt** trong chế độ này. Nếu chủ phòng bật thì dùng lại luồng đấu giá có sẵn, chỉ tỉnh nào qua được Nguyên tắc cân đối mới được trả giá. |
| X6 | Giữ thời lượng hiện tại: chi an sinh mỗi kỳ `a` = 70 (Kế hoạch) / 85 (Thị trường). Ván 4 tỉnh khoảng 50–57 vòng (60–75 phút). Giới hạn thời gian ván mặc định **60 phút**. |
| X7 | Số liệu là bản chơi thử. Mọi con số gom vào một chỗ (`XHCN_DEFAULTS`, nạp từ hoặc sao từ JSON) để chỉnh sau khi nhóm chơi thử. |
| X8 | Phá sản luôn theo kiểu `bankBuyout` (C2). Tài sản của tỉnh sụp đổ trở về Trung ương thành ô trống, **không đấu giá**. |
| X9 | Không có Sòng Bạc, Lễ Hội, thẻ Ác Quỷ, Đấu Trí (riêng của Freestyle). Không dùng luật "Dừng đúng Khởi Hành ×2" và hũ tiền Cà Phê. |

## 3. Thiết lập ván

- 2–6 tỉnh. Ngân sách khởi đầu 1.500 tỷ, chủ phòng chỉnh được trong khoảng 1.000–3.000 tỷ.
- Mọi tỉnh bắt đầu ở nền **Kế hoạch hoá** (`economy: 'plan'`).
- Chọn chế độ `xhcn` ở sảnh thì nạp bộ mặc định (giống cách FS1 nạp mặc định cho Freestyle) và ẩn các tuỳ chọn không áp dụng (X9).
- Bốc thăm thứ tự đi, đồng hồ lượt, vay, giao dịch, quyền ân huệ, bot, chat, tài khoản: giữ nguyên như hiện tại.
- Đơn vị tiền hiển thị là **tỷ**. Engine giữ nguyên số nguyên.

## 4. Ngành, cấp, điểm ngành, độ lệch

- Mỗi dự án thuộc đúng 1 ngành. Cấp dự án từ 0 đến 5, lưu ở `PropertyState.houses`:
  - Cấp 0: vừa đầu tư.
  - Cấp 1–4: nâng cấp (tương đương "nhà").
  - Cấp 5: **Trọng điểm Quốc gia** (tương đương "khách sạn").
- Dự án **tạm dừng** lưu ở `PropertyState.mortgaged = true`.
- **Điểm ngành** của một ngành = tổng `(1 + cấp)` của các dự án **đang hoạt động** (không tạm dừng) thuộc ngành đó.
- **Độ lệch** = điểm ngành cao nhất − điểm ngành thấp nhất (tính trên cả 3 ngành, ngành chưa có dự án thì là 0).
- Hạ tầng không thuộc ngành nào và không tính điểm.

## 5. Bàn cờ

Giữ đúng 40 vị trí và `kind` của `board.vi.ts`, nên hình học 2D, bàn thoi và 3D không đổi. Danh sách đầy đủ (tên, ngành, giá, thu/chi từng cấp) nằm trong `xhcn-data.json` → `board`. Tóm tắt:

| Ô | Thành |
| --- | --- |
| 0 | Kho Bạc – Kỳ Quyết Toán (qua hoặc dừng thì quyết toán, xem mục 7) |
| 2, 17, 33 | Chỉ Thị Trung Ương (bộ thẻ thay Khí Vận) |
| 7, 22, 36 | Biến Động (bộ thẻ thay Cơ Hội) |
| 4 | Nộp Ngân Sách Trung Ương: nộp 10% ngân sách đang có (làm tròn) |
| 38 | Quỹ Phòng Chống Thiên Tai: nộp 100 (Thị trường 150) |
| 5, 15, 25, 35 | Hạ tầng (X4) |
| 10 / 30 | Thanh Tra / Đoàn Thanh Tra Về Tỉnh (giống Tạm Giữ / Vào Tạm Giữ, phạt ra 50) |
| 20 | Hội Nghị Thi Đua: tổng điểm ngành ≥ 3 và độ lệch ≤ 1 thì nhận 100 (Thị trường 170) |
| 24 ô còn lại | Dự án: 8 ô NN, 8 ô CN, 8 ô KT. Hai ô tiện ích cũ 12 và 28 thành dự án CN. |

- Thu mỗi kỳ ở cấp L = `price × yieldFactorsByLevel[L]`, với hệ số `[0.30, 0.55, 0.80, 1.05, 1.30, 1.60]`.
- Chi duy trì mỗi kỳ ở cấp L = `price × upkeepFactorsByLevel[L]`, với hệ số `[0.12, 0.30, 0.48, 0.66, 0.84, 1.05]`.
- Giá nâng cấp = `houseCost` của ô cũ, ghi ở trường `upgradeCost` trong JSON.
- Màu ô theo ngành: CN, NN, KT mỗi ngành một màu riêng, hạ tầng màu xám. Chọn màu không trùng màu người chơi.

## 6. Dừng ô

| Dừng ở | Việc xảy ra |
| --- | --- |
| Dự án trống | Được **Đầu tư**: trả `price` (Thị trường ×1,25), phải qua Nguyên tắc cân đối. Không đầu tư thì ô để trống (hoặc đem đấu thầu nếu bật X5). |
| Dự án của mình | Được **nâng 1 cấp**: trả `upgradeCost` (Thị trường ×1,25), phải qua cân đối. Nếu dự án đang tạm dừng thì được khởi động lại: trả 55% `price`, phải qua cân đối với +(1 + cấp). |
| Dự án của tỉnh khác (đang hoạt động) | Trả **phí liên kết vùng** cho chủ = 25% thu mỗi kỳ của dự án đó, theo cấp hiện tại và nền kinh tế của chủ (×1,7 nếu chủ ở Thị trường), làm tròn. Không nhân chỉ số thị trường. Dự án tạm dừng thì miễn phí. Quyền ân huệ (C6) áp dụng cho khoản này. |
| Hạ tầng trống | Đầu tư 200 (Thị trường ×1,25). Không bị cân đối ràng buộc. |
| Hạ tầng của tỉnh khác | Trả 25 × số hạ tầng chủ đang giữ (hoạt động), ×1,5 nếu chủ ở Thị trường. |
| Thẻ | Xem mục 11. |
| Thuế, Thi Đua, Thanh Tra | Như bảng ở mục 5. |

Giao dịch (đổi tên thành "Chuyển giao dự án"), vay ngân hàng ("Trái phiếu địa phương", giữ nguyên N3), vay người chơi ("Hỗ trợ tỉnh bạn", N4–N5) và quyền ân huệ ("Miễn giảm phí liên kết", C6) đều giữ nguyên luật. Bên **nhận** dự án trong giao dịch phải qua cân đối.

## 7. Kỳ Quyết Toán

Kỳ quyết toán kích hoạt mỗi khi tỉnh qua hoặc dừng ở ô 0, kể cả khi đi tới ô 0 bằng thẻ. Lương Khởi Hành cố định bị bỏ. Ký hiệu:

- `k`: số thứ tự kỳ của **riêng tỉnh đó** (`settlements`, tăng 1 mỗi lần quyết toán, bắt đầu từ 1).
- `H`: số hạ tầng đang hoạt động tỉnh giữ.
- `E`: hệ số theo nền kinh tế (bảng dưới).

```
Thu  = Σ(thu dự án đang hoạt động) × E.yieldMult × (1 + 0.05 × H) × m
     + 40 × H × E.yieldMult
     + E.subsidy

Chi  = (Σ(chi duy trì dự án đang hoạt động) + 15 × H) × E.upkeepMult × (1 + 0.10 × Độ lệch) × (1.5 nếu đang chịu thẻ Lạm phát)
     + E.welfarePerSettlement × k

Ròng = Thu − Chi   (làm tròn tới tỷ; dương thì cộng, âm thì thành khoản nợ ngân hàng lý do 'settlement')
```

| Hệ số | Kế hoạch hoá (`plan`) | Thị trường (`market`) |
| --- | --- | --- |
| `yieldMult` | 1 | 1,7 |
| `upkeepMult` | 1 | 1,5 |
| `priceMult` (đầu tư, nâng cấp, hạ tầng) | 1 | 1,25 |
| `subsidy` (trợ cấp Trung ương mỗi kỳ) | 150 | 50 |
| `welfarePerSettlement` (a) | 70 | 85 |
| `maxImbalance` (ngưỡng lệch) | 2 | 3 |
| `allocationsPerSettlement` | 2 | 3 |
| `m` (chỉ số thị trường) | 1 | `1 + 0.07 × (tổng 2 xúc xắc − 7)`, từ 0,65 đến 1,35, máy chủ tung |
| Tiền trên thẻ Biến Động, Quỹ Thiên Tai | ×1 | ×1,5 |
| Thưởng Thi Đua | 100 | 170 |

Trình tự một kỳ quyết toán:

1. **Đổi Mới** (pha `reform`): chỉ hỏi khi tỉnh còn ở `plan`. Có 15 giây để chọn. Hết giờ, bot hoặc mất kết nối thì coi như không đổi. Đồng ý thì trả 200 (qua `debts` nếu thiếu tiền) và `economy = 'market'` có hiệu lực ngay cho kỳ này. Hộp thoại hiện dự báo Ròng của kỳ này theo cả hai nền; phần Thị trường ghi dạng khoảng với m = 0,65 và m = 1,35, mô phỏng bằng engine như UX4.
2. `k += 1`. Nếu ở `market` thì tung chỉ số thị trường; nhật ký và hộp kết quả ghi "Chỉ số thị trường ×0,86".
3. Tính Thu và Chi. Hiện **hộp Quyết Toán** chi tiết từng dòng (thu dự án, thu hạ tầng, trợ cấp, chi duy trì, phụ phí lệch, chi an sinh, ròng). Cộng hoặc trừ tiền. Thiếu thì vào pha Gom tiền (L9–L10). Xoá cờ Lạm phát.
4. **Phân bổ ngân sách** (pha `allocate`, 30 giây): tỉnh được nâng cấp tối đa `allocationsPerSettlement` dự án đang hoạt động của mình, mỗi lần trả giá nâng cấp và phải qua cân đối. Nâng nhiều lần cùng một dự án cũng được. Bấm Xong hoặc hết giờ thì thôi. Bot: nâng dự án thuộc ngành có điểm thấp nhất, giá nâng rẻ nhất trước, miễn sau khi trả còn ≥ 350 tỷ.
5. Quân cờ đi tiếp số bước còn lại, dừng ô như thường.

Tỉnh đã sụp đổ thì không quyết toán nữa.

## 8. Nguyên tắc cân đối

- **Lớp cứng.** Một hành động làm tăng điểm ngành chỉ hợp lệ nếu **độ lệch sau hành động ≤ `maxImbalance`** của nền kinh tế hiện tại. Áp dụng khi:
  - đầu tư dự án (+1);
  - nâng cấp, gồm cả nâng do thẻ và nâng ở bước Phân bổ (+1);
  - khởi động lại dự án tạm dừng (+1 + cấp);
  - nhận dự án qua giao dịch hoặc đấu thầu (kiểm tra cho bên nhận, tính gộp mọi dự án nhận về).

  Hành động làm giảm điểm (bán cấp, tạm dừng, cho đi) không bị chặn. Thẻ `exemptBalance` cho bỏ qua lớp cứng một lần.
- **Lớp mềm.** Chi duy trì ở mỗi kỳ nhân thêm `(1 + 0.10 × Độ lệch)` (xem mục 7).
- **Giao diện.** Nút Đầu tư hoặc Nâng cấp bị mờ khi vi phạm, ghi lý do, ví dụ "Mất cân đối: cần phát triển Nông nghiệp trước". Thẻ tỉnh hiện 3 thanh điểm ngành và số Độ lệch, tô cảnh báo khi Độ lệch ≥ ngưỡng.

## 9. Thiếu tiền, sụp đổ, thắng thua

- Pha Gom tiền giữ nguyên, chỉ đổi tên các lựa chọn:
  - **Thu hẹp dự án**: hạ 1 cấp, nhận 50% giá nâng cấp. Phải hạ đều: dự án có cấp cao nhất hạ trước (L8).
  - **Tạm dừng dự án**: nhận 50% `price`.
  - **Trái phiếu**: vay ngân hàng.
  - **Hỗ trợ tỉnh bạn**: vay người chơi.
  - **Xin miễn giảm**: quyền ân huệ, chỉ với phí liên kết.
- Sau tất cả vẫn thiếu thì tỉnh **sụp đổ** (X8): chủ nợ nhận phần tiền mặt còn lại. Mọi dự án và hạ tầng của tỉnh trở thành ô trống (cấp 0, hết tạm dừng, không chủ, không đấu giá). Thẻ Miễn Kiểm Điểm trả về bộ bài. Khoản vay xử lý như N5.
- **Thắng**: tỉnh trụ lại cuối cùng. Xếp hạng các tỉnh còn lại theo thứ tự sụp đổ, sụp sau xếp trên (L18).
- **Hết giờ** (giới hạn thời gian ván): xếp theo **Chỉ số Phát triển Tỉnh**:

```
Chỉ số = ( Ngân sách
         + Σ dự án hoạt động (price + cấp × upgradeCost)
         + Σ dự án tạm dừng (0.5 × price)
         + 200 × số hạ tầng
         − nợ còn lại + tiền đang cho vay )
         × (1 − 0.05 × Độ lệch)
```

## 10. Lượt và Thanh Tra

Giống Classic: tung đôi thì tung tiếp, 3 đôi liên tiếp thì vào Thanh Tra (ô 10). Ra Thanh Tra bằng một trong ba cách: tung đôi, nộp 50, hoặc dùng thẻ Miễn Kiểm Điểm. Lần tung thứ 3 mà chưa ra thì bắt buộc nộp (L1–L2).

## 11. Thẻ

Hai bộ 16 lá, đầy đủ trong `xhcn-data.json` → `decks`. Hiệu ứng mới cần thêm vào engine:

| `effect` | Ý nghĩa |
| --- | --- |
| `collectPerSector` / `payPerSector` | `perPoint` × điểm ngành `sector` của người rút (`'ALL'` = tổng 3 ngành). Có `marketMult` thì nhân thêm khi người rút ở Thị trường. |
| `collectIfBalanced` | Nhận `amount` nếu độ lệch ≤ `maxImbalance` (và tổng điểm > 0). |
| `payPerHolding` | `perHolding` × số dự án + hạ tầng đang giữ. |
| `payShareOfCash` | Nộp `share` × tiền mặt hiện có, làm tròn. |
| `exemptBalance` | Cộng `balanceExempt += count`. |
| `freeUpgradeLowest` | Pha `cardChoice` mới: người rút chọn 1 dự án đang hoạt động thuộc ngành có điểm thấp nhất, cấp < 5, để nâng 1 cấp miễn phí (qua cân đối). Không có dự án hợp lệ thì thẻ không có tác dụng. Hết giờ thì máy chọn dự án rẻ nhất. |
| `inflationNext` | `inflationNext = true` cho kỳ quyết toán tới. |
| `payPerImbalance` | `perPoint` × độ lệch hiện tại. |

Các hiệu ứng còn lại (`collect`, `pay`, `advanceTo`, `moveBack`, `goToJail`, `getOutOfJailCard`, `payEach`, `collectEach`) dùng lại loại có sẵn. Mọi số tiền trên bộ **Biến Động** nhân 1,5 khi người rút ở Thị trường. Bộ **Chỉ Thị** chỉ nhân khi thẻ có `marketMult`.

## 12. Bot

- Đầu tư dự án hoặc hạ tầng khi được phép và sau khi trả còn ≥ 250.
- Nâng cấp khi dừng ô của mình nếu sau khi trả còn ≥ 350.
- Phân bổ theo mục 7, bước 4.
- Khởi động lại dự án tạm dừng ở đầu lượt nếu sau khi trả còn ≥ 450.
- Đổi Mới ở một kỳ chọn ngẫu nhiên từ 2 đến 5, cố định cho mỗi bot lúc vào ván.
- Gom tiền theo thứ tự: bán cấp cao trước, rồi tạm dừng dự án rẻ trước.
- Từ chối giao dịch, không xin ân huệ (như O2).

## 13. Kiểm thử bắt buộc

- **Test đơn vị** (`shared/test/xhcn.test.ts`):
  - Công thức quyết toán với từng thành phần (H, Độ lệch, Lạm phát, m ở 2 đầu, `k`).
  - Lớp cứng chặn đúng ở ngưỡng 2 và 3.
  - Đổi Mới một chiều, trừ 200, áp dụng ngay cho kỳ đó.
  - Phí liên kết theo nền kinh tế của chủ.
  - Tạm dừng và khởi động lại (50% / 55%).
  - Sụp đổ trả ô về trống và không đấu giá.
  - Chỉ số Phát triển.
  - Từng loại `effect` thẻ mới.
- **Mô phỏng** (`shared/test/sim.ts` hoặc file riêng): 500 ván `xhcn` với bot, 2–6 tỉnh. Bất biến cần giữ:
  - Tiền mặt không âm ngoài pha Gom tiền.
  - Cấp luôn trong khoảng 0–5.
  - Độ lệch chỉ vượt ngưỡng sau hành động giảm điểm.
  - Mọi ván kết thúc.
  - Ván 4 tỉnh có trung vị khoảng 50–57 vòng (sai lệch ±10% so với bảng mục 14 là đạt).
- **Test phòng** (`worker/test/room.test.ts`): tạo phòng `xhcn`, đặt tên tỉnh, chơi qua 1 kỳ quyết toán gồm cả pha `reform` và `allocate` có hết giờ.
- Classic và Freestyle: **toàn bộ test hiện có phải còn xanh**.

## 14. Kết quả mô phỏng tham chiếu (bot đơn giản, 200–400 ván mỗi kịch bản)

| Kịch bản | Số vòng / ván (trung vị) | Tỉnh đầu tiên sụp ở vòng |
| --- | --- | --- |
| 4 tỉnh, tất cả giữ Kế hoạch | 57 | 47 |
| 4 tỉnh, tất cả Đổi Mới ở kỳ 3 | 49 | 35 |
| 4 tỉnh, 2 Đổi Mới ở kỳ 3 + 2 giữ Kế hoạch | 52–53 | 40 |
| 2 tỉnh, giữ Kế hoạch | 56 | 56 |
| 6 tỉnh, giữ Kế hoạch | 54 | 40 |
| 6 tỉnh, Đổi Mới ở kỳ 3 | 46 | 29 |

Hai đặc điểm khác:

- Trong ván 4 tỉnh, tỉnh Đổi Mới thắng khoảng 58–67% số ván, nhưng số vòng trụ được dao động mạnh hơn: độ lệch chuẩn 9,0 vòng, so với 6,7 vòng của Kế hoạch.
- Chọn Đổi Mới ở kỳ 1, kỳ 5, kỳ 10 hay không đổi cho tỉ lệ thắng gần như nhau (24% / 26% / 24% / 25%).

## 15. Ghi chép

Thêm mục **"Cập nhật lần N: chế độ Cờ XHCN"** vào `DECISIONS.md`, đánh số X1, X2… (bắt đầu từ bảng ở mục 2, rồi thêm các quyết định kỹ thuật phát sinh khi làm). Cập nhật `README.md` (dòng giới thiệu chế độ) và `RulesGuide.tsx` (trang luật Cờ XHCN).
