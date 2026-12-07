# DECISIONS — các quyết định khi xây dựng Cờ Tỷ Phú CLB30

Ghi lại những chỗ SPEC chưa nói rõ hoặc phải điều chỉnh, kèm lý do.

## Kiến trúc & triển khai

| #   | Quyết định                                                                                                            | Lý do                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | **Chạy trên Cloudflare Workers + Durable Objects** (mỗi phòng 1 Durable Object), thay cho Node + Docker.              | Chủ dự án chọn phương án _không phải thuê server_. Gói Workers miễn phí là đủ cho nhóm bạn chơi. Tên miền `gauvd.site` đã nằm trên Cloudflare.         |
| A2  | **WebSocket thuần thay cho Socket.IO.**                                                                               | Socket.IO không chạy được trên Workers. Client tự viết phần kết nối lại (backoff tối đa 10 giây) và ping 25 giây để Cloudflare không cắt kết nối rảnh. |
| A3  | **Lưu ván bằng storage của Durable Object (SQLite-backed)** thay cho SQLite/file JSON.                                | Snapshot phòng được ghi sau mỗi hành động. Restart hay deploy lại đều không mất ván.                                                                   |
| A4  | Logic phòng nằm trong `worker/src/room.ts` (`RoomCore`), **không phụ thuộc Cloudflare**.                              | Test tích hợp chạy được bằng client giả trong Node (`worker/test/room.test.ts`). Durable Object chỉ là lớp bọc mỏng.                                   |
| A5  | Đồng hồ (hết lượt, đấu giá, bot, mất kết nối, dọn phòng) dùng **Durable Object alarm**. Mỗi lần chỉ hẹn mốc gần nhất. | Durable Object có thể "ngủ" (hibernation) khi không có tin nhắn, nhờ vậy ít tốn quota miễn phí.                                                        |
| A6  | RNG phía server dùng `crypto.getRandomValues` với rejection sampling (không lệch).                                    | Trên Workers không có `crypto.randomInt` nếu không bật nodejs_compat. Kết quả tương đương.                                                             |
| A7  | **Bỏ `MAX_ROOMS`.**                                                                                                   | Durable Objects không có bộ đếm toàn cục rẻ. Mỗi phòng tự xoá sau 2 giờ không hoạt động. Gói miễn phí tự giới hạn tải.                                 |
| A8  | **Không có Dockerfile.**                                                                                              | Không cần cho Cloudflare. Nếu sau này muốn tự host, engine (`shared/`) và `RoomCore` dùng lại được với một server WebSocket Node nhỏ.                  |
| A9  | Tạo phòng qua `POST /api/rooms`, trả về `code` và `hostKey`. Ai vào phòng kèm `hostKey` thì là chủ phòng.             | Tránh trường hợp người khác vào trước và "cướp" quyền chủ phòng.                                                                                       |
| A10 | `/logos/*`, `/images/*` chưa có file thì trả **404** (không trả trang SPA).                                           | Để client nhận biết và hiển thị huy hiệu chữ thay thế.                                                                                                 |

## Luật chơi

| #   | Quyết định                                                                                                                                                                                                                                                                                            | Ghi chú                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| L1  | Hết đôi khi đang tung lần thứ 2 hoặc 3 mà bị vào tạm giữ (thẻ / ô 30): lượt kết thúc, không tung thêm.                                                                                                                                                                                                | Theo luật gốc.                                                         |
| L2  | Trả 50 hoặc dùng thẻ ra tạm giữ, rồi tung được đôi: **vẫn được tung tiếp** như lượt bình thường. Chỉ trường hợp _ra bằng tung đôi_ là không được tung thêm.                                                                                                                                           | Theo luật gốc.                                                         |
| L3  | Thẻ "đi lùi 3 ô" không bao giờ nhận lương Khởi Hành. Từ Cơ Hội ô 36 lùi về Khí Vận ô 33 thì rút tiếp thẻ Khí Vận.                                                                                                                                                                                     | Theo luật gốc.                                                         |
| L4  | Luật "Dừng đúng Khởi Hành nhận 400" chỉ áp dụng khi **dừng bằng xúc xắc**. Thẻ "Về Khởi Hành" vẫn nhận 200 như chữ trên thẻ.                                                                                                                                                                          | Tránh mâu thuẫn với nội dung thẻ.                                      |
| L5  | Thẻ "công ty / tiện ích gần nhất": tiền thuê tiện ích luôn là 10 × lần tung mới, bất kể chủ có 1 hay 2 công ty. Ô thế chấp: không thu.                                                                                                                                                                | Theo luật gốc.                                                         |
| L6  | **Hũ tiền** nhận: thuế (ô 4, 38), tiền phạt/chi trả theo thẻ cho ngân hàng (kể cả sửa nhà), tiền nộp 50 ra tạm giữ. **Không** nhận: tiền mua đất/nhà, lãi chuộc, phí 10%.                                                                                                                             | Cách chơi phổ biến của luật nhà này.                                   |
| L7  | Khi kho thiếu nhà mà bán khách sạn: khách sạn xuống bằng đúng số nhà còn trong kho (có thể 0). Người chơi nhận 50% cho khách sạn + số nhà không được trả lại.                                                                                                                                         | SPEC 5.8. Sau đó quy tắc bán đều vẫn tính theo "ô cao nhất bán trước". |
| L8  | Xây đều: chỉ xây trên ô có **mức thấp nhất** trong nhóm. Bán đều: chỉ bán trên ô có **mức cao nhất**.                                                                                                                                                                                                 | Tương đương "chênh nhau tối đa 1" và tự xử lý trường hợp L7.           |
| L9  | Khoản nợ được xếp **hàng đợi**: thẻ "trả mỗi người 50", "Lì xì Tết" tạo nhiều khoản nợ. Người đang nợ (có thể không phải người đang tới lượt) vào pha Gom tiền. Phá sản thì trả cho **chủ nợ của khoản đang xử lý**, các khoản còn lại của người đó bị huỷ.                                           | SPEC không nói rõ trường hợp nhiều chủ nợ.                             |
| L10 | Chỉ được **Tuyên bố phá sản** khi giá trị thanh lý (tiền + 50% nhà + giá thế chấp các ô chưa thế chấp) **< tổng nợ**. Hết 120 giây: server tự bán nhà (nhóm rẻ trước, bán đều), thế chấp (ô rẻ trước), còn thiếu thì phá sản.                                                                         | SPEC 5.10 & 3.2.                                                       |
| L11 | Gom tiền khi **tắt đồng hồ lượt**: không giới hạn thời gian.                                                                                                                                                                                                                                          | Tắt đồng hồ nghĩa là không ép thời gian.                               |
| L12 | **Giao dịch**: được đề nghị bất cứ lúc nào, **trừ lúc đang đấu giá** thì không được _chấp nhận_. Lúc chấp nhận, server kiểm tra lại. Nếu tài sản đã đổi, đề nghị bị huỷ và mọi người được báo. Mỗi bên phải đủ tiền mặt trả phí 10% cho ô thế chấp nhận về **ngay khi giao dịch** (không cho nợ phí). | Tránh nợ phát sinh giữa lượt người khác.                               |
| L13 | Nhận ô thế chấp: trả phí 10% ngay, rồi chọn **Chuộc ngay** (trả đúng giá thế chấp, không +10%) hoặc **Giữ**. Lựa chọn hết hạn khi hết lượt hiện tại (coi như giữ).                                                                                                                                    | SPEC 5.9.                                                              |
| L14 | Đề nghị lại (counter) = từ chối đề nghị gốc + gửi đề nghị mới ngược chiều. Gửi đề nghị mới cho cùng một người sẽ thay đề nghị cũ.                                                                                                                                                                     | SPEC 5.11: 1 đề nghị chờ / mỗi cặp.                                    |
| L15 | Đấu giá: giá đầu tối thiểu 10 tr, mỗi lần trả phải cao hơn giá hiện tại. Người đang dẫn không tự trả đè lên mình. Không ai trả thì ô về ngân hàng. Người phá sản về ngân hàng thì các ô của họ được đấu giá **lần lượt**.                                                                             | SPEC 5.4.                                                              |
| L16 | Lúc đang đấu giá **không** được xây/bán nhà, thế chấp hay chấp nhận giao dịch.                                                                                                                                                                                                                        | Đảm bảo tiền mặt của người trả giá không đổi giữa chừng.               |
| L17 | Người chơi bị phá sản do **bỏ cuộc**, bị host cho phá sản hoặc bị kick giữa ván: tài sản về ngân hàng (nhà về kho, ô đem đấu giá).                                                                                                                                                                    | Theo "phá sản về ngân hàng".                                           |
| L18 | Xếp hạng: người còn lại thắng, sau đó theo thứ tự phá sản (phá sản sau xếp trên). Chế độ giới hạn thời gian: xếp theo tổng tài sản (SPEC 5.12).                                                                                                                                                       |                                                                        |
| L19 | Thứ tự đi: mỗi người tung 2 xúc xắc, cao đi trước. Hoà thì những người hoà tung lại.                                                                                                                                                                                                                  | SPEC 3.1.                                                              |

## Online

