"""Mô phỏng Cờ Xã Hội Chủ Nghĩa — cân bằng số liệu (đơn vị: tỷ đồng).

Chạy: python3 xhcn_sim.py
"""
import random, statistics, sys
from dataclasses import dataclass, field

# ---------------- Bàn cờ ----------------
# (ô, ngành, giá đầu tư P, giá nâng cấp H)
PROJECTS = {
    1: ('NN', 60, 50), 3: ('NN', 60, 50),
    6: ('CN', 100, 50), 8: ('CN', 100, 50), 9: ('CN', 120, 50),
    11: ('KT', 140, 100), 13: ('KT', 140, 100), 14: ('KT', 160, 100),
    16: ('NN', 180, 100), 18: ('NN', 180, 100), 19: ('NN', 200, 100),
    21: ('CN', 220, 150), 23: ('CN', 220, 150), 24: ('CN', 240, 150),
    26: ('KT', 260, 150), 27: ('KT', 260, 150), 29: ('KT', 280, 150),
    31: ('NN', 300, 200), 32: ('NN', 300, 200), 34: ('NN', 320, 200),
    37: ('KT', 350, 200), 39: ('KT', 400, 200),
    12: ('CN', 150, 100), 28: ('CN', 150, 100),
}
INFRA = {5: 200, 15: 200, 25: 200, 35: 200}  # Hạ tầng giao thông
CT = {2, 17, 33}      # Chỉ thị Trung ương
BD = {7, 22, 36}      # Biến động
TAX = {4: 'dong_gop', 38: 'thien_tai'}
JAIL, GOTO_JAIL, PARK = 10, 30, 20
SECTORS = ('CN', 'NN', 'KT')


@dataclass
class Cfg:
    start_cash: int = 1500
    # Thu / chi theo cấp (hệ số × giá đầu tư P), cấp 0..5
    yld: tuple = (0.30, 0.55, 0.80, 1.05, 1.30, 1.60)
    mnt: tuple = (0.12, 0.30, 0.48, 0.66, 0.84, 1.05)
    infra_y: int = 40     # thu cố định mỗi hạ tầng / kỳ
    infra_m: int = 15
    infra_boost: float = 0.05  # +5% tổng thu ngành / mỗi hạ tầng
    imbalance_pen: float = 0.10  # chi duy trì × (1 + pen × lệch)
    # Kế hoạch hoá
    plan_subsidy: int = 150
    plan_gap: int = 2
    # Thị trường
    mkt_y: float = 1.7
    mkt_m: float = 1.5
    mkt_price: float = 1.25
    mkt_subsidy: int = 50
    mkt_gap: int = 3
    mkt_vol: float = 0.35  # biến động thu ± (theo xúc xắc)
    mkt_card: float = 1.5
    mkt_link: float = 1.5
    switch_cost: int = 200
    link_frac: float = 0.25  # phí liên kết = frac × thu của dự án
    thi_dua: int = 100
    tax_dong_gop: float = 0.10  # nộp 10% ngân sách
    tax_thien_tai: int = 100
    reserve: int = 250
    over_plan: int = 70   # chi an sinh thường xuyên = a × số kỳ
    over_mkt: int = 85
    alloc_plan: int = 2  # số lần nâng cấp được phân bổ ở mỗi kỳ quyết toán
    alloc_mkt: int = 3


@dataclass
class P:
    pid: int
    cash: float
    pos: int = 0
    market: bool = False
    dead: bool = False
    jail: int = -1
    kys: int = 0
    exempt: int = 0
    inflation: bool = False
    dead_turn: int = 0
    switch_at: int = 99


