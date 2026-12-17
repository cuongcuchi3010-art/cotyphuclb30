# Cờ Tỷ Phú CLB30 (app mới): luật chơi

App riêng trong thư mục `clb30/` của repo (không đụng app 3 chế độ đang chạy ở gốc repo).
Nguồn: lệnh "Cờ Tỷ Phú CLB30 – Phase 2". Chỉ lấy **cơ chế**; tên ô, chữ, hình, âm thanh đều tự đặt cho CLB30.
Đã chốt (17/12/2026): bàn 32 ô, bản đồ đầu tiên Sài Gòn, Khiên chỉ chặn thẻ tấn công, dùng tên riêng và thang Cúp như dưới đây.

Mọi con số dưới đây là bản chơi thử, gom ở `packages/engine/src/economy.ts` để chỉnh sau khi mô phỏng bot.
Tiền hiển thị theo đơn vị **k** (nghìn): `300k`, `1.200k`.

---

## 1. Tóm tắt 30 giây

1. Tung 2 xúc xắc, đi theo tổng. Ra đôi thì tung tiếp; ra đôi 3 lần liền thì vào ô kẹt.
2. Dừng ở ô trống: mua đất và xây luôn nhà (vòng đầu tối đa Nhà 2).
3. Dừng ở ô người khác: trả thuê, rồi được quyền **mua lại** ô đó với giá gấp đôi số chủ đã đầu tư.
4. Thắng ngay khi giữ trọn **một cạnh bàn**, **3 nhóm màu** hoặc **4 Homestay**, hoặc là người cuối còn lại.
5. Hết giờ thì ai nhiều tài sản nhất thắng.

## 2. Bàn cờ

32 ô: 4 góc + 7 ô mỗi cạnh.

| Ô   | Cạnh 1 (1–7) | Cạnh 2 (9–15) | Cạnh 3 (17–23) | Cạnh 4 (25–31) |
| --- | ------------ | ------------- | -------------- | -------------- |
| 1   | Nhóm A       | Nhóm C        | Nhóm E         | Nhóm G         |
| 2   | Nhóm A       | Vận may       | Nhóm E         | Nhóm G         |
| 3   | Vận may      | Nhóm C        | Homestay       | Homestay       |
| 4   | Nhóm B       | Homestay      | Vận may        | Nhóm H         |
| 5   | Nhóm B       | Nhóm D        | Nhóm F         | Đóng quỹ       |
| 6   | Homestay     | Nhóm D        | Nhóm F         | Nhóm H         |
| 7   | Nhóm B       | Nhóm D        | Nhóm F         | Nhóm H         |

- Góc: 0 Xuất phát, 8 ô kẹt, 16 ô đăng cai, 24 ô bay.
- 20 thành phố chia 8 nhóm màu: mỗi cạnh có 1 nhóm 2 ô + 1 nhóm 3 ô.
- 4 Homestay (Resort), mỗi cạnh 1. 3 ô Vận may (Cơ hội), 1 ô Đóng quỹ (Thuế).
- Mỗi cạnh có đúng 6 ô mua được (5 thành phố + 1 Homestay): đây là điều kiện "thắng một cạnh".
- Bản đồ là dữ liệu (`packages/engine/src/maps/*.ts`): cùng khung trên, khác tên ô, màu, giá.

**Tên riêng** (để trong file chữ, không viết cứng trong luật):

| Cơ chế                    | Tên CLB30 đề xuất |
| ------------------------- | ----------------- |
| Xuất phát                 | Điểm danh CLB     |
| Đảo hoang (ô kẹt)         | Ngồi chờ ở quán   |
| Du lịch (ô bay)           | Phượt             |
| Giải vô địch (ô đăng cai) | Cúp CLB30         |
| Lễ hội                    | Tiệc              |
| Resort                    | Homestay          |
| Cơ hội                    | Vận may           |
| Thuế                      | Đóng quỹ          |

## 3. Một lượt

1. Đầu lượt, nếu đang kẹt: chọn trả **200k** để ra, hoặc tung tìm đôi.
2. Tung 2 xúc xắc, quân đi từng ô. Qua hoặc dừng ở Xuất phát nhận **300k**.
3. Xử lý ô vừa dừng (mục 4–6).
4. Ra đôi thì tung tiếp. Ra đôi lần thứ 3 liền thì vào ô kẹt ngay, không đi.
5. Đồng hồ: **15 giây** để tung, **20 giây** cho mỗi quyết định. Hết giờ máy làm thay: tự tung, không mua, không mua lại, khi thiếu tiền thì tự bán ô có giá trị đầu tư thấp nhất.

