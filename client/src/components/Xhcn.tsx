/** Giao diện riêng của chế độ Cờ Chủ tịch (rules.mode = 'xhcn') */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import {
  INFRA_COLOR,
  SECTORS,
  SECTOR_INFO,
  XHCN,
  TAX_NAMES,
  sellValue,
  formatMoney,
  mortgageValue,
  ownable,
  unmortgageCost,
  incomeAt,
  missingSectors,
  nextSettlement,
  sectorCounts,
  upgradeCost,
  upgradeCostFor,
  buysLeft,
  feeAt,
  xhcnSquare,
  type GameEvent,
  type GameState,
  type PlayerState,
  type Rules,
} from '@cotyphu/shared';
import { useStore } from '../store';
import { cx, nameOf, useGame } from '../lib';
import { Btn, Modal } from './ui';

const signed = (n: number) => `${n >= 0 ? '+' : ''}${formatMoney(n)}`;
const comma = (v: number) => String(v).replace('.', ',');

/** Dòng phụ trên thẻ người chơi: số dự án mỗi ngành, Tự Chủ Tài Chính, dự báo kỳ quyết toán tới */
export function XhcnPlayerLine({ game, p }: { game: GameState; p: PlayerState }) {
  if (p.bankrupt) return null;
  const c = sectorCounts(game, p.id);
  const next = nextSettlement(game, p);
  const full = SECTORS.every((k) => c[k] > 0);
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] leading-none">
      {SECTORS.map((k) => (
        <span
          key={k}
          className={cx('rounded px-1 py-0.5 font-bold text-white', c[k] === 0 && 'opacity-30')}
          style={{ background: SECTOR_INFO[k].color }}
          title={SECTOR_INFO[k].name}
        >
          {k} {c[k]}
        </span>
      ))}
      {full && (
        <span className="font-bold text-ngoc-700 dark:text-ngoc-100" title="Đủ 3 ngành">
          ✓×1,5
        </span>
      )}
      {p.reformed && <span title="Đã Tự Chủ Tài Chính">🚀</span>}
      {(p.tax ?? 'mid') !== 'mid' && (
        <span
          className={cx(
            'rounded px-1 py-0.5 font-bold',
            p.tax === 'high'
              ? 'bg-son/15 text-son'
              : 'bg-ngoc-700/15 text-ngoc-700 dark:text-ngoc-100',
          )}
          title="Mức thuế đang áp dụng"
        >
          🧾 {TAX_NAMES[p.tax!]}
          {p.tax === 'high' && (p.taxHighStreak ?? 0) >= 1 ? ' · bất bình' : ''}
        </span>
      )}
      <span
        className={cx('font-semibold', next.net >= 0 ? 'text-ngoc-700' : 'text-son')}
        title={`Dự báo kỳ quyết toán ${next.k}`}
      >
        Kỳ {next.k}: {signed(next.net)}
      </span>
    </div>
  );
}