| #   | Quyết định                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | Mất kết nối: sau **3 giây** server tự chơi thay theo luật hết giờ (tung, không mua, kết thúc lượt). Người offline không tham gia đấu giá. Sau 3 phút, chủ phòng chọn: chờ tiếp / thay bằng bot / cho phá sản.                               |
| O2  | Bot (`shared/src/bot.ts`): mua nếu còn ≥ 200 tr sau khi mua; trả giá đấu giá tới tối đa giá niêm yết nếu vẫn còn ≥ 200 tr; xây khi trọn nhóm và còn ≥ 200 tr; từ chối mọi giao dịch; có thẻ thì dùng để ra tạm giữ; giữ thế chấp ô nhận về. |
| O3  | Mã phòng 6 ký tự từ bảng chữ `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (bỏ 0/O, 1/I).                                                                                                                                                              |
| O4  | Biệt danh tối đa 20 ký tự, không trùng (không phân biệt hoa thường). Chat tối đa 300 ký tự, bỏ ký tự điều khiển. React tự escape HTML.                                                                                                      |
| O5  | Giới hạn tốc độ: 8 tin/giây, cho phép dồn tối đa 20 tin (token bucket) mỗi kết nối. Tin nhắn trên 8 KB bị bỏ qua.                                                                                                                           |
| O6  | Ở sảnh, người đóng tab vẫn giữ chỗ (hiện "Mất kết nối"). Mở lại link là vào lại đúng ghế nhờ `playerId` + `secret` trong localStorage.                                                                                                      |
| O7  | Chơi lại: giữ nguyên phòng, người chơi và luật; bot bị bỏ khỏi danh sách.                                                                                                                                                                   |
| O8  | Toàn bộ trạng thái ván (kể cả số tiền mọi người) gửi cho mọi client. Trò chơi không có thông tin ẩn.                                                                                                                                        |

## Giao diện

| #   | Quyết định                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------- |
| U1  | Quân cờ vẽ bằng SVG tự thiết kế (không dùng emoji cho quân cờ, để hiển thị đồng nhất trên mọi máy).         |
| U2  | Âm thanh tổng hợp bằng Web Audio (không cần file âm thanh). Nút tắt tiếng lưu trong localStorage.           |
| U3  | Pinch-zoom trên điện thoại dùng zoom gốc của trình duyệt (không chặn `user-scalable`).                      |
| U4  | Font Be Vietnam Pro được đóng gói kèm (tự host qua `@fontsource`), chỉ các bộ ký tự `vietnamese` + `latin`. |

## Cập nhật lần 2 (theo yêu cầu chủ dự án)

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | **Tài khoản**: đăng ký bằng biệt danh + mật khẩu (không cần email). Biệt danh là tên hiển thị trong game, không phân biệt hoa/thường. Mật khẩu băm PBKDF2-SHA256, 10.000 vòng, salt ngẫu nhiên. Số vòng chọn vừa đủ để không vượt giới hạn CPU 10 ms của gói Workers miễn phí. Nhập sai 8 lần thì khoá 5 phút. Mỗi tài khoản là 1 Durable Object `Account`.         |
| N2  | Ghế trong phòng gắn với **tài khoản**, không gắn với thiết bị. Đăng nhập ở máy khác, mở "Phòng gần đây" (tối đa 8 phòng) là vào lại đúng ghế. Bot đang thay chỗ sẽ tự trả ghế khi người đó quay lại. Không có chức năng quên mật khẩu (không có email).                                                                                                             |
| N3  | **Vay ngân hàng**: tối đa 500 tr dư nợ gốc, lãi 10% (làm tròn lên), trả sau 5 lượt của người vay. Vay được trong lượt của mình hoặc khi đang Gom tiền. Trả sớm được bất cứ lúc nào (trừ lúc đang đấu giá).                                                                                                                                                          |
| N4  | **Vay người chơi**: một bên gửi đề nghị (xin vay hoặc cho vay) gồm số tiền, số tiền trả lại (từ 1 đến 3 lần số vay) và thời hạn 1–20 lượt. Bên kia đồng ý thì chuyển tiền. Người cho vay phải còn đủ tiền mặt lúc đồng ý, nếu không đề nghị bị huỷ.                                                                                                                 |
| N5  | Khoản vay **đến hạn** vào đầu lượt người vay: tự động trừ tiền, thiếu thì vào pha Gom tiền (có thể dẫn tới phá sản về chủ nợ). Người vay phá sản thì người cho vay mất khoản đó. Người cho vay phá sản thì khoản nợ được xoá. Chế độ giới hạn thời gian: tổng tài sản trừ đi số còn nợ, cộng số đang cho vay.                                                       |
| N6  | Bỏ quy tắc "không cho nhau vay tiền" ở SPEC 5.10 theo yêu cầu mới.                                                                                                                                                                                                                                                                                                  |
| N7  | ~~**Voice chat**~~ (đã gỡ ở lần 20, dùng Discord thay thế): WebRTC dạng lưới, âm thanh đi thẳng giữa các máy (không qua server, không tốn quota). Tín hiệu kết nối đi qua WebSocket của phòng và không bị giới hạn tốc độ tin nhắn. Chỉ dùng máy chủ STUN công cộng (Cloudflare, Google), chưa có TURN, nên một số mạng 4G/công ty khắt khe có thể không nghe được. |
| N8  | Nút Tung / Mua / Kết thúc lượt và Nhật ký được đặt giữa bàn cờ. Tab "Nhật ký" thay bằng tab "Vay".                                                                                                                                                                                                                                                                  |
| N9  | Ô đã có chủ hiển thị **tiền thuê hiện tại** (theo số nhà và trọn nhóm) trên nền màu chủ sở hữu. Ô tiện ích hiện "×4" hoặc "×10 xúc xắc".                                                                                                                                                                                                                            |
| N10 | Mỗi ô địa danh có biểu tượng cảnh quan (`LANDMARK_ICONS` trong `board.vi.ts`) và nền chuyển màu theo nhóm. Nhóm "Hồng" đổi thành **Tím** (`#7B3FB8`) cho dễ phân biệt.                                                                                                                                                                                              |
| N11 | Avatar người chơi = quân cờ trên nền hoạ tiết theo màu của người đó, dùng thống nhất ở mọi nơi.                                                                                                                                                                                                                                                                     |

## Cập nhật lần 3: cổng BÁO DANH (chặn bot)

| #   | Quyết định                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Mọi API (`/api/*`, trừ `/api/gate`) và WebSocket (`/ws/*`) đều **chặn ở server** nếu chưa báo danh, nên bot gọi thẳng API cũng không vào được. Trang web tĩnh vẫn tải được để hiện màn hình BÁO DANH. |
| G2  | Báo danh đúng thì server đặt cookie `cotyphu_gate` (HttpOnly, Secure, SameSite=Lax, 30 ngày). Giá trị cookie suy ra từ mật khẩu hiện tại, nên **đổi mật khẩu thì mọi người phải báo danh lại**.       |
| G3  | Mật khẩu mặc định chỉ lưu dạng **SHA-256** trong code (không lộ trên GitHub). Đổi mật khẩu: đặt secret `GATE_PASSWORD` trên Cloudflare, không cần sửa code.                                           |
| G4  | Nhập sai thì server trả lời chậm 0,8 giây để hạn chế dò mật khẩu.                                                                                                                                     |

## Cập nhật lần 4: bàn cờ 3D — đã gỡ bỏ

Bản 3D (isometric) bị lỗi hiển thị nên đã **gỡ bỏ hoàn toàn** theo yêu cầu chủ dự án; game chỉ còn bàn cờ 2D.

## Cập nhật lần 5: cách xây nhà & viền ô

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Tuỳ chọn **Cách xây nhà** ở sảnh: _Sở hữu trọn nhóm màu_ (chuẩn, mặc định) hoặc _Dừng lại ô của mình_.                                                                                                                                                                                                                                                                                                                                   |
| B2  | Luật _Dừng lại ô của mình_: mỗi lần người chơi dừng đúng ô đất của mình (không đang thế chấp) thì trong lượt đó được xây **bao nhiêu nhà tuỳ ý, tối đa 4 nhà** trên chính ô đó. **Khách sạn** chỉ xây được khi lúc bước vào, ô **đã có sẵn 4 nhà** (không được lên 4 nhà rồi lên khách sạn trong cùng một lần dừng). Không cần trọn nhóm, không cần xây đều. Hết lượt thì mất quyền xây. Giới hạn kho 32 nhà / 12 khách sạn vẫn áp dụng. |
| B3  | Ở luật này, bán nhà không cần bán đều. Thế chấp / giao dịch chỉ yêu cầu **chính ô đó** không có nhà (thay vì cả nhóm). Tiền thuê vẫn theo bảng giá (đất trống trọn nhóm vẫn ×2).                                                                                                                                                                                                                                                         |
| B4  | Ô đã có chủ: dải giữ nguyên **màu nhóm** (ghi tiền thuê), chủ sở hữu thể hiện bằng **viền ô** theo màu người chơi.                                                                                                                                                                                                                                                                                                                       |

## Cập nhật lần 6: thẻ bài mới

| #   | Quyết định                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Mỗi bộ thêm 3 thẻ (16 → 19 thẻ). **Cơ Hội**: Cháy nhà, Đập nhà hàng xóm, Buộc tặng đất. **Khí Vận**: Sinh nhật (mỗi người tặng 20 tr), Chập điện cháy nhà, Trúng thưởng 1 ô đất của ngân hàng.                                        |
| C2  | Các lựa chọn "bất kỳ" (nhà nào cháy, nhà ai bị đập, tặng ô nào, cho ai, trúng ô nào) do **server bốc ngẫu nhiên** bằng RNG như tung xúc xắc, nên không ai can thiệp được và không cần thêm bước chọn làm chậm ván.                    |
| C3  | Mất 1 cấp nhà: nhà trả về kho; khách sạn bị cháy/đập xuống 4 nhà (nếu kho thiếu nhà thì xuống mức kho đáp ứng được, giống luật bán khách sạn). Sau đó nhóm có thể lệch số nhà; luật xây/bán đều vẫn tính theo mức thấp nhất/cao nhất. |
| C4  | Buộc tặng đất chỉ chọn ô **không có nhà** (luật chuẩn: cả nhóm không có nhà; luật "dừng lại ô của mình": chính ô đó không có nhà). Ô thế chấp được tặng nguyên trạng, người nhận **không** phải trả phí 10%.                          |
| C5  | Không có mục tiêu hợp lệ (chưa ai có nhà, không có ô để tặng, ngân hàng hết đất) thì thẻ không có tác dụng và nhật ký ghi rõ.                                                                                                         |

## Cập nhật lần 7: bố cục điện thoại ngang & máy gập

| #   | Quyết định                                                                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Bố cục chọn theo **tỉ lệ màn hình** (không chỉ theo bề rộng). Tỉ lệ ngang/dọc ≥ 1,15: bàn cờ trái + panel phải (máy tính, điện thoại nằm ngang). Còn lại: bàn cờ trên, người chơi dưới, tab ở đáy (điện thoại dọc, Z Fold mở trong gần vuông). |
| R2  | Cạnh bàn cờ tính theo **cả chiều cao** màn hình (`visualViewport`), nên bàn không bao giờ tràn màn hình. Bố cục tự cập nhật khi xoay máy hoặc gập/mở máy gập.                                                                                  |
| R3  | Nút và chữ giữa bàn cờ có cỡ tính theo bàn cờ (`cqw`), cân đối khi bàn nhỏ (điện thoại ngang) lẫn bàn lớn (máy tính).                                                                                                                          |

## Cập nhật lần 8: số nhà / khách sạn tối đa

| #   | Quyết định                                                                                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | Chủ phòng chọn ở sảnh **Số nhà tối đa** (16–120, chuẩn 32) và **Số khách sạn tối đa** (4–30, chuẩn 12). Đây là kho chung của ngân hàng cho cả ván; hết kho thì không ai xây được (bỏ đấu giá nhà khi khan hiếm như trước). |
| K2  | Giữa bàn cờ hiển thị số nhà/khách sạn còn trong kho theo mức đã chọn.                                                                                                                                                      |

## Cập nhật lần 9: nút hai bên & nhạc nền

| #   | Quyết định                                                                                                                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Màn hình rộng gần vuông (Z Fold mở trong, ≥ 600px): mã phòng + chọn bàn Vuông/Thoi ở **cột trái**, nhạc + loa + Bỏ cuộc ở **cột phải** bàn cờ. Chỉ bật khi bàn cờ không nhỏ đi quá 12px so với để hàng nút bên dưới; màn hình cao (Fold cầm dọc, tablet dọc) giữ hàng nút dưới để bàn to nhất. |
| M2  | **Nhạc nền** tổng hợp bằng Web Audio (không file, không bản quyền): giai điệu ngũ cung kiểu dân gian, 118 BPM, hợp âm C–Am–F–G, bass + trống nhẹ, lặp 8 ô nhịp; âm lượng nhỏ để không át tiếng nói.                                                                                            |
| M3  | Nhạc **mặc định bật**, chỉ phát trong màn hình chơi, bắt đầu sau lần chạm/bấm đầu tiên (luật trình duyệt). Nút 🎵 bật/tắt riêng, nhớ theo từng máy; nút 🔊 vẫn chỉ bật/tắt hiệu ứng âm thanh.                                                                                                  |

## Cập nhật lần 10: tổng tài sản & thứ hạng

