# Cờ XHCN: luật đơn giản (bản chốt)

Bản này **thay thế** luật ở `SPEC.md` (bản gốc phức tạp, giữ lại để tham khảo). Chủ dự án đã chơi thử bản độc lập
https://cuongcuchi3010-art.github.io/co-xhcn/ và chốt luật dưới đây.
Mọi con số nằm ở `shared/src/xhcn/rules.ts` (`XHCN`).

1. Mỗi người là Chủ tịch một tỉnh, ngân sách khởi đầu 1.500 tỷ. Tung xúc xắc, đi quanh bàn như Cờ Tỷ Phú.
2. **Dự án** (24 ô, 8 mỗi ngành CN / NN / KT) và **hạ tầng** (4 ô 5, 15, 25, 35):
   - Ô trống: đầu tư theo giá trên ô (giá trùng bàn Cổ điển). Mặc định không đấu giá.
   - Ô dự án của mình: được nâng **1 cấp** mỗi lần dừng, tối đa cấp 3. Giá nâng = `houseCost` của ô cũ (ô 12, 28: 100).
   - Ô của tỉnh khác: trả **phí** = giá × [0,5; 1,5; 3; 4,5] theo cấp. Hạ tầng: 25 × số hạ tầng chủ đang có. Ô thế chấp: miễn phí.
3. **Kho Bạc (ô 0)**: mỗi lần đi qua hoặc dừng ở đây (kể cả đi tới bằng thẻ), tỉnh quyết toán kỳ k (k tăng 1 mỗi lần):
   - Thu nhập dự án = Σ giá × [0,20; 0,40; 0,65; 0,90] theo cấp (dự án không thế chấp)
     × 1,5 nếu đủ 3 ngành × 1,6 nếu đã Tự Chủ Tài Chính.
   - \+ 40 × số hạ tầng (không thế chấp).
   - \+ trợ cấp Trung ương 150 (chỉ khi chưa Tự Chủ Tài Chính).
   - − chi an sinh 60 × k × (1 + 10% × số dự án + 7% × tổng cấp nâng cấp).
   - Dương thì cộng tiền. Âm thì thành khoản nợ ngân hàng (lý do `settlement`), thiếu thì vào Gom tiền.
   - **5 kỳ đầu** (trước lần quyết toán thứ 5): mỗi kỳ mỗi tỉnh chỉ mua tối đa **2 ô** (dự án + hạ tầng) từ Trung Ương; đủ 2/2 mà dừng ở ô trống thì được báo; giao dịch ô cho tỉnh khác để giảm số đếm (mỗi ô giao đi −1) rồi mua tiếp. Nhận ô qua giao dịch cũng tính (mỗi ô +1); giao dịch làm một tỉnh vượt 2/2 thì không được.
4. **Đủ 3 ngành**: có ít nhất 1 dự án không thế chấp ở mỗi ngành.
5. **Tự Chủ Tài Chính**: hành động `reform` trong lượt mình, trước khi tung (pha `awaitRoll`). Tốn 200 tỷ, một lần, không quay lại.
6. **Thiếu tiền**: Gom tiền như cũ: bán cấp (nhận 50% giá nâng) và thế chấp (50% giá). Cộng lại đúng 50% vốn đã bỏ vào,
   giống "bán cho Trung ương" ở bản độc lập. Vẫn thiếu thì sụp đổ; phá sản luôn kiểu `bankBuyout` (ô về trống).
7. Ô 4: nộp 10% tiền mặt. Ô 38: nộp 100. Ô 20 Dự Án Trọng Điểm: chọn 1 ô của mình, phí ghé thăm ×2–×3 ngẫu nhiên (như Lễ Hội; tối đa 3 ô cùng lúc, quá thì ô cũ nhất hết). Thanh Tra như Tạm Giữ.
8. **Mức thuế** (chọn trong lượt mình, có hiệu lực từ lần quyết toán sau): Thấp — thu nhập dự án ×0,8, phí ghé thăm ×0,8, an sinh ×0,85, giá nâng cấp ×0,8; Vừa ×1; Cao — thu nhập ×1,3, phí ×1,2, an sinh ×1,2, nâng cấp ×1,2. Giữ thuế Cao từ kỳ thứ 2 liên tiếp: dân bất bình, an sinh ×1,35.
9. Thẻ: 16 Chỉ Thị Trung Ương (ô 2, 17) + 17 Biến Động (ô 22, 36), nội dung ghi rõ số tiền. Thẻ Biến Động "Hoán đổi danh phận": đổi toàn bộ tỉnh (ngân sách, dự án, hạ tầng, Tự Chủ, thuế, số kỳ quyết toán, vốn ODA) với một tỉnh khác chọn ngẫu nhiên.
10. **Sòng Bạc Tiền (ô 7)** và **Đấu Trí (ô 33)**: như Freestyle. Sòng Bạc Tiền: mọi người cược tiền mặt, không giới hạn. Đấu Trí: vào cửa ngẫu nhiên 20–200 tỷ (bước 10), nhất 75%, nhì 25% tổng quỹ.

Mô phỏng bản độc lập (bot, 300–400 ván): ván 4 tỉnh khoảng 37 vòng; một tỉnh Tự Chủ Tài Chính trong 4 tỉnh thắng ~26%.