/** Chọn mức thuế của tỉnh (có hiệu lực từ kỳ quyết toán tới) */
export function TaxControl() {
  const { game, me } = useGame();
  const act = useStore((s) => s.act);
  if (!game || !me || game.rules.mode !== 'xhcn') return null;
  const p = game.players.find((x) => x.id === me);
  if (!p || p.bankrupt) return null;
  const now = p.tax ?? 'mid';
  const next = p.taxNext ?? now;
  const myTurn = game.players[game.current]?.id === me;
  const pct = (v: number) => `${v >= 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`;
  return (
    <div className="mb-2 rounded-2xl bg-white/70 p-2.5 text-sm dark:bg-white/5">
      <div className="flex items-center justify-between gap-2">
        <b>🧾 Mức thuế của tỉnh</b>
        <span className="text-xs text-gray-500">
          Đang áp dụng: <b>{TAX_NAMES[now]}</b>
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1" role="group" aria-label="Mức thuế kỳ sau">
        {(['low', 'mid', 'high'] as const).map((t) => (
          <button
            key={t}
            type="button"
            disabled={!myTurn}
            onClick={() => act({ type: 'setTax', level: t })}
            className={cx(
              'rounded-xl border px-2 py-1.5 text-xs font-bold transition disabled:opacity-50',
              next === t
                ? 'border-son bg-son text-white'
                : 'border-black/10 bg-white/70 dark:border-white/15 dark:bg-white/5',
            )}
          >
            {TAX_NAMES[t]}
            {t !== 'mid' && (
              <span className="mt-0.5 block text-[10px] font-normal opacity-90">
                thu {pct(XHCN.tax[t].income)} · an sinh {pct(XHCN.tax[t].welfare)}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-1 text-[11px] text-gray-500">
        Chọn trong lượt của bạn, có hiệu lực từ kỳ quyết toán tới. Thuế cũng nhân phí khách ghé thăm
        và giá nâng cấp. Giữ thuế Cao từ kỳ thứ 2 liên tiếp: dân bất bình, an sinh{' '}
        {pct(XHCN.taxUnrestWelfare)}.
      </div>
      {buysLeft(game, p) !== null && (
        <div className="mt-2 rounded-xl bg-black/5 px-2 py-1.5 text-xs dark:bg-white/10">
          🛒 Kỳ {(p.settlements ?? 0) + 1}/{XHCN.earlyBuyPeriods}: còn mua được{' '}
          <b>
            {buysLeft(game, p)}/{XHCN.earlyBuyLimit}
          </b>{' '}
          ô (dự án + hạ tầng, tính cả ô nhận qua giao dịch). Giao ô cho tỉnh khác thì được mua thêm.
          Từ kỳ {XHCN.earlyBuyPeriods + 1} không giới hạn.
        </div>
      )}
    </div>
  );
}

/** Nút Tự Chủ Tài Chính (trước khi tung): mở hộp so sánh kỳ quyết toán tới */
export function ReformButton({ className }: { className?: string }) {
  const { game, me } = useGame();
  const act = useStore((s) => s.act);
  const [open, setOpen] = useState(false);
  const p = game?.players.find((x) => x.id === me);
  if (!game || !p || p.reformed) return null;
  const now = nextSettlement(game, p, false);
  const after = nextSettlement(game, p, true);
  return (
    <>
      <Btn variant="gold" className={className} onClick={() => setOpen(true)}>
        🚀 Tự Chủ Tài Chính ({formatMoney(XHCN.reformCost)})
      </Btn>
      <Modal open={open} onClose={() => setOpen(false)}>
        <div className="text-center text-lg font-bold">🚀 Tự Chủ Tài Chính?</div>
        <p className="mt-2 text-sm">
          Tỉnh <b>tự chủ tài chính</b>: tự cân đối ngân sách, không nhận trợ cấp nữa. Làm một lần,
          không quay lại được, tốn <b>{formatMoney(XHCN.reformCost)}</b>.
        </p>
        <ul className="mt-1 list-disc pl-5 text-sm">
          <li>
            Thu nhập dự án <b>×1,6</b>
          </li>
          <li>
            Mất trợ cấp Trung ương <b>{formatMoney(XHCN.subsidy)}</b> mỗi kỳ
          </li>
        </ul>
        <table className="mt-3 w-full text-sm">
          <tbody>
            <tr className="border-b border-black/10">
              <td className="py-1">Kỳ {now.k} nếu giữ nguyên</td>
              <td
                className={cx('text-right font-bold', now.net >= 0 ? 'text-ngoc-700' : 'text-son')}
              >
                {signed(now.net)}
              </td>
            </tr>
            <tr>
              <td className="py-1">Kỳ {after.k} nếu Tự Chủ Tài Chính</td>
              <td
                className={cx(
                  'text-right font-bold',
                  after.net >= 0 ? 'text-ngoc-700' : 'text-son',
                )}
              >
                {signed(after.net)}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-xs text-gray-500">
          Mẹo: có nhiều dự án rồi hãy Tự Chủ Tài Chính thì mới lời.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn
            variant="gold"
            disabled={p.cash < XHCN.reformCost}
            onClick={() => {
              act({ type: 'reform' });
              setOpen(false);
            }}
          >
            Tự Chủ Tài Chính
          </Btn>
          <Btn variant="ghost" onClick={() => setOpen(false)}>
            Để sau
          </Btn>
        </div>
      </Modal>
    </>
  );
}

/** Nút nâng cấp dự án vừa dừng lại (1 cấp mỗi lần dừng) */
export function UpgradeHereButton({ pos, className }: { pos: number; className?: string }) {
  const { game } = useGame();
  const act = useStore((s) => s.act);
  if (!game) return null;
  const st = game.properties[pos]!;
  const x = xhcnSquare(pos);
  return (
    <Btn className={className} variant="gold" onClick={() => act({ type: 'build', pos })}>
      ⭐ Nâng {x.short ?? x.name} lên cấp {st.houses + 1} ({formatMoney(upgradeCostFor(game, pos))})
      · thu {formatMoney(incomeAt(pos, st.houses + 1))}/kỳ
    </Btn>
  );
}

/** Bảng thu nhập / phí theo cấp của một dự án (dùng trong thẻ ô) */
export function XhcnProjectTable({ pos, level }: { pos: number; level: number | null }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-gray-500">
          <th className="text-left font-semibold">Cấp</th>
          <th className="text-right font-semibold">Thu nhập mỗi kỳ</th>
          <th className="text-right font-semibold">Phí ghé thăm</th>
        </tr>
      </thead>
      <tbody>
        {XHCN.incomeFactors.map((_, L) => (
          <tr key={L} className={cx(level === L && 'bg-nghe-50 font-bold dark:bg-white/10')}>
            <td>{L === 0 ? 'Mới đầu tư' : `${'⭐'.repeat(L)} cấp ${L}`}</td>
            <td className="text-right">{formatMoney(incomeAt(pos, L))}</td>
            <td className="text-right">{formatMoney(feeAt(pos, L))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Thẻ ô (bấm vào ô trên bàn cờ) ở chế độ Cờ Chủ tịch */
export function XhcnPropertyCard({ pos, onClose }: { pos: number; onClose: () => void }) {
  const { room, game, me } = useGame();
  const act = useStore((s) => s.act);
  if (!game) return null;
  const x = xhcnSquare(pos);
  const st = game.properties[pos]!;
  const sq = ownable(pos);
  const mine = !!me && st.owner === me;
  const infra = !x.sector;
  const head = x.sector ? SECTOR_INFO[x.sector].color : INFRA_COLOR;
  return (
    <div>
      <div
        className="-mx-5 -mt-5 mb-4 rounded-t-3xl px-5 py-4 text-center text-white"
        style={{ background: head }}
      >
        <div className="text-3xl">{x.icon}</div>
        <div className="text-xs uppercase tracking-wider opacity-90">
          {x.sector ? `Dự án ${SECTOR_INFO[x.sector].name}` : 'Hạ tầng'}
        </div>
        <div className="text-xl font-bold drop-shadow">{x.name}</div>
      </div>
      <div className="mb-2 flex justify-between text-sm">
        <span>Giá đầu tư</span>
        <b>{formatMoney(sq.price)}</b>
      </div>
      {infra ? (
        <p className="text-sm">
          Thu nhập {formatMoney(XHCN.infraIncome)} mỗi kỳ. Phí ghé thăm = {XHCN.infraFeePer} × số hạ
          tầng chủ đang có. Không tính vào ngành.
        </p>
      ) : (
        <>
          <div className="mb-2 flex justify-between text-sm">
            <span>Nâng 1 cấp (khi dừng lại ô này)</span>
            <b>{formatMoney(game ? upgradeCostFor(game, pos) : upgradeCost(pos))}</b>
          </div>
          <XhcnProjectTable pos={pos} level={st.owner ? st.houses : null} />
        </>
      )}
      <div className="mt-3 rounded-xl bg-black/5 p-3 text-sm dark:bg-white/10">
        <div className="flex justify-between">
          <span>Chủ</span>
          <b>{st.owner ? nameOf(room, st.owner) : 'Chưa có'}</b>
        </div>
        {st.mortgaged && (
          <div className="mt-1 text-center font-bold text-son">
            Đang thế chấp: không thu nhập, không thu phí, không tính ngành
          </div>
        )}
      </div>
      {mine && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {!infra && (
            <Btn
              variant="ghost"
              disabled={st.houses === 0}
              onClick={() => act({ type: 'sell', pos })}
            >
              Hạ 1 cấp (+{formatMoney(Math.floor(upgradeCost(pos) / 2))})
            </Btn>
          )}
          {st.mortgaged ? (
            <Btn variant="gold" onClick={() => act({ type: 'unmortgage', pos })}>
              Chuộc lại ({formatMoney(unmortgageCost(pos))})
            </Btn>
          ) : (
            <Btn
              variant="ghost"
              disabled={st.houses > 0}
              onClick={() => act({ type: 'mortgage', pos })}
            >
              Thế chấp (+{formatMoney(mortgageValue(pos))})
            </Btn>
          )}
          <Btn
            variant="danger"
            className="col-span-2"
            onClick={() => {
              act({ type: 'sellProject', pos });
              onClose();
            }}
          >
            🏷️ Bán lại cho Trung Ương (+{formatMoney(sellValue(game!, pos))})
          </Btn>
        </div>
      )}
      <Btn variant="ghost" big className="mt-4 w-full" onClick={onClose}>
        Đóng
      </Btn>
    </div>
  );
}

/** Bảng luật Cờ Chủ tịch (bản đơn giản) */
export function XhcnRules({ rules }: { rules: Rules }) {
  const box = 'rounded-2xl bg-white/80 p-3 shadow-sm dark:bg-white/5';
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-2xl bg-nghe-50 p-3 dark:bg-white/5">
        <div className="mb-1 text-xs font-bold uppercase tracking-wider text-son dark:text-nghe">
          Luật ván này
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
          <Item k="Ngân sách khởi đầu" v={formatMoney(rules.startingCash)} />
          <Item k="Đấu giá" v={rules.auctions ? 'Có' : 'Tắt'} />
          <Item
            k="Thời gian ván"
            v={rules.timeLimitMinutes ? `${rules.timeLimitMinutes} phút` : 'Không giới hạn'}
          />
          <Item k="Đồng hồ lượt" v={rules.turnTimerSec ? `${rules.turnTimerSec} giây` : 'Tắt'} />
        </div>
      </div>
      <div className={box}>
        <p>
          Mỗi người là <b>Chủ tịch một tỉnh</b>. Tỉnh hết tiền thì <b>sụp đổ</b>. Tỉnh trụ lại cuối
          cùng thắng; hết giờ thì tỉnh có tổng tài sản lớn nhất thắng.
        </p>
      </div>
      <div className={box}>
        <b>1. Dừng ô dự án</b>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>Ô trống: được đầu tư theo giá ghi trên ô.</li>
          <li>Ô của mình: được nâng 1 cấp mỗi lần dừng, tối đa cấp 3 (⭐⭐⭐).</li>
          <li>Ô của tỉnh khác: trả phí ghé thăm, số tiền ghi ngay trên ô.</li>
          <li>
            4 ô hạ tầng (Cảng Biển, Ga, Sân Bay, Cao Tốc): giá 200, thu nhập {XHCN.infraIncome} mỗi
            kỳ, phí = {XHCN.infraFeePer} × số hạ tầng chủ đang có.
          </li>
          <li>
            {XHCN.earlyBuyPeriods} kỳ đầu: mỗi kỳ chỉ mua tối đa {XHCN.earlyBuyLimit} ô (dự án + hạ
            tầng). Nhận ô qua giao dịch cũng tính 1 lượt; đủ rồi thì giao bớt ô cho tỉnh khác (mỗi ô
            giao đi được mua thêm 1) để mua tiếp.
          </li>
        </ul>
      </div>
      <div className={box}>
        <b>2. Kho Bạc: quyết toán</b>
        <p className="mt-1">Mỗi lần đi qua hoặc dừng ở Kho Bạc, tỉnh quyết toán một kỳ:</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>+ Thu nhập các dự án (bấm vào ô để xem bảng theo cấp).</li>
          <li>+ Thu nhập hạ tầng.</li>
          <li>+ Trợ cấp Trung ương {formatMoney(XHCN.subsidy)} (nếu chưa Tự Chủ Tài Chính).</li>
          <li>
            − Chi an sinh = {XHCN.welfare} × hệ số kỳ × hệ số an sinh. Hệ số kỳ bắt đầu từ 1 và mỗi
            kỳ cộng thêm 1. Hệ số an sinh tăng {Math.round(XHCN.welfarePerProject * 100)}% mỗi dự án
            và {Math.round(XHCN.welfarePerLevel * 100)}% mỗi cấp nâng cấp: tỉnh càng to, bộ máy càng
            tốn.
          </li>
        </ul>
        <p className="mt-1">Âm thì phải nộp Trung Ương; thiếu tiền thì gom tiền như thường.</p>
      </div>
      <div className={box}>
        <b>3. Đủ 3 ngành</b>
        <p className="mt-1">
          Có ít nhất 1 dự án (không thế chấp) ở mỗi ngành Công nghiệp, Nông nghiệp, Kinh tế thì{' '}
          <b>thu nhập dự án ×1,5</b>.
        </p>
      </div>
      <div className={box}>
        <b>Dự Án Trọng Điểm (ô 20)</b>
        <p className="mt-1">
          Dừng ở đây thì chọn 1 ô của mình làm Dự Án Trọng Điểm: phí ghé thăm của ô đó nhân ngẫu
          nhiên ×2 hoặc ×3 (như Lễ Hội). Bàn có tối đa {rules.maxFestivals ?? 3} dự án trọng điểm
          cùng lúc; quá thì dự án cũ nhất hết hiệu lực.
        </p>
      </div>
      <div className={box}>
        <b>4. Tự Chủ Tài Chính</b>
        <p className="mt-1">
          Trong lượt của mình, trước khi tung, bấm <b>Tự Chủ Tài Chính</b> (
          {formatMoney(XHCN.reformCost)}, chỉ 1 lần): thu nhập dự án ×1,6 nhưng mất trợ cấp Trung
          ương.
        </p>
      </div>
      <div className={box}>
        <b>Mức thuế</b>
        <p className="mt-1">
          Mỗi tỉnh chọn thuế Thấp / Vừa / Cao trong lượt của mình (tab Tài sản); mức mới có hiệu lực
          từ kỳ quyết toán tới. Thuế Thấp: thu nhập dự án và phí ghé thăm ×0,8, an sinh ×0,85, nâng
          cấp rẻ hơn 20%. Thuế Cao: thu nhập ×1,3, phí ghé thăm ×1,2 nhưng an sinh ×1,2 và nâng cấp
          đắt hơn 20%; giữ thuế Cao từ kỳ thứ 2 liên tiếp thì dân bất bình, an sinh ×1,35.
        </p>
      </div>
      <div className={box}>
        <b>5. Thiếu tiền</b>
        <p className="mt-1">
          Hạ cấp dự án (nhận 50% giá nâng cấp), thế chấp (nhận 50% giá) hoặc bán lại ô cho Trung
          Ương (nhận 50% giá ô + 50% tiền đã nâng cấp, ô về trống; bấm vào ô để bán). Vẫn thiếu thì
          tỉnh sụp đổ, dự án về trống. Vay tỉnh bạn, giao dịch dự án dùng như chế độ khác.
        </p>
        <p className="mt-1">
          <b>Vay vốn ODA</b> (thay vay ngân hàng): không có hạn trả, trả gốc lúc nào cũng được; lãi{' '}
          {XHCN.odaRatePct}% tiền gốc trừ ở mỗi kỳ quyết toán. Khi vay, tỉnh cam kết có thêm ít nhất
          1 ô (dự án hoặc hạ tầng) trong {XHCN.odaCommitSettlements} kỳ quyết toán; không đạt thì
          ODA bị thu hồi, phải trả gốc ngay.
        </p>
      </div>
      <div className={box}>
        <b>Ô đặc biệt</b>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>Chỉ Thị Trung Ương, Biến Động: rút thẻ, nội dung ghi rõ số tiền.</li>
          <li>
            Nộp Ngân Sách: nộp 10% tiền đang có. Quỹ Thiên Tai: nộp {formatMoney(XHCN.disasterFund)}
            .
          </li>
          <li>Thanh Tra: tung đôi, nộp 50 hoặc dùng thẻ Miễn kiểm điểm để ra.</li>
        </ul>
      </div>
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-gray-500">{k}</div>
      <div className="font-semibold leading-snug">{v}</div>
    </div>
  );
}

type SettlementEv = Extract<GameEvent, { t: 'settlement' }>;

/** Hộp nổi khi có tỉnh quyết toán ở Kho Bạc (của mình thì hiện chi tiết) */
export function SettlementNotices() {
  const { room, game, me } = useGame();
  const events = useStore((s) => s.events);
  const [shown, setShown] = useState<(SettlementEv & { id: number })[]>([]);
  // Hẹn giờ tự đóng giữ trong ref: sự kiện mới tới (lượt người khác) không được huỷ hẹn giờ cũ
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const meRef = useRef(me);
  meRef.current = me;
  const dismiss = (id: number) => setShown((s) => s.filter((x) => x.id !== id));
  useEffect(() => {
    const list = events.list.filter((e): e is SettlementEv => e.t === 'settlement');
    if (!list.length) return;
    const items = list.map((e, i) => ({ ...e, id: events.id * 10 + i }));
    setShown((s) => [...s.filter((x) => !items.some((y) => y.id === x.id)), ...items].slice(-3));
    for (const it of items)
      timers.current.push(
        setTimeout(() => dismiss(it.id), it.playerId === meRef.current ? 7000 : 3500),
      );
  }, [events.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  if (!room || !game || game.rules.mode !== 'xhcn') return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[64] flex flex-col items-center gap-2 px-3">
      <AnimatePresence>
        {shown.map((e) => {
          const mine = e.playerId === me;
          const p = game.players.find((x) => x.id === e.playerId);
          const miss = p ? missingSectors(game, p.id) : [];
          return (
            <motion.div
              key={e.id}
              layout
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="w-full max-w-sm rounded-2xl border-2 bg-white/95 px-3 py-2 text-sm shadow-card backdrop-blur dark:bg-[#211d16]/95"
              style={{ borderColor: e.net >= 0 ? '#0E9F8E' : '#C8102E' }}
            >
              <div className="flex items-start gap-2 font-bold">
                <span className="min-w-0 flex-1">
                  🏛️ {mine ? 'Bạn' : nameOf(room, e.playerId)} quyết toán kỳ {e.k}:{' '}
                  <span className={e.net >= 0 ? 'text-ngoc-700' : 'text-son'}>{signed(e.net)}</span>
                </span>
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={() => dismiss(e.id)}
                  className="pointer-events-auto -mr-1 shrink-0 px-1 text-gray-400 hover:text-gray-700"
                >
                  ✕
                </button>
              </div>
              {mine && (
                <table className="mt-1 w-full text-xs">
                  <tbody>
                    <Row
                      label={`Thu nhập dự án${e.balanced ? ' (đủ 3 ngành ×1,5)' : miss.length ? ` (thiếu ${miss.join(', ')})` : ''}${e.reformed ? ' ×1,6' : ''}${e.tax && e.tax !== 'mid' ? ` · thuế ${TAX_NAMES[e.tax]} ×${comma(XHCN.tax[e.tax].income)}` : ''}`}
                      v={e.projectIncome}
                    />
                    {e.infraIncome > 0 && <Row label="Thu nhập hạ tầng" v={e.infraIncome} />}
                    {e.subsidy > 0 && <Row label="Trợ cấp Trung ương" v={e.subsidy} />}
                    <Row
                      label={`Chi an sinh (${XHCN.welfare} × ${e.periodFactor !== undefined ? `hệ số kỳ ${comma(e.periodFactor)}` : `kỳ ${e.k}`}${e.welfareFactor !== undefined ? ` × hệ số ${comma(e.welfareFactor)}` : ''}${e.unrest ? ` × ${comma(XHCN.taxUnrestWelfare)} dân bất bình` : e.tax && e.tax !== 'mid' ? ` × ${comma(XHCN.tax[e.tax].welfare)} thuế ${TAX_NAMES[e.tax]}` : ''})`}
                      v={-e.welfare}
                    />
                    {!!e.odaInterest && <Row label="Lãi vốn vay ODA" v={-e.odaInterest} />}
                  </tbody>
                </table>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function Row({ label, v }: { label: string; v: number }) {
  return (
    <tr>
      <td className="py-0.5 text-gray-600 dark:text-gray-300">{label}</td>
      <td className={cx('text-right font-semibold', v >= 0 ? 'text-ngoc-700' : 'text-son')}>
        {signed(v)}
      </td>
    </tr>
  );
}