| #   | Quyết định                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Tuỳ chọn ở sảnh **"Hiện tổng tài sản & thứ hạng trong ván"** (mặc định tắt). Khi bật, danh sách người chơi luôn hiện huy chương 🥇🥈🥉 / #4… và "Tài sản: …", cập nhật sau mỗi nước đi.                                                                       |
| S2  | Tổng tài sản tính như chế độ giới hạn thời gian: tiền mặt + giá đất (ô thế chấp tính 50%) + giá nhà/khách sạn đã xây − khoản đang nợ vay + khoản đang cho vay. Người phá sản không xếp hạng. Danh sách vẫn giữ thứ tự lượt đi; thứ hạng hiện bằng huy chương. |

## Cập nhật lần 11: đổi tên công ty vận tải

| #   | Quyết định                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | 4 ô công ty vận tải đổi tên: ô 5 **METUB**, ô 15 **MMusic**, ô 25 **M2B**, ô 35 **VNNL** (giá, tiền thuê giữ nguyên). Logo id tương ứng `metub`, `mmusic`, `m2b`, `vnnl`; thiếu file thì hiện huy hiệu chữ trên nền màu mới. |
| T2  | Thẻ Cơ Hội liên quan sửa chữ: "Đi công tác tới công ty gần nhất phía trước (METUB/MMusic/M2B/VNNL)…" và "Ghé thăm METUB…".                                                                                                   |

## Cập nhật lần 12: logo & tên công ty

| #   | Quyết định                                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T3  | Theo logo chủ dự án gửi: ô 25 **M2B → MonoX**, ô 35 **VNNL → Melive** (METUB, MMusic giữ nguyên). Logo đặt ở `client/public/logos/` (`metub.png`, `mmusic.png`, `monox.png`, `melive.png`), đã cắt sát nội dung và đưa về khung vuông 256×256, giữ nguyên màu nền gốc. |

## Cập nhật lần 13: luật xây nhà gộp, thẻ tự chọn, "công ty truyền thông"

| #   | Quyết định                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | **Bỏ lựa chọn cách xây nhà**, chỉ còn một luật kết hợp: phải **sở hữu trọn nhóm màu** (không ô nào thế chấp), rồi **bước vào lại ô đó** mới được xây; mỗi lần dừng xây tuỳ ý tới 4 nhà trên ô đó; **khách sạn** chỉ khi lúc bước vào ô đã có sẵn 4 nhà. Hết lượt thì mất quyền xây. Thay thế B1–B3 và L8.                               |
| X2  | Vì mỗi lần chỉ xây trên một ô, **bỏ quy tắc xây đều / bán đều**. Thế chấp, giao dịch, tặng ô vẫn yêu cầu **cả nhóm** không có nhà.                                                                                                                                                                                                      |
| X3  | Thẻ **Tranh chấp đất đai** và **Làm từ thiện bắt buộc**: người rút thẻ **tự chọn** (căn nhà của người khác để đập / ô đất của mình + người nhận để tặng). Ván dừng ở pha chọn; hết giờ lượt, người chơi mất kết nối hoặc bot thì máy **chọn ngẫu nhiên**. Thay thế C2 cho hai thẻ này; "Cháy nhà" và "Trúng thưởng đất" vẫn ngẫu nhiên. |
| X4  | Nhãn "Công ty vận tải" đổi thành **"Công ty truyền thông"** (METUB, MMusic, MonoX, Melive).                                                                                                                                                                                                                                             |

## Cập nhật lần 14: bốc thăm thứ tự xuất phát

| #   | Quyết định                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| O9  | Bấm Bắt đầu → pha **bốc thăm**: N lá úp (N = số người chơi), mỗi người tự chọn 1 lá; số 1 đi đầu. Thay cho tung xúc xắc chọn thứ tự (L19).       |
| O10 | Con số được rút ngẫu nhiên **lúc lật lá** (RNG server), không định trước, nên dù toàn bộ trạng thái ván gửi tới mọi máy cũng không ai đoán được. |
| O11 | Pha bốc thăm luôn giới hạn **30 giây** (kể cả khi tắt đồng hồ lượt); hết giờ hoặc ai mất kết nối thì máy bốc hộ.                                 |

## Cập nhật lần 15: thông báo trả tiền

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Mỗi khoản **trả tiền giữa người chơi** (tiền thuê, Chủ tịch HĐQT, lì xì/sinh nhật, trả nợ vay đến hạn) hiện **thông báo nổi** ở đầu màn hình cho **cả phòng**: avatar người trả → người nhận, số tiền, lý do và tên ô. Tự ẩn sau ~4 giây, tối đa 3 thông báo cùng lúc. Viền xanh = mình nhận, đỏ = mình trả, vàng = người khác. Khoản trả cho ngân hàng (thuế, phạt) không hiện để tránh rối. |

## Cập nhật lần 16: bàn thoi, chỗ ngồi theo chiều kim đồng hồ

| #   | Quyết định                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1  | **Bàn hình thoi** (vẫn 2D): bàn xoay 45°, hình minh hoạ / tên ô / quân cờ / khu giữa bàn được xoay ngược để luôn đứng thẳng; dải giá chạy theo cạnh. Người chơi hiển thị ở **4 góc** (avatar, tên, tiền, trạng thái, huy chương nếu bật thứ hạng); bấm vào để giao dịch. |
| Q2  | Nút **◆/■** chuyển bàn thoi ↔ bàn vuông, nhớ theo máy. Mặc định: màn hẹp < 520px (điện thoại dọc) dùng bàn vuông vì bàn thoi làm ô nhỏ đi ~30%; màn hình khác dùng bàn thoi.                                                                                             |
| Q3  | Chỗ ngồi theo **chiều kim đồng hồ đúng thứ tự lượt đi** sau bốc thăm: trên-trái → trên-phải → dưới-phải → dưới-trái; 5–6 người thêm ở góc phải (người 3) và góc trái (người 6).                                                                                          |

## Cập nhật lần 17: ảnh đại diện

| #   | Quyết định                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Trang chủ có mục **Ảnh đại diện**: tải ảnh của mình (trình duyệt tự cắt vuông giữa, thu còn 160×160, nén JPEG ~10–20 KB rồi mới gửi) hoặc chọn 1 trong 16 biểu tượng có sẵn (vẽ thành ảnh PNG nền màu). "Dùng quân cờ" để bỏ ảnh.                      |
| A2  | Ảnh lưu trong Durable Object **Account** (theo tài khoản, đổi máy vẫn giữ), phục vụ qua `GET /api/avatar/<tài khoản>?v=<phiên bản>` với cache lâu (đổi ảnh thì đổi phiên bản). Không gửi ảnh qua WebSocket để giữ tin nhắn phòng nhẹ. Giới hạn ~90 KB. |
| A3  | Ảnh hiển thị ở góc người chơi / danh sách / sảnh / quân cờ trên bàn / thông báo, kèm **huy hiệu quân cờ** nhỏ để vẫn nhận ra quân. Ảnh mới áp dụng từ lần vào phòng (hoặc vào lại) tiếp theo.                                                          |

## Cập nhật lần 18: Discord

| #   | Quyết định                                                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DC1 | Hiện **widget Discord** của server CLB30 (`widget.json`, guild `1572067055161835542`, đổi bằng biến `DISCORD_GUILD_ID`): nút "Discord · N" ở trang chủ và trong ván; bảng tên server, thành viên đang online (avatar, trạng thái, đang chơi gì), nút **Vào Discord** dùng link mời có sẵn trong widget. |
| DC2 | Worker gọi Discord hộ trình duyệt (`GET /api/discord`), **cache 60 giây** để không bị giới hạn; chỉ chấp nhận link mời `https://discord.*` và ảnh `https://`. Server phải bật **Server Widget** trong Cài đặt máy chủ Discord.                                                                          |

## Cập nhật lần 19: thẻ Lễ hội

| #   | Quyết định                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Giữ ô Cà Phê Vỉa Hè; thêm thẻ **Tổ chức Lễ hội** vào mỗi bộ (Cơ Hội `ch20`, Khí Vận `kv20`; mỗi bộ 20 thẻ). Người rút **tự chọn** 1 ô đất (không thế chấp) của mình: tiền thuê ô đó **×2**.                                 |
| F2  | Cả bàn chỉ có **1 lễ hội**: lễ hội mới thay lễ hội cũ. Ô đổi chủ (giao dịch, tặng, phá sản) thì lễ hội kết thúc. Hết giờ / mất kết nối / bot: máy chọn ô có giá cao nhất. Ô có lễ hội hiện 🎉, dải tiền thuê hiện số đã ×2. |

| DC3 | Sửa lỗi "rate limited": Cache API không hoạt động trên `*.workers.dev` và Discord hay giới hạn IP dùng chung của Cloudflare. Nay **trình duyệt gọi thẳng** `widget.json` (mỗi người một IP); Worker chỉ là dự phòng với cache trong RAM (thành công 2 phút, lỗi 20 giây, lỗi thì dùng lại dữ liệu tốt gần nhất ≤ 10 phút). Thông báo lỗi Discord hiển thị bằng tiếng Việt. |

## Cập nhật lần 20

| #   | Quyết định                                                                                                                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | **Gỡ voice chat WebRTC** có sẵn (client, server, giao thức, test). Nhóm dùng voice của Discord thay thế; giảm mã và bớt lỗi kết nối 4G.                                                                                                                                                        |
| V2  | Nút chọn bàn **Vuông / Thoi** đặt ngay trong màn hình chơi (dạng nút 2 lựa chọn), lưu theo máy.                                                                                                                                                                                                |
| V3  | Tab **Chat** có 2 mục: _Phòng_ (chat trong ván) và _Discord_ (nhúng widget chính thức của server: xem ai online, bấm vào kênh voice). Widget chính thức không hiện tin nhắn; muốn chat Discord ngay trong game thì điền `WIDGETBOT_CHANNEL_ID` trong `shared/src/discord.ts` (dùng WidgetBot). |

## Cập nhật lần 21

| #   | Quyết định                                                                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | **Chọn chế độ xây nhà ở sảnh chờ** (`rules.buildRule`, mặc định `combined`). Ván cũ chưa có trường này coi là `combined`.                                                                                                                                |
| B2  | **Trăm điều khó** (`combined`): trọn nhóm màu, không ô nào thế chấp, rồi bước vào lại ô đó mới được xây (như trước).                                                                                                                                     |
| B3  | **Theo màu** (`color`): trọn nhóm màu, không ô nào thế chấp, là xây được bất cứ lúc nào trong lượt mình (ở tab Tài sản / thẻ ô). Không bắt xây đều, giữ thống nhất với các chế độ khác. Đủ 4 nhà thì lên khách sạn ngay.                                 |
| B4  | **Theo ô** (`landing`): không cần trọn màu, chỉ cần ô của mình không thế chấp; bước vào lại ô là xây tuỳ ý tới 4 nhà, khách sạn khi lúc bước vào ô đã có sẵn 4 nhà. Tiền thuê đất trống vẫn chỉ ×2 khi trọn nhóm; thế chấp vẫn cần cả nhóm không có nhà. |

## Cập nhật lần 22