class Game:
    def __init__(self, n, cfg, rng, policies):
        self.cfg, self.rng = cfg, rng
        self.ps = [P(i, cfg.start_cash) for i in range(n)]
        for p, sw in zip(self.ps, policies):
            p.switch_at = sw
        self.own = {}   # ô -> pid
        self.lvl = {}   # ô -> cấp 0..5
        self.paused = set()
        self.turn = 0
        self.stats = dict(neg_ky=0, ky=0, blocked=0)

    # ---------- tiện ích ----------
    def pts(self, p):
        s = {k: 0 for k in SECTORS}
        for sq, o in self.own.items():
            if o == p.pid and sq in PROJECTS and sq not in self.paused:
                s[PROJECTS[sq][0]] += 1 + self.lvl[sq]
        return s

    def gap_after(self, p, sector):
        s = self.pts(p)
        s[sector] += 1
        return max(s.values()) - min(s.values())

    def gap(self, p):
        s = self.pts(p)
        return max(s.values()) - min(s.values())

    def maxgap(self, p):
        return self.cfg.mkt_gap if p.market else self.cfg.plan_gap

    def price(self, p, base):
        return base * (self.cfg.mkt_price if p.market else 1)

    def proj_yield(self, sq, market):
        c = self.cfg
        y = PROJECTS[sq][1] * c.yld[self.lvl[sq]]
        return y * (c.mkt_y if market else 1)

    def proj_mnt(self, sq, market):
        c = self.cfg
        m = PROJECTS[sq][1] * c.mnt[self.lvl[sq]]
        return m * (c.mkt_m if market else 1)

    def owner(self, sq):
        o = self.own.get(sq)
        return None if o is None else self.ps[o]

    # ---------- quyết toán ----------
    def settle(self, p):
        c = self.cfg
        p.kys += 1
        if not p.market and p.kys >= p.switch_at:
            self.switch(p)
        mine = [sq for sq, o in self.own.items() if o == p.pid and sq not in self.paused]
        infra = [sq for sq in mine if sq in INFRA]
        projs = [sq for sq in mine if sq in PROJECTS]
        rev = sum(self.proj_yield(sq, p.market) for sq in projs)
        rev *= 1 + c.infra_boost * len(infra)
        if p.market:
            d = self.rng.randint(1, 6) + self.rng.randint(1, 6)
            rev *= 1 + c.mkt_vol * (d - 7) / 5
        rev += len(infra) * c.infra_y * (c.mkt_y if p.market else 1)
        rev += c.mkt_subsidy if p.market else c.plan_subsidy
        mnt = sum(self.proj_mnt(sq, p.market) for sq in projs)
        mnt += len(infra) * c.infra_m * (c.mkt_m if p.market else 1)
        mnt *= 1 + c.imbalance_pen * self.gap(p)
        mnt += (c.over_mkt if p.market else c.over_plan) * p.kys
        if p.inflation:
            mnt *= 1.5
            p.inflation = False
        net = rev - mnt
        self.stats['ky'] += 1
        if net < 0:
            self.stats['neg_ky'] += 1
        self.pay(p, -net, None)
        if not p.dead:
            self.allocate(p)

    def allocate(self, p):
        n = self.cfg.alloc_mkt if p.market else self.cfg.alloc_plan
        for _ in range(n):
            s = self.pts(p)
            cand = [sq for sq, o in self.own.items() if o == p.pid and sq in PROJECTS and sq not in self.paused and self.lvl[sq] < 5]
            if not cand: return
            sq = min(cand, key=lambda q: (s[PROJECTS[q][0]], PROJECTS[q][2]))
            before = self.lvl[sq]
            self.try_upgrade(p, sq)
            if self.lvl[sq] == before: return

    def switch(self, p):
        p.market = True
        self.pay(p, self.cfg.switch_cost, None)

    # ---------- tiền ----------
    def pay(self, p, amt, to):
        if p.dead:
            return
        if amt <= 0:
            p.cash -= amt
            return
        if p.cash < amt:
            self.raise_funds(p, amt)
        if p.cash < amt:
            # sụp đổ
            if to is not None:
                to.cash += max(p.cash, 0)
            self.collapse(p)
            return
        p.cash -= amt
        if to is not None:
            to.cash += amt

    def raise_funds(self, p, need):
        # 1) bán bớt cấp nâng (50% giá nâng cấp), cấp cao trước
        while p.cash < need:
            cand = [sq for sq, o in self.own.items() if o == p.pid and sq in PROJECTS and self.lvl[sq] > 0]
            if not cand:
                break
            sq = max(cand, key=lambda s: self.lvl[s])
            self.lvl[sq] -= 1
            p.cash += self.price(p, PROJECTS[sq][2]) * 0.5
        # 2) tạm dừng dự án (nhận 50% giá)
        while p.cash < need:
            cand = [sq for sq, o in self.own.items() if o == p.pid and sq not in self.paused]
            if not cand:
                break
            sq = min(cand, key=lambda s: PROJECTS.get(s, ('', INFRA.get(s, 0)))[1])
            self.paused.add(sq)
            base = PROJECTS[sq][1] if sq in PROJECTS else INFRA[sq]
            p.cash += base * 0.5

    def collapse(self, p):
        p.dead = True
        p.dead_turn = self.turn
        for sq in [s for s, o in self.own.items() if o == p.pid]:
            del self.own[sq]
            self.lvl.pop(sq, None)
            self.paused.discard(sq)

    # ---------- bot ----------
    def try_invest(self, p, sq):
        c = self.cfg
        base = PROJECTS[sq][1] if sq in PROJECTS else INFRA[sq]
        cost = self.price(p, base)
        if p.cash - cost < c.reserve:
            return
        if sq in PROJECTS:
            if p.exempt == 0 and self.gap_after(p, PROJECTS[sq][0]) > self.maxgap(p):
                self.stats['blocked'] += 1
                return
            if p.exempt:
                p.exempt -= 1
            self.lvl[sq] = 0
        p.cash -= cost
        self.own[sq] = p.pid

    def try_upgrade(self, p, sq):
        c = self.cfg
        if sq in self.paused:
            # khởi động lại dự án: trả 55% giá
            cost = PROJECTS.get(sq, ('', INFRA.get(sq, 0)))[1] * 0.55
            if p.cash - cost >= c.reserve:
                p.cash -= cost
                self.paused.discard(sq)
            return
        if sq not in PROJECTS or self.lvl[sq] >= 5:
            return
        cost = self.price(p, PROJECTS[sq][2])
        if p.cash - cost < c.reserve + 100:
            return
        if self.gap_after(p, PROJECTS[sq][0]) > self.maxgap(p):
            self.stats['blocked'] += 1
            return
        p.cash -= cost
        self.lvl[sq] += 1

    def unpause(self, p):
        for sq in [s for s, o in self.own.items() if o == p.pid and s in self.paused]:
            base = PROJECTS[sq][1] if sq in PROJECTS else INFRA[sq]
            if p.cash - base * 0.55 >= self.cfg.reserve + 200:
                p.cash -= base * 0.55
                self.paused.discard(sq)

    # ---------- thẻ ----------
    def card(self, p, deck):
        c = self.cfg
        s = self.pts(p)
        tot = sum(s.values())
        k = c.mkt_card if p.market else 1
        r = self.rng.randrange(16)
        alive = [q for q in self.ps if not q.dead and q is not p]
        if deck == 'CT':
            if r == 0: self.pay(p, -200, None)
            elif r == 1: self.pay(p, -15 * s['NN'], None)
            elif r == 2: self.pay(p, 8 * tot, None)
            elif r == 3: self.move_to(p, 0)
            elif r == 4: self.to_jail(p)
            elif r == 5: pass  # thẻ miễn kiểm điểm (bỏ qua trong sim)
            elif r == 6:
                for q in alive: self.pay(p, 30, q)
            elif r == 7: p.exempt += 1
            elif r == 8: self.pay(p, -(300 if self.gap(p) <= 1 and tot > 0 else 0), None)
            elif r == 9: self.pay(p, 6 * len([1 for o in self.own.values() if o == p.pid]), None)
            elif r == 10:
                low = min(s, key=s.get)
                cand = [sq for sq, o in self.own.items() if o == p.pid and sq in PROJECTS and PROJECTS[sq][0] == low and self.lvl[sq] < 5 and sq not in self.paused]
                if cand: self.lvl[cand[0]] += 1
            elif r == 11: self.pay(p, round(p.cash * 0.1), None)
            elif r == 12: self.pay(p, -15 * s['CN'] * (1.5 if p.market else 1), None)
            elif r == 13: self.pay(p, -15 * s['KT'] * (1.5 if p.market else 1), None)
            elif r == 14: self.pay(p, -100, None)
            elif r == 15:
                for q in alive: self.pay(q, 20, p)
        else:
            if r == 0: self.pay(p, k * 15 * s['NN'], None)
            elif r == 1: self.pay(p, k * 12 * s['NN'], None)
            elif r == 2: self.pay(p, -k * 15 * s['NN'], None)
            elif r == 3: self.pay(p, k * 12 * s['CN'], None)
            elif r == 4: self.pay(p, k * 150, None)
            elif r == 5: self.pay(p, k * 10 * tot, None)
            elif r == 6: self.pay(p, -k * 100, None)
            elif r == 7: p.pos = (p.pos - 3) % 40; self.land(p)
            elif r == 8: self.to_jail(p)
            elif r == 9: p.inflation = True
            elif r == 10: self.pay(p, k * 12 * s['KT'], None)
            elif r == 11: self.pay(p, -k * 12 * s['CN'], None)
            elif r == 12: self.pay(p, -k * 12 * s['KT'], None)
            elif r == 13: self.pay(p, k * 100, None)
            elif r == 14: self.pay(p, -k * 50, None)
            elif r == 15: self.pay(p, k * 20 * self.gap(p) * 3, None)

    def move_to(self, p, dest):
        if dest <= p.pos:
            self.settle(p)
        p.pos = dest
        if not p.dead:
            self.land(p)

    def to_jail(self, p):
        p.pos = JAIL
        p.jail = 0

    # ---------- dừng ô ----------
    def land(self, p):
        c = self.cfg
        sq = p.pos
        if sq in PROJECTS or sq in INFRA:
            o = self.owner(sq)
            if o is None:
                self.try_invest(p, sq)
            elif o is p:
                self.try_upgrade(p, sq)
            elif sq not in self.paused:
                if sq in PROJECTS:
                    fee = c.link_frac * self.proj_yield(sq, o.market)
                else:
                    fee = 25 * len([1 for s, oo in self.own.items() if oo == o.pid and s in INFRA])
                    fee *= c.mkt_link if o.market else 1
                self.pay(p, round(fee), o)
        elif sq in CT:
            self.card(p, 'CT')
        elif sq in BD:
            self.card(p, 'BD')
        elif sq in TAX:
            if TAX[sq] == 'dong_gop':
                self.pay(p, round(max(p.cash, 0) * c.tax_dong_gop), None)
            else:
                self.pay(p, c.tax_thien_tai * (c.mkt_card if p.market else 1), None)
        elif sq == GOTO_JAIL:
            self.to_jail(p)
        elif sq == PARK:
            if self.gap(p) <= 1 and sum(self.pts(p).values()) >= 3:
                self.pay(p, -c.thi_dua * (c.mkt_y if p.market else 1), None)

    def play_turn(self, p):
        r = self.rng
        self.turn += 1
        self.unpause(p)
        doubles = 0
        while True:
            a, b = r.randint(1, 6), r.randint(1, 6)
            if p.jail >= 0:
                if a == b or p.jail >= 2:
                    if a != b:
                        self.pay(p, 50, None)
                    p.jail = -1
                    if p.dead: return
                else:
                    p.jail += 1
                    return
            if a == b:
                doubles += 1
                if doubles == 3:
                    self.to_jail(p)
                    return
            np = p.pos + a + b
            if np >= 40:
                self.settle(p)
                if p.dead: return
            p.pos = np % 40
            self.land(p)
            if p.dead or a != b or p.jail >= 0:
                return

    def run(self, max_turns=2000):
        i = 0
        while self.turn < max_turns:
            alive = [p for p in self.ps if not p.dead]
            if len(alive) <= 1:
                break
            p = self.ps[i % len(self.ps)]
            i += 1
            if p.dead:
                continue
            self.play_turn(p)
        return self