**Vòng** của một người = số lần người đó đã đi qua hoặc dừng ở Xuất phát. Vòng đầu là vòng 0.

## 4. Mua và xây

Cấp: Đất → Nhà 1 → Nhà 2 → Nhà 3 → Hotel.

- **Dừng ở thành phố trống:** bảng mua cho tích Đất + số nhà muốn xây, trả một lần.
  - Vòng 0 tối đa Nhà 2.
  - Từ vòng 1 tối đa Nhà 3.
  - Không bao giờ lên thẳng Hotel khi mua.
- **Dừng ở thành phố của mình:** xây thêm nhiều cấp một lần (theo giới hạn vòng). Đã có Nhà 3 thì lần này được lên Hotel.
- **Dừng đúng Xuất phát:** ngoài 300k, chọn 1 trong 2:
  - tung thêm 1 lần;
  - nâng 1 thành phố của mình lên 1 cấp, trả giá nâng (không lên Hotel bằng cách này).
- **Homestay:** chỉ mua, không xây.
- Giá nâng mỗi cấp tính theo giá đất của ô (bảng trong `economy.ts`).

## 5. Thuê và mua lại

- Dừng ở ô người khác: trả thuê.
  - Thành phố: theo cấp nhà; chủ giữ trọn nhóm màu thì thuê cả nhóm ×2.
  - Homestay: theo số Homestay chủ đang giữ (1/2/3).
- Hệ số nhân dồn: `thuê = thuê gốc × 2 (nếu trọn nhóm) × 1,5 (nếu có Tiệc) × hệ số Cúp (nếu đang đăng cai)`.
- Mọi khoản thuê làm tròn lên bội số 10k.
- **Mua lại:** trả thuê xong, người dừng được mua ô đó với giá **2 × tổng đầu tư của chủ** (đất + nhà), giữ nguyên nhà. Chủ không được từ chối.
  - Không mua lại được Hotel và Homestay.
  - Mua lại xong được xây thêm nếu đủ điều kiện (theo vòng của người mua).
  - Ô mua lại mất Tiệc và Cúp điện; giữ đăng cai Cúp (đăng cai đi theo ô).
- Ô đang bị **Cúp điện** không thu thuê.

## 6. Ô đặc biệt

- **Vận may:** rút 1 thẻ (mục 7).
- **Ô kẹt:** kẹt tối đa 3 lượt. Ra bằng: tung được đôi (đi luôn theo tổng, không tung tiếp), trả 200k đầu lượt, hoặc hết 3 lượt thì tự ra. Đang kẹt vẫn thu thuê bình thường.
- **Ô bay:** dừng ở đây là hết lượt ngay, kể cả vừa ra đôi. Lượt sau trả **50k** và chọn bay tới 1 ô chưa có chủ hoặc ô của mình (không bay tới góc). Bay qua Xuất phát vẫn nhận lương. Xử lý ô đó rồi tung tiếp như bình thường. Không đủ 50k thì tung như thường.
- **Ô đăng cai (Cúp):** dừng ở đây được trả **50k** để chọn 1 thành phố hoặc Homestay của mình làm nơi đăng cai.
  - Cả bàn chỉ có 1 nơi đăng cai. Người khác đăng cai thì Cúp chuyển sang ô của họ.
  - Hệ số tăng mỗi lần **có người đăng cai** (cả bàn dùng chung một thang): ×2, ×3, ×4, ×6, ×8, ×12 rồi giữ ×12.
- **Đóng quỹ:** nộp 10% tổng giá trị đất + nhà đang có (theo số đã đầu tư), làm tròn lên 10k.

## 7. Thẻ Vận may

Số lượng và giá trị ở `packages/engine/src/cards.ts`. Bộ đề xuất (16 thẻ):