| #   | Quyết định                                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | **Sửa lỗi bàn phím tự tắt** (Z Fold mở trong): khi bàn phím ảo bật, chiều cao màn hình giảm làm bố cục đổi từ "dọc" sang "ngang", ô nhập bị dựng lại nên mất focus. Nay khi đang gõ trong ô nhập mà chỉ chiều cao giảm thì giữ nguyên kích thước cũ để chọn bố cục; gõ xong (rời ô nhập) mới đọc lại kích thước thật. |

## Cập nhật lần 23

| #   | Quyết định                                                                                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Tuỳ chọn **Ô Lễ Hội thay Cà Phê** (`rules.festivalSquare`, mặc định tắt). Ai dừng ô 20 được chọn 1 ô đất (không thế chấp) của mình tổ chức lễ hội, thuê ×2, dùng chung cơ chế với thẻ Lễ hội (mỗi bàn một lễ hội, lễ hội mới thay lễ hội cũ). Chưa có ô nào thì không phải chọn. |
| F2  | Khi bật ô Lễ Hội thì **hũ tiền tắt** (thuế/phạt về ngân hàng), sảnh chờ ẩn lựa chọn hũ tiền.                                                                                                                                                                                     |
| F3  | Ô 37 đổi tên đầy đủ thành "Hà Nội – Hồ Gươm" cho khớp tên ngắn trên bàn cờ.                                                                                                                                                                                                      |

## Cập nhật lần 24

| #   | Quyết định                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | **Tối đa 3 ô lễ hội cùng lúc** (`state.festivals`, cũ nhất đứng đầu). Lễ hội thứ 4 làm lễ hội cũ nhất kết thúc; nhật ký ghi rõ ô nào kết thúc. Ô đổi chủ thì lễ hội ô đó kết thúc và nhường chỗ. Tổ chức lại ở ô đang có lễ hội thì bốc lại hệ số (không chiếm thêm chỗ). |
| L2  | **Hệ số tiền thuê ngẫu nhiên ×2, ×3 hoặc ×4** (bốc lúc chọn ô, bằng RNG của server). Ô lễ hội hiện huy hiệu 🎉×N. Áp dụng cho cả thẻ Lễ hội và ô Lễ Hội. Ván lưu kiểu cũ (`festival` đơn) vẫn đọc được, tính ×2.                                                          |
| L3  | Đang chờ chọn (thẻ đập nhà/tặng đất/lễ hội, ô Lễ Hội) mà người chọn không còn ô hợp lệ (vd. vừa đổi ô qua giao dịch) thì tự bỏ qua, tránh kẹt lượt.                                                                                                                       |

## Cập nhật lần 25

| #   | Quyết định                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Xoá phòng gần đây** ở trang chủ: nút ✕ từng phòng và nút "Xoá tất cả" (có hỏi xác nhận). API `DELETE /api/me/rooms/<mã>` và `DELETE /api/me/rooms`, chỉ xoá khỏi danh sách của tài khoản, không ảnh hưởng tới phòng chơi. |

## Cập nhật lần 26

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | **Luật chơi trong phòng**: nút 📖 ở sảnh chờ (cạnh mục Luật chơi) và trong ván (hàng nút / cột phải trên Z Fold) mở bảng luật. Đầu bảng là **"Luật ván này"** đọc từ luật thật của phòng (tiền khởi đầu, chế độ xây, ô 20, đấu giá, thời gian, kho nhà…); các mục luật gập/mở được, chế độ xây đang dùng được tô nổi, nội dung ô 20 / Khởi Hành / thắng thua đổi theo luật đã chọn. |

## Cập nhật lần 27

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| W1  | **Cảnh báo pháp lý**: "Đây là trò chơi giải trí nội bộ giữa bạn bè. Nghiêm cấm người chơi tham gia cá cược, đánh bạc dưới mọi hình thức theo quy định của pháp luật." Hiện ở màn đăng nhập (không hiện ở cổng BÁO DANH), trang chủ, sảnh chờ, bảng luật chơi (khung đỏ nhạt) và trong ván (một dòng chữ nhỏ dưới danh sách người chơi / dưới khung tab). Câu chữ đặt ở `client/src/strings.vi.ts` (`legal`). |

## Cập nhật lần 28

| #   | Quyết định                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L4  | **Số ô lễ hội tối đa chọn ở sảnh chờ** (`rules.maxFestivals`, 1–5, mặc định 3). Vượt số này thì lễ hội cũ nhất kết thúc. Bảng luật, lời nhắc khi chọn ô và mục "Luật ván này" hiện đúng số đã chọn. |

## Cập nhật lần 29: chế độ Freestyle

| #    | Quyết định                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FS1  | `rules.mode`: `classic` (mặc định) hoặc `freestyle`. Đổi chế độ ở sảnh chờ thì nạp mức mặc định (Cổ điển: 1,5 tỷ / Khởi Hành 200 tr; Freestyle: 3 tỷ / 500 tr / thuê ×2 / phạt ×2 / cược tối đa 1 tỷ).                                                                                                                                                                                                                                                                                            |
| FS2  | **Cả hai chế độ** chỉnh được tiền khởi đầu (1–10 tỷ) và tiền qua Khởi Hành (`rules.goSalary`, 100 tr – 1 tỷ). Chữ trên thẻ ("nhận 200 tr" khi về Khởi Hành) hiện đúng mức đã chọn.                                                                                                                                                                                                                                                                                                                |
| FS3  | Freestyle: tiền thuê × `rentMult` (×1–×5, làm tròn tới triệu, nhân trước hệ số lễ hội); thuế, tiền ra Tạm Giữ, mọi tiền trên thẻ (nhận/trả/sửa nhà/lì xì/sinh nhật) × `feeMult` (×1–×5). Giá mua đất, giá xây nhà giữ nguyên.                                                                                                                                                                                                                                                                     |
| FS4  | Freestyle xây nhà theo ô (không cần trọn màu), thêm quyền xây ngay sau khi bấm Mua; khách sạn khi ghé lại ô đã có 4 nhà; mua qua đấu giá không được xây ngay. Kho nhà/khách sạn coi như không giới hạn (9999). Ẩn ô Lễ Hội thay Cà Phê, hũ tiền, chế độ xây nhà, kho nhà ở sảnh chờ.                                                                                                                                                                                                              |
| FS5  | Lễ hội Freestyle ×3–×10 theo tỉ lệ 25/20/15/12/10/8/6/4% (trung bình ≈ ×5,3); số ô lễ hội tối đa vẫn theo `maxFestivals`.                                                                                                                                                                                                                                                                                                                                                                         |
| FS6  | **Sòng Bạc Tiền** (ô 12 thay EVN, không mua được): pha `casino`, người dừng ô là nhà cái; người khác cược trong 20 giây (tối thiểu 10 tr, tối đa = min(cược tối đa (≤ 1 tỷ, mặc định 1 tỷ), tiền của mình, tiền nhà cái chia đều cho số người có thể cược) nên nhà cái luôn trả được); rồi mỗi người bấm đổ trong 10 giây (hết giờ máy đổ hộ). Cao hơn nhà cái thắng tiền cược, thấp hơn thua, bằng điểm hoà (trả lại). Tiền chuyển qua `debts` lý do `casino` nên vẫn đi qua Gom tiền nếu thiếu. |
| FS7  | **Sòng Bạc Đất** (ô 28 thay Viettel): ai có ô hợp lệ (của mình, cả nhóm chưa có nhà; ô thế chấp được) đều đặt tối đa 1 ô trong 25 giây, đổi/rút được tới khi hết giờ; cần ≥ 2 người, dưới 2 người có đất thì không mở. Cùng đổ, cao nhất lấy hết; hoà điểm cao nhất thì những người đó đổ lại. Nhận ô thế chấp trả phí 10% như giao dịch. Ô phải còn hợp lệ lúc trao.                                                                                                                             |
| FS8  | Trong lúc mở bàn cược không nhận giao dịch. Thẻ "Đi tới tiện ích gần nhất" ở Freestyle thành đi tới Sòng Bạc gần nhất (mở bàn như dừng ô). Thẻ "trúng thưởng ô đất" không trao ô Sòng Bạc. Bot: sòng tiền cược ~10% tiền (2/3 số lần), sòng đất chỉ đặt ô rẻ nhất khi trên bàn có ô đắt hơn.                                                                                                                                                                                                      |
| FS9  | Sòng Bạc chỉ dùng tiền và đất ảo trong game; khung cược ghi rõ điều đó, cảnh báo nghiêm cấm cá cược thật giữ nguyên.                                                                                                                                                                                                                                                                                                                                                                              |
| FS10 | Khung Sòng Bạc vẽ thành **bàn nỉ đỏ bầu dục**: người chơi (avatar) ngồi quanh bàn, nhà cái 👑 ngồi đầu bàn; mức cược / ô đặt hiện dưới tên; ai đổ thì xí ngầu + tổng điểm bật ra ngay trên avatar người đó; giữa bàn đếm ngược. Màn kết quả dùng cùng bàn, ghi +/− từng người.                                                                                                                                                                                                                    |
| FS11 | Sòng Bạc Tiền: **nhà cái đổ cuối cùng** (nút của nhà cái khoá tới khi mọi người cược đã đổ; hết giờ thì máy đổ hộ người chơi trước rồi tới nhà cái).                                                                                                                                                                                                                                                                                                                                              |
| FS12 | Sòng Bạc Đất: **đặt được mọi ô của mình, kể cả ô đã có nhà/khách sạn** (nhà đi kèm ô khi về người thắng). Lý do: Freestyle xây nhà ngay nên điều kiện "cả nhóm chưa có nhà" làm danh sách chỉ còn công ty truyền thông.                                                                                                                                                                                                                                                                           |
| FS13 | Freestyle: **số nhà được xây ngay sau khi mua** chọn ở sảnh chờ (`rules.firstBuildMax`, 0–4, mặc định 4). 0 = mua xong không xây, chờ lần ghé sau. Những lần dừng lại ô của mình sau đó vẫn xây tới 4 nhà; khách sạn khi ghé lại ô đã có 4 nhà.                                                                                                                                                                                                                                                   |
| FS14 | Freestyle: **hạn mức vay ngân hàng = 500 tr × hệ số tiền thuê** (`bankLoanMax`, vd. thuê ×2 → 1 tỷ, ×5 → 2,5 tỷ). Lãi 10%, 5 lượt giữ nguyên. Cổ điển vẫn 500 tr.                                                                                                                                                                                                                                                                                                                                 |
| FS15 | Freestyle: **ô Cà Phê (góc 20) thành ô Cơ Hội** (rút 1 thẻ Cơ Hội khi dừng). Bàn cờ vẽ góc 🎲 Cơ Hội, nhật ký và bảng luật ghi theo.                                                                                                                                                                                                                                                                                                                                                              |
| FS16 | Freestyle: **hệ số lễ hội đổi thành ×2–×5** (tỉ lệ 35/30/20/15%, trung bình ≈ ×3,2), thay cho ×3–×10 ở FS5.                                                                                                                                                                                                                                                                                                                                                                                       |