def experiment(label, n=4, games=300, cfg=None, policies=None, seed=1):
    cfg = cfg or Cfg()
    rng = random.Random(seed)
    lengths, first, wins, dead_counts, negs = [], [], [0] * n, [0] * n, []
    unfinished = 0
    for _ in range(games):
        g = Game(n, cfg, rng, policies or [99] * n).run()
        alive = [p for p in g.ps if not p.dead]
        if len(alive) > 1:
            unfinished += 1
        else:
            wins[alive[0].pid] += 1 if alive else 0
        dts = [p.dead_turn for p in g.ps if p.dead]
        if dts:
            first.append(min(dts) / n)
        lengths.append(g.turn / n)
        for p in g.ps:
            dead_counts[p.pid] += p.dead
        negs.append(g.stats['neg_ky'] / max(1, g.stats['ky']))
    q = lambda xs, f: sorted(xs)[int(len(xs) * f)] if xs else float('nan')
    print(f'\n== {label} ({n} tỉnh, {games} ván) ==')
    print(f'  Số vòng/ván: trung vị {q(lengths,.5):.0f}  (p25 {q(lengths,.25):.0f}, p75 {q(lengths,.75):.0f}); chưa phân thắng thua sau 500 vòng: {unfinished/games:.0%}')
    print(f'  Tỉnh đầu tiên sụp đổ ở vòng: trung vị {q(first,.5):.0f} (p25 {q(first,.25):.0f}, p75 {q(first,.75):.0f})')
    print(f'  Tỉ lệ thắng theo tỉnh: {[f"{w/games:.0%}" for w in wins]}   tỉ lệ sụp đổ: {[f"{d/games:.0%}" for d in dead_counts]}')
    print(f'  Kỳ quyết toán âm: {statistics.mean(negs):.0%}')


if __name__ == '__main__':
    experiment('Cả 4 tỉnh giữ Kế hoạch hoá')
    experiment('Cả 4 tỉnh chuyển Thị trường ở kỳ 3', policies=[3, 3, 3, 3])
    experiment('Hỗn hợp: tỉnh 0,1 chuyển kỳ 3; tỉnh 2,3 giữ Kế hoạch', policies=[3, 3, 99, 99])
    experiment('Hỗn hợp: tỉnh 0 chuyển kỳ 1, tỉnh 1 kỳ 5, tỉnh 2 kỳ 10, tỉnh 3 không', policies=[1, 5, 10, 99])
    experiment('2 tỉnh: Thị trường kỳ 3 vs Kế hoạch', n=2, policies=[3, 99])