| Thẻ               | Số lá | Hiệu ứng                                                                             |
| ----------------- | ----- | ------------------------------------------------------------------------------------ |
| Thưởng            | 2     | +100k / +200k                                                                        |
| Phạt              | 2     | −100k / −150k                                                                        |
| Động đất          | 1     | Hạ 1 cấp nhà một ô của đối thủ (người rút chọn); Hotel → Nhà 3                       |
| Khiên             | 2     | Giữ thẻ; tự chặn 1 lần bị thẻ tấn công nhắm vào. Không chặn tiền thuê                |
| Cúp điện          | 1     | 1 ô của đối thủ không thu thuê trong 2 vòng lượt                                     |
| Tặng quà          | 1     | Chuyển 100k cho người có ít tiền nhất (2 đấu 2: chỉ nhắm đối thủ)                    |
| Đi tới ô bất kỳ   | 1     | Chọn ô để đi tới (đi tiến, qua Xuất phát vẫn nhận lương)                             |
| Về Xuất phát      | 1     | Về Xuất phát, nhận lương, được chọn thưởng dừng đúng                                 |
| Vào ô kẹt         | 1     | Đi thẳng vào ô kẹt                                                                   |
| Ra ô kẹt miễn phí | 1     | Giữ thẻ, dùng khi đang kẹt                                                           |
| Tiệc              | 2     | Mở Tiệc ở 1 ô của mình (thuê ×1,5; mỗi người tối đa 1 ô Tiệc, mở ô mới thì ô cũ tắt) |
| Đóng quỹ          | 1     | Như ô Đóng quỹ                                                                       |

Thẻ tấn công (Động đất, Cúp điện) mở bảng chọn mục tiêu trên bàn. Không có mục tiêu hợp lệ thì thẻ mất tác dụng. Luật bàn có thể tắt cả nhóm thẻ tấn công.

## 8. Hết tiền và phá sản

- Thiếu tiền trả: chọn thành phố/Homestay để **bán**, nhận lại đủ số đã đầu tư (đất + nhà). Ô bán ra thành ô trống, mất Tiệc; nếu đang đăng cai thì Cúp mất (thang hệ số giữ nguyên).
- Bán hết vẫn thiếu: **phá sản**, rời ván. Ô còn lại (nếu có) thành ô trống; toàn bộ tiền mặt chuyển cho người được nợ (nợ ngân hàng thì về ngân hàng).
- Không có thế chấp, đấu giá, giao dịch, vay trong chế độ này.

## 9. Thắng

Thắng ngay khi:

1. Giữ **cả 6 ô mua được** trên một cạnh.
2. Giữ trọn **3 nhóm màu**.
3. Giữ **4 Homestay**.
4. Là người cuối còn lại.
5. **Hết giờ** (mặc định 20 phút, chủ phòng chọn 15/20/30): tổng tài sản cao nhất thắng. Tài sản = tiền mặt + tổng đầu tư đất và nhà. Hết giờ thì chơi nốt lượt đang dở.

Mỗi điều kiện 1–3 bật/tắt được trong Luật bàn. Màn kết quả ghi lý do thắng.

## 10. Luật bàn (chủ phòng chỉnh)

| Mục                                  | Mặc định               |
| ------------------------------------ | ---------------------- |
| Thời lượng ván                       | 20 phút (15 / 20 / 30) |
| Tiền khởi đầu                        | 2.000k                 |
| Lương Xuất phát                      | 300k                   |
| Thắng một cạnh / 3 nhóm / 4 Homestay | bật / bật / bật        |
| Mua lại                              | bật                    |
| Cấp nhà tối đa vòng đầu              | Nhà 2                  |
| Thời gian tung / quyết định          | 15 / 20 giây           |
| Thẻ tấn công                         | bật                    |

## 11. 2 đấu 2 (làm ở mốc sau)

- Thứ tự A1, B1, B2, A2 rồi lặp. Ví riêng.
- Nhóm màu, Homestay, cạnh tính trên đất cả đội. Thắng: một cạnh, **4 nhóm màu** hoặc 4 Homestay.
- Đất đồng đội: không thuê, không mua lại; được **Góp nhà** (mình trả, nhà thuộc đồng đội).
- **Cứu đồng đội:** đồng đội bán hết vẫn thiếu thì mình được hỏi trả giúp phần thiếu.
- Thẻ tấn công và Tặng quà chỉ nhắm đối thủ. Hết giờ: đội tổng tài sản lớn hơn thắng.

## 12. Bot

3 mức Dễ / Vừa / Khó. Bot chạy trên server (Durable Object), trễ giả 0,5–1,5 giây.
Bot biết: mua theo ngân sách và giữ tiền dự phòng; ưu tiên gom nhóm màu, Homestay; mua lại ô chặn đối thủ sắp thắng; chọn mục tiêu thẻ tấn công; chọn ô bay và nơi đăng cai hợp lý.