## Cập nhật lần 30

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Thẻ Cơ Hội mới **"Trúng Vietlott Jackpot! Nhận 3 tỷ"** (`ch21`, bộ Cơ Hội thành 21 lá). **Chỉ có trong bộ bài ở Freestyle** (`freestyleOnly`); số tiền cố định (`fixed: true`), không nhân hệ số.                                                                                                                                                                                                                                                                                 |
| C2  | Tuỳ chọn **khi phá sản** (`rules.bankruptcyMode`, cả hai chế độ): `creditor` (mặc định, như cũ: chủ nợ nhận hết tiền và nhà đất; nợ ngân hàng thì đất đem đấu giá) hoặc `bankBuyout`: ngân hàng mua lại hết nhà với giá 50% giá xây (giá bán nhà thông thường), tiền đó cùng tiền mặt trả cho chủ nợ (nợ ngân hàng thì ngân hàng giữ); các ô của người phá sản thành đất trống, xoá thế chấp, không đấu giá; Thẻ Bảo Lãnh về bộ bài.                                              |
| C3  | Thẻ Khí Vận mới **"Đầu tư thua lỗ, trả cho giang hồ 1 tỷ"** (`kv21`, bộ Khí Vận thành 21 lá): **chỉ có trong bộ bài ở Freestyle** (`freestyleOnly`); trả 1 tỷ cho ngân hàng, số tiền cố định (không nhân hệ số). Ván Cổ điển lưu từ trước nếu còn thẻ này thì rút trúng sẽ bỏ hẳn và rút lá kế tiếp. Thiếu tiền thì vào Gom tiền như mọi khoản nợ.                                                                                                                                |
| C4  | **Quyền ân huệ** (`rules.mercy`, mặc định bật, cả hai chế độ): khi người khác dừng ở ô của mình và phải trả thuê, chủ ô được chọn **Miễn phí / Giảm 50% (làm tròn lên) / Thu đủ** trong 12 giây (pha `mercy`, hết giờ hoặc chủ ô mất kết nối thì thu đủ). Mỗi cặp chủ ô → người trả chỉ được ân huệ 1 lần cả ván (A cho B 1 lần, cho C 1 lần…, lưu ở `state.mercyUsed`); chọn Thu đủ thì vẫn giữ quyền. Đã dùng hết quyền với người đó thì thu thẳng, không hỏi. Bot luôn thu đủ. |
| C5  | Đổi luồng ân huệ (thay C4): pha `mercy` có 2 bước. **`ask`**: người dừng ô chọn _Xin ân huệ_ hoặc _Trả ngay_ (12 giây, hết giờ thì trả đủ). **`decide`**: chủ ô chọn _Giảm 100% / Giảm 50% / Từ chối_ (12 giây, hết giờ coi như từ chối). Quyền chỉ mất khi chủ ô thật sự giảm (100% hoặc 50%); trả ngay hoặc bị từ chối thì lần sau vẫn xin được. Chỉ hỏi khi chủ ô còn quyền với người đó. Bot không xin và luôn từ chối.                                                       |
| C6  | Ân huệ chỉ xin được **khi không đủ tiền mặt trả tiền thuê** (thay C5): đủ tiền thì trả ngay như thường. Thiếu tiền → bước Gom tiền có nút _Xin [chủ ô] ân huệ_ cạnh _Mở tài sản_ và _Vay_. Chủ ô chọn Giảm 100% (xoá khoản) / Giảm 50% / Từ chối (12 giây, hết giờ = từ chối); xong quay lại Gom tiền, đủ tiền thì trả luôn. Mỗi khoản thuê chỉ xin 1 lần; quyền chỉ mất khi chủ ô thật sự giảm.                                                                                  |

## Cập nhật lần 31

| #   | Quyết định                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Bộ thẻ Ác Quỷ** (`rules.devilCards`, chỉ Freestyle, mặc định tắt; thẻ có `devil: true`, chỉ vào bộ bài khi Freestyle + bật). Khí Vận `kv22` _Hoán đổi số phận_: người rút chọn 1 người chơi, đổi toàn bộ tiền, đất (kèm nhà, trạng thái thế chấp), Thẻ Bảo Lãnh; lễ hội đi theo ô; khoản vay và quyền ân huệ vẫn theo người. Hết giờ máy chọn người giàu nhất. Cơ Hội `ch22` _Băng giá_: mọi ô đất đóng băng 3 vòng (`freezeUntil = turn + 3 × số người còn chơi`): không thu thuê, không xây nhà. `ch23` _Thiên Lôi_: phá sập hết nhà/khách sạn trên 3 ô có nhà ngẫu nhiên (về kho). `ch24` _Dịch chuyển_: chọn 1 ô bất kỳ (khác ô đang đứng) để đi tới, luôn đi tiến, qua Khởi Hành nhận lương; hết giờ máy đưa về Khởi Hành. |
| D2  | **Tung canh lực** (cả hai chế độ): nhấn giữ nút Tung, thanh lực chạy 0→100% trong 2 giây rồi 100→0; buông tay thì gửi `power` 1–100. Lực ứng với tổng mục tiêu 2–12 (tuyến tính); máy chủ bốc ngẫu nhiên một cặp xí ngầu có tổng trong khoảng mục tiêu ±2 (vẫn có thể ra đôi). Chạm nhẹ (< 180 ms), phím Enter/Space, giữ tới khi thanh về 0, bot và hết giờ: tung ngẫu nhiên như cũ. Nhật ký ghi "lực N%". Sòng Bạc vẫn tung ngẫu nhiên.                                                                                                                                                                                                                                                                                         |
| D3  | Đổi D2: **lực tung chỉ là hiệu ứng**, kết quả xí ngầu luôn ngẫu nhiên (máy chủ bỏ qua `power`, chỉ ghi "lực N%" vào nhật ký). Nút nhấn giữ / chạm nhẹ giữ nguyên.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Cập nhật lần 32: trải nghiệm theo video tham khảo (đợt A, dùng cho cả 2D và 3D)

| #   | Quyết định                                                                                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX1 | **Bong bóng kết quả xí ngầu** "5 + 6 = 11 → 📍 Tên ô" giữa bàn 2,8 giây; ô đích sáng viền nhấp nháy + nhãn 📍 tên ô. Tạm Giữ không ra đôi thì ghi "→ ở lại Tạm Giữ".                                                                                                             |
| UX2 | **Tiền bay lên trên ô**: gộp các khoản cùng ô trong một lượt cập nhật (thuê, mua, xây, bán nhà, qua Khởi Hành, nhận tiền thẻ), xanh = +, đỏ = −, tự tắt sau 2,6 giây.                                                                                                            |
| UX3 | **Dòng sự kiện gần nhất** ở góc trên bàn (2 dòng mới nhất, bỏ mốc "— Lượt —", huy hiệu +N), bấm để xem 6 dòng, ✕ để ẩn tới khi có sự kiện mới. Bàn thoi đặt dưới thẻ người chơi góc trên trái.                                                                                   |
| UX4 | **Hộp "Xây mấy nhà?"**: nút "Xây ở …" mở hộp chọn xây liền 1–4 nhà (hoặc khách sạn), mỗi lựa chọn ghi tiền xây và tiền thuê sau khi xây (mô phỏng bằng engine nên đúng mọi luật). Engine thêm `build.count` (1–5), xây liền và nguyên tử: cấp nào không hợp lệ thì không xây gì. |
| UX5 | **Dòng trạng thái khi chờ người khác** có avatar: "⏳ Đậu chuẩn bị đổ xúc xắc… / đang cân nhắc mua… / đang gom tiền… / đang đấu giá… / đang tính toán…".                                                                                                                         |
| UX6 | Khung mua ô giữ nguyên vị trí như cũ (theo yêu cầu).                                                                                                                                                                                                                             |

## Cập nhật lần 33: bàn cờ 3D (đợt B–D)

| #    | Quyết định                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3D1  | Thêm lựa chọn **🧊 3D** cạnh Thoi / Vuông (lưu theo máy). Dùng **three.js 0.170 + @react-three/fiber 8** (React 18), tải lười (`lazy`) nên ai chơi 2D không phải tải thêm (~230 KB gzip khi bật 3D). Máy không chạy được WebGL thì hiện thông báo và nút quay lại 2D.                                                                                                                                                                                                                                 |
| 3D2  | Bàn 3D dựng từ đúng dữ liệu `BOARD`: đế bàn xanh, 40 ô nổi khối; mặt ô vẽ bằng canvas (dải màu nhóm, biểu tượng, tên, giá / "Thuê X" theo màu chủ, viền màu chủ ô, thế chấp xám, ×N lễ hội, ❄️ băng giá, Sòng Bạc / Lễ Hội theo luật ván). Bấm ô mở thẻ ô (kéo xoay thì không tính là bấm).                                                                                                                                                                                                           |
| 3D3  | Nhà xanh mái đỏ (tối đa 4) và khách sạn đỏ mái vàng ở mép trong ô; quân cờ hình con tốt theo màu người chơi, đi từng ô có nhảy; xí ngầu 3D rơi xuống và lăn ra đúng mặt số máy chủ đã tung.                                                                                                                                                                                                                                                                                                           |
| 3D4  | Camera nhìn nghiêng, kéo để xoay, cuộn / chụm để phóng to (không cho lật xuống dưới bàn); tự lướt nhẹ theo quân của người đang tới lượt, người chơi tự xoay thì tắt tự lướt tới lượt sau.                                                                                                                                                                                                                                                                                                             |
| 3D5  | Trang trí: cỏ, đường vòng quanh bàn có vạch, cây low-poly, vài toà nhà; giữa bàn in "CỜ TỶ PHÚ! CLB30", khung + chồng thẻ Cơ Hội / Khí Vận, túi tiền, tờ tiền. Điện thoại / máy yếu: bỏ bóng đổ, ít cây, không khử răng cưa.                                                                                                                                                                                                                                                                          |
| 3D6  | Lớp phẳng phủ trên bàn 3D: dòng sự kiện, bong bóng kết quả xí ngầu, bảng lượt + đồng hồ + nút hành động, thẻ bài; nhãn 📍 ô đích, vòng sáng ô đích và tiền +/− là nhãn 3D trên ô.                                                                                                                                                                                                                                                                                                                     |
| 3D7  | `Modal` luôn gắn vào `<body>` (portal) để không bị bó trong khung có `transform` / `backdrop-filter` (sửa luôn hộp Xây mấy nhà bị kẹt giữa bàn thoi).                                                                                                                                                                                                                                                                                                                                                 |
| 3D8  | **Quân cờ 3D kiểu đồ chơi lắp ghép**: mỗi quân là mô hình 3D của chính biểu tượng quân (xe máy đỏ, nón lá, bánh mì kẹp rau thịt, ly cà phê sữa đá có đá và ống hút, con trâu có sừng, xích lô có mui, hoa sen trên lá, áo dài đỏ đội nón lá), đứng thẳng trên mặt ô (đã bỏ đế theo yêu cầu; mỗi người một quân khác nhau nên vẫn nhận ra). Người đang tới lượt: nhún nhẹ + vòng sáng màu mình dưới chân. Dựng hoàn toàn bằng khối hình học cơ bản (không dùng mô hình/ảnh bên ngoài).                 |
| 3D9  | **Màn hình lớn**: trên máy tính (bố cục ngang) bàn 3D lấp đầy toàn bộ chiều cao và phần rộng còn lại, bảng bên rộng 22% (300–440px × hệ số cỡ chữ). Màn ≥ 2400px CSS: cỡ chữ gốc 20px, ≥ 3200px: 26px (Tailwind dùng rem nên chữ, nút, khoảng cách to theo). Lớp phẳng trên bàn 3D giới hạn bề rộng (bong bóng / thẻ ≤ 880px, bảng điều khiển 19–38rem). Màn điểm ảnh thật ≥ 2500px: chữ trên ô vẽ 256px/ô (thường 160), bóng đổ 2048, lọc dị hướng ×8.                                               |
| 3D10 | **Mượt**: độ nét theo màn hình nhưng giới hạn ngân sách điểm ảnh (3,5 triệu; 5,5 triệu ở màn lớn), cộng **tự điều chỉnh theo tốc độ khung hình** (dưới ~45 fps hạ 15%, trên ~57 fps nâng dần, tối thiểu 55%). Quân đi có gia tốc mượt mỗi bước (smoothstep), đường dài đi nhanh hơn; camera lướt và quân dàn chỗ dùng giảm chấn theo thời gian thực (không phụ thuộc fps); dùng lại vector mỗi khung hình (không tạo rác); cây không đổ bóng. Chỉ coi là "máy yếu" khi màn < 700px hoặc ≤ 2 nhân CPU. |

## 3D11 — Full HD nét hơn, bảng chức năng to hơn, bỏ ticker ở bàn vuông 2D
- 3D: không bao giờ vẽ dưới độ nét gốc 1:1 (PerfGuard chỉ hạ phần vượt gốc); ô vẽ 256px/đơn vị (320 khi màn hình ≥2500px), giữa bàn 2048px, anisotropy 16.
- Bố cục 3D ngang: bảng bên ~30% bề ngang (340–620px), màn 1200–2399px phóng chữ bảng 1.08–1.15 bằng CSS zoom.
- Bàn vuông 2D bỏ dòng sự kiện góc trái (đè lên ô góc); nhật ký đã có giữa bàn. Bàn thoi và 3D giữ.

## 3D12 — Băng giá theo người, quân cờ 2D mượt hơn
- Thẻ Băng giá (ch22) chỉ đóng băng nhà đất của NGƯỜI RÚT THẺ trong 3 vòng: ai dừng ở ô của họ không trả thuê, họ không được xây. State `frozen: Record<PlayerId, turn>` thay `freezeUntil`; `isFrozen(s, ownerId)`, `frozenLeft`.
- Quân cờ 2D di chuyển bằng transform (lớp phủ kín bàn, dịch theo %) thay left/top; độ lệch khi chung ô tách lớp riêng nên không làm quân đi lại từ đầu; lớp nhịp đập tách khỏi lớp xoay `upright` của bàn thoi.
- Thẻ Hoán đổi số phận (kv22): đổi với một người chơi khác chọn NGẪU NHIÊN, không còn pha chọn người.

## 3D13 — Sửa bố cục giật qua lại (Windows)
- `useViewport` đọc `innerWidth/innerHeight` (tính cả thanh cuộn) thay `visualViewport` (trừ thanh cuộn). Trước đây trang tràn vài px → thanh cuộn hiện → bề ngang giảm → bàn cờ nhỏ lại → hết tràn → thanh cuộn ẩn → lặp vô hạn.
- Bố cục ngang: bàn cờ chừa thêm 4px dọc/20px ngang cho làm tròn điểm ảnh, khung gốc `overflow-hidden`. Bố cục dọc trên máy có chuột chừa 18px cho thanh cuộn.

## 3D14 — Nhà / khách sạn 3D theo màu chủ ô
- Nhà: tường màu chủ ô pha trắng 55%, mái màu chủ ô, khung mái (viền) màu chủ ô đậm 30%. Khách sạn: thân màu chủ ô, mặt tiền nhạt, mái đậm.

## C9 — Sòng Bạc Tiền cược không giới hạn
- Bỏ mức trần 1 tỷ và trần "tiền nhà cái chia đều": mỗi người cược tối đa bằng tiền mặt của mình (`cap = 0` nghĩa là không giới hạn). Nhà cái thua mà thiếu tiền thì khoản nợ `casino` đi qua pha gom tiền / phá sản như nợ thường. Bỏ tuỳ chọn "Cược tối đa" ở sảnh (`rules.casinoMaxBet` giữ lại, mặc định 0, không còn dùng).

## F12 — Hạn mức vay Freestyle gấp 5 lần hệ số tiền thuê
- `bankLoanMax` Freestyle = 500 tr × 5 × hệ số tiền thuê (×1 → 2,5 tỷ; ×2 → 5 tỷ; ×5 → 12,5 tỷ). Cổ điển giữ 500 tr. Luật trong phòng ghi rõ hạn mức.

## 3D15 — Sửa bố cục điện thoại (Chrome / Safari) bị lệch, cắt bàn cờ
- Lỗi do 3D13: dùng `innerWidth` cho mọi thiết bị; trình duyệt di động nới `innerWidth` theo nội dung tràn ngang → bố cục tưởng màn hình rộng (hiện cột nút hai bên, bàn cờ to, lệch trái). Giờ chỉ máy có chuột (`pointer: fine`) dùng `innerWidth/innerHeight`; máy cảm ứng dùng `visualViewport × scale` (không đổi khi phóng to bằng hai ngón), giới hạn bởi `clientWidth`.
- `html, body { overflow-x: clip }` để nội dung tràn ngang không nới rộng trang trên di động.

## 3D16 — Bộ biểu trưng ô (SVG)
- 33 icon SVG trong `client/public/tiles/`: 22 ô đất (`<số ô>.svg`), 2 ô thuế (`tax-4`, `tax-38`), ô đặc biệt (`go`, `chest`, `chance`, `jail`, `parking`, `goToJail`), ô thay thế (`festival`, `casino-cash`, `casino-land`). Vẽ phẳng cùng bảng màu; các ô theo logo (Hải Phòng, Khánh Hòa, Huế, Quận 1, ngành thuế) đều vẽ lại giản lược, không chép nguyên logo.
- `tileIconUrl(game, pos)` (lib.ts) chọn ảnh theo luật ván (Sòng Bạc / Lễ Hội ở Freestyle hoặc tuỳ chọn). Ô công ty giữ logo thật (`BrandLogo`), trả null.
- 2D: `<TileIcon>` dùng `<img>`, lỗi ảnh thì về emoji. 3D: ảnh tải một lần (cache), vẽ lên canvas mặt ô; tải xong thì tăng `imgVersion` để vẽ lại texture. Danh sách tài sản / thẻ vẫn dùng emoji nhỏ trong chữ.

## 3D17 — Chữ ô ở xa dễ đọc hơn
- Camera mặc định cao hơn (0, 17.5, 10.5): nhìn gần thẳng xuống, ô hàng xa ít bị bẹp.
- Tên ô trên mặt ô 3D: chữ 900, to 0.2 chiều ngang ô (tự thu nhỏ cho vừa 2 dòng), dải giá to hơn; ảnh biểu trưng nhỏ lại chừa chỗ.
- Hàng ô phía xa (và góc Cà Phê / Lễ Hội) xoay chữ + hình 180° để đọc xuôi từ góc nhìn mặc định; dải màu nhóm và dải giá giữ nguyên vị trí (nhà vẫn xây trên dải màu).
- Độ nét texture cao từ màn ≥2000 điểm ảnh thật (máy gập, 2K), ngân sách điểm ảnh 5M / 6,5M.
- 3D: ô công ty vẽ logo thật từ `client/public/logos/<id>.png` (METUB, MMusic, Melive, MonoX), bo góc 18% như bàn 2D; EVN / Viettel chưa có file ảnh thì vẽ huy hiệu chữ trên màu thương hiệu (thay emoji 📺 / ⚡).

## 3D18 — Danh sách người chơi 2 cột trên màn lớn
- Bố cục 3D ngang: từ 4 người chơi trở lên và bảng bên rộng ≥420px (Full HD / 2K / 4K) thì danh sách người chơi xếp 2 cột dạng gọn, khung cao tối đa 46% (1 cột: 38%), để thấy hết không phải cuộn.

## W9 — F5 không còn làm mất tài sản
- Lỗi: người mất kết nối tới lượt bị máy đi thay sau 3 giây; F5 lúc đang gom tiền → `autoLiquidate` bán nhà, thế chấp, thiếu thì phá sản.
- Sửa: chờ 20 giây (`OFFLINE_AUTOPLAY_MS`) mới đi thay; các pha có thể mất tài sản (gom tiền, chọn ô từ thẻ, ân huệ, sòng bạc) không đi thay sớm, chỉ xử lý khi hết giờ của pha (gom tiền 2 phút). Test: F5 4 giây chưa tự tung; mất kết nối 60 giây khi đang gom tiền không phá sản.
- W10 (thay W9): mất kết nối quá 20 giây (`OFFLINE_GRACE_MS`) thì bot tự chơi thay, không còn hỏi chủ phòng / không phá sản vì vắng mặt; vào lại lúc nào cũng lấy lại ghế (bot thôi chơi). Trước 20 giây không ai đi thay, hết giờ của pha vẫn áp dụng. Bỏ đi thay bằng hành động hết giờ cho người offline.
- 3D18 (sửa): danh sách người chơi màn lớn quay về 1 cột từ trên xuống, đủ thông tin; từ 4 người khung cao tối đa 58% (ít hơn: 40%).

## F13 — Đấu Trí Toán thay Sòng Bạc Đất (Freestyle, ô 28)
- Dừng ở ô 28: máy chọn tiền vào cửa ngẫu nhiên 100 tr – 1 tỷ (bước 50 tr). Ai đủ tiền mặt (kể cả người dừng) có 10 giây bấm Vào chơi (trừ tiền vào quỹ ngay) / Không chơi; hết giờ coi như không chơi. Dưới 2 người → huỷ, hoàn tiền.
- 5 giây chuẩn bị, rồi máy ra phép tính nhẩm (cộng / trừ số 2 chữ số, hoặc nhân 3–12 × 6–19). 20 giây, mỗi người trả lời 1 lần; thứ tự = thứ tự máy chủ nhận. Nhất 75% quỹ, nhì 25% (đủ 2 người đúng thì kết thúc ngay). Chỉ 1 người đúng → ăn cả quỹ; không ai đúng → hoàn tiền.
- Phase `quiz`, `state.quiz`; `casinoKindAt(28) = 'quiz'` để ô vẫn được đánh dấu là ô đặc biệt (không mua được, tô màu như Sòng Bạc). Bot không vào chơi (tính nhẩm là trò giữa người với người). Mã Sòng Bạc Đất còn trong engine nhưng không còn ô nào dùng.
- Vay ngân hàng Freestyle: 500 tr × 5 × hệ số tiền phạt (không theo tiền thuê nữa).
- Vay ngân hàng Freestyle (sửa): 1 tỷ × hệ số tiền phạt (×2 → 2 tỷ, ×5 → 5 tỷ).
- Đấu Trí Toán (sửa): 4 đáp án để chọn (1 đúng, 3 nhiễu lệch 1/2/10/9/11 hoặc một thừa số với phép nhân, xáo vị trí); chọn ngoài 4 đáp án bị từ chối; mỗi người chọn 1 lần.
- Client: ErrorBoundary toàn app (hiện lỗi + nút Tải lại thay vì trắng màn hình; lỗi tải tệp JS cũ sau deploy thì tự tải lại 1 lần) và bao riêng các bảng hỏi / thông báo (lỗi thì tạm ẩn, thử vẽ lại sau 1,5 giây).

## F14 — Ngân hàng 1000 câu hỏi cho ô Đấu Trí
- Nguồn: `data/questions.json` (chủ dự án soạn, 20 chủ đề, 3 độ khó; hướng dẫn gốc ở `data/questions-README.md`). `scripts/gen-questions.py` kiểm tra dữ liệu rồi sinh `worker/src/questions.ts` (câu + đáp án, CHỈ ở máy chủ) và `shared/src/data/quizCategories.ts` (tên chủ đề + số câu cho sảnh).
- Ô Đấu Trí (tên hiển thị đổi từ "Đấu Trí Toán"): hết 5 giây chuẩn bị, máy chủ (`worker/src/quiz.ts`) chọn ngẫu nhiên 1 câu theo chủ đề / độ khó chủ phòng chọn (rỗng = tất cả), không lặp câu trong ván (`state.quizUsed`). "Tính nhẩm" là một chủ đề thêm (tỉ lệ 1 / số chủ đề đang bật), máy tự ra phép tính.
- Đáp án lưu ở `quiz.answer` (vị trí 0–3), bị xoá khỏi trạng thái gửi xuống người chơi (`hideQuizAnswer`); người chơi gửi vị trí đáp án. Kết quả gửi chữ đáp án đúng cho cả phòng.
- Luật thưởng giữ như F13 (nhất 75% / nhì 25% quỹ), không dùng mức thưởng theo độ khó trong file hướng dẫn gốc vì ô Đấu Trí là trò nhiều người góp quỹ.
- W11 — Kiểm tra phiên bản giao thức: `PROTOCOL_VERSION` (shared/protocol.ts, hiện = 2) gửi trong mỗi RoomView (`v`). Client lệch: máy chủ mới hơn → tự tải lại 1 lần; máy chủ cũ hơn (đang deploy) → hiện dải vàng "Máy chủ đang cập nhật… tải lại trang". Nguyên nhân lỗi "Hãy chọn một trong 4 đáp án" lặp lại: giao diện mới gửi vị trí đáp án (0–3) tới máy chủ còn bản cũ (đòi đúng con số). TĂNG `PROTOCOL_VERSION` mỗi khi đổi dữ liệu / hành động không tương thích.
- 3D: nhãn ô đích dùng `squareName` (Đấu Trí / Sòng Bạc Tiền / Lễ Hội) thay tên ô gốc.
- Đấu Trí: tiền vào cửa ngẫu nhiên từ 100 tr tới 1 tỷ × hệ số tiền phạt (`quizStakeMax`, bước 50 tr); phạt ×2 → tối đa 2 tỷ, ×3 → 3 tỷ.
- Sảnh: bỏ bộ chọn chủ đề / độ khó Đấu Trí (luôn hỏi tất cả 21 chủ đề, mọi độ khó). `rules.quizCategories / quizDifficulties` vẫn giữ (mặc định rỗng = tất cả) để có thể mở lại sau.
- Đấu Trí (sửa lại): tiền vào cửa ngẫu nhiên 100 tr – 1 tỷ cố định, không theo hệ số tiền phạt.
- F15 đã bỏ theo yêu cầu (revert): không còn đáo hạn khoản vay ngân hàng.
- F16 — Freestyle: điều kiện "không có nhà" để giao dịch / thế chấp / tặng ô chỉ xét CHÍNH ô đó (vì xây theo từng ô, không cần trọn nhóm). Cổ điển vẫn xét cả nhóm màu.

## Cập nhật lần 34: chế độ Cờ XHCN

Chế độ thứ 3 (`rules.mode = 'xhcn'`). Luật đã chốt ở `docs/xhcn/LUAT-DON-GIAN.md` (bản đơn giản, thay cho `docs/xhcn/SPEC.md` sau khi chủ dự án chơi thử thấy bản gốc quá khó). Đánh số **XH** vì X1–X4 đã dùng ở lần 13.

| #    | Quyết định |
| ---- | ---------- |
| XH1  | **Luật đơn giản kiểu Cờ Tỷ Phú**: đầu tư dự án, dừng lại dự án của mình nâng 1 cấp (tối đa cấp 3), dừng ô tỉnh khác trả phí theo cấp. Bỏ độ lệch / Nguyên tắc cân đối, pha Phân bổ, tạm dừng, lạm phát, chỉ số thị trường của SPEC gốc. |
| XH2  | **Kho Bạc (ô 0)** thay lương Khởi Hành: mỗi lần qua / dừng (kể cả bằng thẻ) quyết toán kỳ k = thu nhập dự án (×1,5 nếu đủ 3 ngành, ×1,6 nếu đã Tự Chủ Tài Chính) + 40 × hạ tầng + trợ cấp 150 (khi chưa Tự Chủ Tài Chính) − 150 × k. Âm thì thành nợ ngân hàng lý do `settlement`, xử lý bằng pha Gom tiền có sẵn. |
| XH3  | **Tự Chủ Tài Chính** là hành động `reform` trong pha `awaitRoll` của mình (200, một chiều). Không thêm pha mới nên đồng hồ / bot / mất kết nối giữ nguyên. |
| XH4  | **Bàn cờ** dùng lại 40 ô và `kind` của `board.vi.ts` (giá các ô trùng nhau); `board.xhcn.vi.ts` chỉ đổi tên, biểu tượng, ngành, giá nâng cấp. Ô đất + 2 ô tiện ích cũ (12, 28) là dự án; 4 ô công ty truyền thông là hạ tầng. Cấp dự án lưu ở `PropertyState.houses`. |
| XH5  | **Thiếu tiền** dùng lại Gom tiền: hạ cấp (50% giá nâng) + thế chấp (50% giá) = đúng 50% vốn như "bán cho Trung ương" ở bản độc lập, lại chuộc được. Dự án thế chấp không thu nhập, không thu phí, không tính ngành. Phá sản mặc định `bankBuyout`, không đấu giá (đấu giá tắt mặc định, chủ phòng vẫn bật được). |
| XH6  | Hàm `levelCost()` thay `houseCost` ở bán nhà, phá sản, thanh lý, tổng tài sản để dùng chung mọi chế độ (Cổ điển / Freestyle cho kết quả y như cũ). `blockHasNoBuildings` xét từng ô như Freestyle. Kho nhà không giới hạn. |
| XH7  | **Thẻ**: 16 Chỉ Thị (bộ `chest`) + 16 Biến Động (bộ `chance`), gắn cờ `xhcn`, đặt SAU thẻ cũ trong `DECKS` nên chỉ số thẻ của ván cũ đã lưu không đổi. Hiệu ứng mới: `perSector`, `perProject`, `ifBalanced`, `ifUnbalanced`, `shareOfCash`. Trả thẻ Miễn kiểm điểm về đúng thẻ của chế độ đang chơi. |
| XH8  | **Đơn vị tỷ**: engine giữ số nguyên; `formatMoney` có đơn vị `'ty'` ("1.500 tỷ"), client đặt theo chế độ của phòng. Nhật ký đổi tên gọi (Tạm Giữ → Thanh Tra, tiền thuê → phí ghé thăm). |
| XH9  | **Chưa có tên tỉnh riêng** (X3 của SPEC gốc): dùng biệt danh tài khoản, để không phải đổi giao thức vào phòng. Thêm sau nếu cần. |
| XH10 | **Bot**: mua khi còn ≥ 200, nâng dự án vừa dừng khi còn ≥ 300, Tự Chủ Tài Chính ở kỳ 3–6 cố định theo id. Mô phỏng bot: ván 4 tỉnh ~37 vòng (khớp bản độc lập), 2 tỉnh ~33, 6 tỉnh ~35. |
| XH11 | `PROTOCOL_VERSION` 2 → 3 (chế độ và hành động mới), theo W11. |
| XH12 | Mô phỏng 500 ván Cổ điển / Freestyle bằng `SIM_GAMES=500` trên máy chủ dự án (Windows, 12 luồng) báo lỗi vitest "Timeout calling onTaskUpdate" do test đồng bộ chạy lâu; lỗi có cả trên `main` trước thay đổi này. `SIM_GAMES=200` chạy sạch. |
| XH13 | Theo yêu cầu chủ dự án: **"Đổi Mới" đổi tên thành "Tự Chủ Tài Chính"** ở mọi chữ hiển thị, nhật ký, luật. Tên trong code giữ `reform` / `reformed` để không đổi giao thức và ván đã lưu. |
- Sửa tên ô Cờ XHCN còn lẫn tên bàn cổ điển: bảng mua ô, đấu giá (bảng + thanh thu nhỏ + giữa bàn), giao dịch, nhận ô thế chấp, thẻ chọn ô, nút xây, thống kê cuối ván và mặt ô 3D (tên + biểu tượng, bỏ logo công ty) đều dùng `squareName` / `xhcnSquare`.

## X-ODA — Vay vốn ODA thay vay ngân hàng (Cờ XHCN)
- Hoàn tác thay đổi hệ số an sinh (giữ 150 × số kỳ).
- Cờ XHCN: vay ngân hàng thành **Vay vốn ODA** (`Loan.oda`): không có hạn trả theo lượt, trả gốc lúc nào cũng được (`repay` = gốc); lãi 10% tiền gốc trừ ở mỗi kỳ quyết toán (dòng "Lãi vốn vay ODA" trong bảng quyết toán, `Settlement.odaInterest`). Khi vay ghi số hạ tầng đang có; trong 3 kỳ quyết toán (sửa từ 2) phải có thêm ít nhất 1 hạ tầng (đạt → `odaCommitMet`), quá hạn chưa có → ODA bị thu hồi, nợ gốc ngân hàng ngay (`odaRecalled`, thiếu thì gom tiền). Hạn mức giữ như cũ. PROTOCOL_VERSION = 4.
- Sửa thông báo không tự đóng: hẹn giờ ẩn bị huỷ bởi cleanup của useEffect mỗi khi có sự kiện ván mới. Thêm `useHideTimer` (lib.ts) và dùng cho thông báo quyết toán XHCN (kèm nút ✕), thẻ bài lật, bong bóng xúc xắc, kết quả Sòng Bạc, kết quả Đấu Trí.
- ODA (sửa): cam kết đạt khi có thêm ít nhất 1 ô bất kỳ (dự án hoặc hạ tầng, đang hoạt động) — `activeAssetCount`.

## X-ChuTich — Đổi tên "Cờ Chủ tịch", an sinh theo quy mô và cân đối, bán dự án, nộp Trung Ương
- Tên hiển thị chế độ `xhcn`: "Cờ XHCN" → **"Cờ Chủ tịch"** (mã chế độ giữ `xhcn`).
- Chi an sinh = 150 × số kỳ × hệ số (`welfareFactor`): quy mô = 1 + 3% × số dự án + 2% × tổng cấp nâng cấp; cân đối = ×0,6 nếu 3 ngành bằng nhau (≥ 1 dự án), lệch thì × (1 + 8% × (ngành nhiều nhất − ít nhất)). Bảng quyết toán ghi hệ số. Bot không mua dự án làm lệch ngành quá 1. Mô phỏng bot 4 tỉnh ~34 vòng (cũ ~38).
- Bán lại ô cho Trung Ương (`sellProject`): nhận 50% giá ô + 50% tiền đã nâng cấp (ô thế chấp nhận 0), ô về trống; nút trên thẻ ô, dùng được trong lượt hoặc khi gom tiền.
- Chủ nợ "bank" ở Cờ Chủ tịch hiện là "Trung Ương" (giao diện + nhật ký). PROTOCOL_VERSION = 5.
- X-Kỳ — Hệ số kỳ của chi an sinh theo số người chơi lúc đầu ván (`periodFactor`): 1 + bước × (k − 1), bước = 1 (2–3 người), 0,5 (4–6 người; 6 người sửa từ 0,3 thành 0,5). Chi an sinh = 150 × hệ số kỳ × hệ số quy mô/cân đối. Mô phỏng bot: 2 tỉnh ~28 vòng, 4 tỉnh ~93 vòng, 6 tỉnh ~213 vòng (ván đông người thường dừng bằng giới hạn thời gian).

## Cờ Chủ tịch: ô 20 thành Dự Án Trọng Điểm
- Ô Hội Nghị Thi Đua (thưởng 150 khi đủ 3 ngành) đổi thành **Dự Án Trọng Điểm**, dùng lại đúng cơ chế Lễ Hội: dừng ở đây thì chọn 1 ô của mình, phí ghé thăm ×2–×4 ngẫu nhiên; tối đa `maxFestivals` ô cùng lúc, quá thì ô cũ nhất hết hiệu lực.
- Bỏ `XHCN.emulationBonus`. Đủ 3 ngành vẫn được thu nhập dự án ×1,5.

## Cờ Chủ tịch: hệ số quy mô an sinh mạnh hơn
- Mỗi dự án +10% an sinh (trước 3%), mỗi cấp nâng cấp +7% (trước 2%). Theo yêu cầu người chơi.
- Mô phỏng bot (40 ván): 4 tỉnh còn ~37 vòng (trước ~93), 2 tỉnh ~23, 6 tỉnh ~36.
- Sau đó: hệ số kỳ của an sinh về +1 mỗi kỳ cho mọi số người chơi (bỏ 0,5 cho 4–6 người). Mô phỏng: 4 tỉnh ~26 vòng, 2 tỉnh ~23, 6 tỉnh ~28. Hạ ngưỡng sim tối thiểu 4 tỉnh xuống 15 vòng.

## Cờ Chủ tịch: bỏ hệ số cân đối 3 ngành, cân bằng lại
- Bỏ `welfareBalanced`/`welfarePerGap`: hệ số an sinh chỉ còn quy mô (1 + 10% × dự án + 7% × cấp nâng cấp).
- Bỏ hệ số cân đối làm an sinh nặng hơn (ván 4 tỉnh ~26 vòng). Quét tham số bằng bot: an sinh gốc 150 → 100 cho 4 tỉnh ~36 vòng (tỉnh đầu sụp ~28), 2 tỉnh ~31–33, 6 tỉnh ~35 — đều nhau, vừa ván 60 phút. Giữ nguyên 10%/7%, trợ cấp 150, Tự Chủ 200/×1,6.
- Bot: chưa đủ 3 ngành thì không mua thêm ngành đã có (thay luật "giữ cân đối").
- Ngưỡng sim 4 tỉnh: 25–80 vòng.

## X-Thuế — Mức thuế của tỉnh (chỉ Cờ Chủ tịch)
- Mỗi tỉnh chọn thuế Thấp / Vừa / Cao (`setTax`, trong lượt mình; lưu `taxNext`, có hiệu lực từ lần quyết toán tới để không lách luật). Hệ số (`XHCN.tax`): Thấp — thu nhập dự án ×0,8, phí ghé thăm ×0,8, an sinh ×0,85, giá nâng cấp ×0,8; Vừa ×1; Cao — thu nhập ×1,25, phí ×1,2, an sinh ×1,2, nâng cấp ×1,2. Giữ thuế Cao từ kỳ thứ 2 liên tiếp (`taxHighStreak` ≥ 1): an sinh ×1,35 ("dân bất bình").
- Giao diện: ô chọn thuế đầu tab Tài sản, nhãn thuế trên thẻ người chơi, dòng thuế trong bảng quyết toán, mục "Mức thuế" trong luật. Bot: thiếu tiền (< 300) thuế Cao (không quá 1 kỳ liền), < 6 dự án thuế Thấp, còn lại Vừa.
- Gộp vào main (sau khi bỏ cân đối 3 ngành, an sinh gốc 100). Cân bằng bằng bot 4 tỉnh (400 ván, mỗi bàn: 1 bot luôn Thấp, 1 luôn Vừa, 1 luôn Cao, 1 tự chọn; xoay ghế): thu nhập thuế Cao 1,25 → 1,3. Tỉ lệ thắng: Thấp 25%, Vừa 30%, luôn Cao 19% (bị "dân bất bình" — cố ý: thuế Cao là công cụ ngắn hạn), tự chọn 25,5%. Độ dài ván không đổi (~36 vòng ở 4 tỉnh). PROTOCOL_VERSION 6.

## Tên riêng cho từng ván
- Sảnh chờ có ô "Tên trong ván này" (`setName`): đổi tên hiển thị của ghế, chỉ ở sảnh. Cùng luật biệt danh (2–20 ký tự, chữ/số/khoảng trắng . _ -), không trùng tên người khác trong phòng (không phân biệt hoa/thường). Để trống = về tên tài khoản. Tài khoản không đổi; tên giữ cho phòng đó (chơi lại vẫn dùng, đổi lại được ở sảnh). PROTOCOL_VERSION 7.

## Cờ Chủ tịch: sụp đổ chủ yếu do phí ghé thăm thay vì chi an sinh
- Đo bằng bot (100 ván 4 tỉnh, ghi lý do khoản nợ lúc phá sản): trước đây 88% sụp do quyết toán âm (`settlement`), 11% do phí ghé thăm; tổng phí ghé thăm chỉ bằng ~12% tổng chi an sinh.
- Đổi: an sinh gốc 100 → 60; phí ghé thăm theo cấp [0,1; 0,35; 0,7; 1,1] → [0,5; 1,5; 3; 4,5] × giá. Kết quả (60 ván): 4 tỉnh ~40 vòng, sụp do phí 119 / quyết toán 54; 2 tỉnh ~35 vòng (33/21); 6 tỉnh ~41 vòng (208/80).

## Cờ Chủ tịch: thêm Sòng Bạc Tiền và Đấu Trí
- Ô 7 (Biến Động) → Sòng Bạc Tiền, ô 33 (Chỉ Thị) → Đấu Trí; còn Chỉ Thị ở ô 2, 17 và Biến Động ở ô 22, 36. Không đụng ô dự án nên vẫn 8 dự án mỗi ngành.
- Luật như Freestyle (`casinoKindAt`). Đấu Trí ở Cờ Chủ tịch vào cửa 20–200 tỷ, bước 10 (`XHCN_QUIZ_STAKE`), vì tiền khởi đầu chỉ 1.500.
- Mô phỏng bot: trình chạy `runXhcnBotGames` gọi `quizTimeout` / `casinoTimeout` khi bot đã quyết xong (như máy chủ hết giờ).

## Sòng Bạc Tiền: cược trong khả năng trả của nhà cái
- `casinoHouseRoom` = tiền mặt nhà cái − tổng cược của người khác; `casinoBetLimit` = min(tiền mặt của mình, phần đó). Tổng cược cả bàn không vượt tiền mặt nhà cái, nên thua hết nhà cái vẫn trả đủ. Đổi cược của chính mình không tính cược cũ. Áp dụng cả Freestyle và Cờ Chủ tịch. Bảng cược hiện "Nhà cái còn trả được"; hết chỗ thì chỉ còn nút bỏ qua.
- Cờ Chủ tịch: ô Sòng Bạc Tiền (7) và Đấu Trí (33) dùng ảnh `/tiles/casino-cash.svg`, `/tiles/casino-quiz.svg` như Freestyle (2D và 3D); các ô khác vẫn dùng emoji. Sửa nhãn 3D ô 4 / 38 (trước ghi "Trả 200 tỷ" theo bàn Cổ điển): "Nộp 10% tiền", "Nộp 100 tỷ".
- Dự Án Trọng Điểm: hệ số phí ghé thăm chỉ ×2 hoặc ×3 (`XHCN.projectMultMax` = 3); Lễ Hội Cổ điển vẫn ×2–×4, Freestyle không đổi.

## Cờ Chủ tịch: thẻ Biến Động "Hoán đổi danh phận"
- Thẻ `xb17` (thêm cuối bộ Biến Động, nên chỉ số thẻ cũ không đổi): hiệu ứng `swapAssets`, đổi với một tỉnh khác chọn ngẫu nhiên. Ở Cờ Chủ tịch `doSwap` đổi cả tỉnh: tiền, ô, thẻ ra Thanh Tra, Tự Chủ Tài Chính, thuế (đang áp dụng, kỳ sau, chuỗi thuế cao), số kỳ quyết toán, vốn ODA (người vay). Bộ Biến Động còn 17 thẻ.

## Cờ Chủ tịch: 5 kỳ đầu mỗi kỳ mua tối đa 2 ô
- `PlayerState.periodBuys` đếm số ô (dự án + hạ tầng) mua từ Trung Ương (mua khi dừng, thắng đấu giá) trong kỳ; về 0 ở mỗi lần quyết toán. Khi `settlements` < `XHCN.earlyBuyPeriods` (5) và đã mua `XHCN.earlyBuyLimit` (2) ô: dừng ô trống không có đề nghị mua (sự kiện `buyLimit`), không trả giá đấu giá. Giao dịch giữa các tỉnh không tính. Tab Tài sản hiện "còn mua được x/2 ô". PROTOCOL_VERSION 8.
- Mô phỏng: 4 tỉnh ~42 vòng (tỉnh đầu sụp ~29, trước ~25), 2 tỉnh ~43, 6 tỉnh ~45.
- Sửa theo góp ý: đủ 2/2 vẫn có đề nghị mua (kèm sự kiện `buyLimit` và dòng báo trên bảng mua, nút Mua bị khoá); giao ô cho tỉnh khác qua giao dịch thì `periodBuys` giảm theo số ô giao đi, rồi mua tiếp trong cùng lượt nếu giao dịch được chấp nhận trước khi hết giờ. Nhận ô qua giao dịch không tăng số đếm. Bot đủ 2/2 thì bỏ qua.
- Bảng mua khi đủ 2/2 thành bảng chờ: nút "Giao dịch bớt ô ngay" (mở tab Giao dịch), liệt kê đề nghị đang chờ; giao dịch được chấp nhận (số đếm giảm) thì bảng mua tự hiện lại, nút Mua mở. Máy chủ đếm lại giờ lượt khi `periodBuys` của người đang ở `awaitBuy` đổi (thêm vào khoá deadline).
- Nhận ô qua giao dịch cũng tính lượt: `periodBuys` của bên nhận +1 mỗi ô, bên giao −1 mỗi ô. Trong 5 kỳ đầu `validateTrade` chặn giao dịch làm một bên vượt 2/2 (tính sau khi trừ ô bên đó giao đi), để không lách giới hạn bằng giao dịch.
