import {
  RULES, blockPunch, freshGuard, guardedView, resolvePunch, tickGuard,
  type BodyView, type GuardState, type PunchEvent, type PunchKind, type Zone,
} from '@jotos/shared';

const P = RULES.practice;

export type Lane = 'kiri' | 'tengah' | 'kanan';
export type CueFrom = 'kiri' | 'kanan' | 'atas';

export interface Slot {
  zone: Zone;
  lane: Lane;
}

export interface Target {
  id: number;
  kind: PunchKind;
  zone: Zone;
  lane: Lane;
  x: number; // S, ruang badan penyerang
  y: number; // S, di atas garis bahu
  shownAt: number;
  endsAt: number;
}

export interface Cue {
  from: CueFrom;
  at: number;
  judgeAt: number;
  dodged: boolean; // sudah sempat menghindar sejak tanda muncul
}

// Serangan beruntun yang harus ditahan guard atau dihindari.
export interface Combo {
  at: number;
  punches: readonly { kind: PunchKind; at: number }[];
  next: number; // indeks pukulan yang belum dinilai
}

export type IncomingResult = 'blocked' | 'miss' | 'hit';

export interface PracticeStats {
  score: number;
  targets: number;
  hits: number;
  thrown: number;
  accuracy: number; // 0 sampai 1
  avgReactionMs: number;
  punchesPerMin: number;
  dodges: number;
  dodgesOk: number;
  blocked: number;
  evaded: number;
  taken: number;
  guardBreaks: number;
}

export type PracticeEvent =
  | { type: 'target'; target: Target }
  | { type: 'hit'; target: Target; points: number; reactionMs: number }
  | { type: 'expired'; target: Target }
  | { type: 'cue'; cue: Cue }
  | { type: 'dodge'; cue: Cue; ok: boolean; points: number }
  | { type: 'combo'; combo: Combo }
  | { type: 'incoming'; kind: PunchKind; result: IncomingResult; points: number }
  | { type: 'guardBreak' }
  | { type: 'guardBack' }
  | { type: 'comboEnd' }
  | { type: 'done'; stats: PracticeStats };

export const KINDS: readonly PunchKind[] = ['straight', 'hook', 'uppercut'];

export const SLOTS: Record<PunchKind, readonly Slot[]> = {
  // Hanya kepala: jab rendah ke arah lensa tidak bisa dibedakan dari guard.
  straight: [
    { zone: 'head', lane: 'kiri' },
    { zone: 'head', lane: 'tengah' },
    { zone: 'head', lane: 'kanan' },
  ],
  hook: [
    { zone: 'head', lane: 'tengah' },
    { zone: 'body', lane: 'tengah' },
  ],
  uppercut: [{ zone: 'head', lane: 'tengah' }],
};

const CUES: readonly CueFrom[] = ['kiri', 'kanan', 'atas'];
const LANE_X: Record<Lane, number> = { kiri: -P.laneX, tengah: 0, kanan: P.laneX };
const ZONE_Y: Record<Zone, number> = { head: P.headY, body: P.bodyY };

export function pick<T>(list: readonly T[], rng: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
}

export function punchZone(aimY: number): Zone {
  return aimY >= RULES.hit.headZoneMinAimY ? 'head' : 'body';
}

export function targetHit(
  t: Pick<Target, 'kind' | 'zone' | 'lane'>,
  p: Pick<PunchEvent, 'kind' | 'hand' | 'aimY'>,
): boolean {
  if (p.kind !== t.kind || punchZone(p.aimY) !== t.zone) return false;
  if (t.kind !== 'straight' || t.lane === 'tengah') return true;
  return p.hand === (t.lane === 'kiri' ? 'left' : 'right');
}

export function speedBonus(reactionMs: number): number {
  return Math.max(0, Math.round(P.speedBonusMax * (1 - reactionMs / P.targetLifeMs)));
}

export function dodged(from: CueFrom, v: BodyView | null): boolean {
  if (!v) return false;
  if (v.head.y <= RULES.defense.duckY) return true;
  if (from === 'kiri') return v.head.x >= P.slipX;
  if (from === 'kanan') return v.head.x <= -P.slipX;
  return Math.abs(v.head.x) >= P.slipX;
}

export class Practice {
  phase: 'running' | 'done' = 'running';
  score = 0;
  target: Target | null = null;
  cue: Cue | null = null;
  combo: Combo | null = null;
  readonly guard: GuardState = freshGuard();
  readonly endsAt: number;

  private readonly rng: () => number;
  private nextTargetAt: number;
  private nextCueAt: number;
  private nextComboAt = Infinity;
  private lastT: number;
  private nextId = 1;
  private n = { targets: 0, hits: 0, thrown: 0, reactionSum: 0, dodges: 0, dodgesOk: 0, blocked: 0, evaded: 0, taken: 0, guardBreaks: 0 };

  constructor(start: number, rng: () => number) {
    this.rng = rng;
    this.lastT = start;
    this.endsAt = start + P.sessionMs;
    this.nextTargetAt = start + P.targetGapMs;
    this.nextCueAt = start + this.cueGap();
  }

  update(t: number, punches: readonly PunchEvent[], view: BodyView | null): PracticeEvent[] {
    if (this.phase === 'done') return [];
    const ev: PracticeEvent[] = [];

    if (tickGuard(this.guard, t, t - this.lastT)) ev.push({ type: 'guardBack' });
    this.lastT = t;

    for (const p of punches) {
      this.n.thrown++;
      const tg = this.target;
      if (tg && p.t >= tg.shownAt && p.t <= tg.endsAt && targetHit(tg, p)) {
        const reactionMs = p.t - tg.shownAt;
        const points = P.hitPoints + speedBonus(reactionMs);
        this.score += points;
        this.n.hits++;
        this.n.reactionSum += reactionMs;
        this.target = null;
        this.nextTargetAt = p.t + P.targetGapMs;
        ev.push({ type: 'hit', target: tg, points, reactionMs });
      }
    }

    if (this.target && t >= this.target.endsAt) {
      ev.push({ type: 'expired', target: this.target });
      this.nextTargetAt = this.target.endsAt + P.targetGapMs;
      this.target = null;
    }

    if (this.cue && t > this.cue.at && dodged(this.cue.from, view)) this.cue.dodged = true;
    if (this.cue && (this.cue.dodged || t >= this.cue.judgeAt)) {
      const ok = this.cue.dodged;
      const points = ok ? P.dodgeOk : P.dodgeFail;
      this.score += points;
      this.n.dodges++;
      if (ok) this.n.dodgesOk++;
      ev.push({ type: 'dodge', cue: this.cue, ok, points });
      this.nextCueAt = this.cue.at + this.cueGap();
      this.nextComboAt = this.cue.judgeAt + P.comboAfterDodgeMs;
      this.cue = null;
    }

    if (this.combo) this.judgeCombo(this.combo, t, view, ev);

    if (t >= this.endsAt) {
      this.phase = 'done';
      this.target = null;
      this.cue = null;
      this.combo = null;
      ev.push({ type: 'done', stats: this.stats() });
      return ev;
    }

    // Selama serangan beruntun tangan dipakai menahan, jadi target baru ditunda.
    if (!this.target && !this.combo && t >= this.nextTargetAt) {
      const kind = pick(KINDS, this.rng);
      const slot = pick(SLOTS[kind], this.rng);
      const target: Target = {
        id: this.nextId++,
        kind,
        zone: slot.zone,
        lane: slot.lane,
        x: LANE_X[slot.lane],
        y: ZONE_Y[slot.zone],
        shownAt: t,
        endsAt: t + P.targetLifeMs,
      };
      this.target = target;
      this.n.targets++;
      ev.push({ type: 'target', target });
    }

    if (!this.cue && t >= this.nextCueAt && t + P.dodgeWindowMs <= this.endsAt) {
      const cue: Cue = { from: pick(CUES, this.rng), at: t, judgeAt: t + P.dodgeWindowMs, dodged: false };
      this.cue = cue;
      ev.push({ type: 'cue', cue });
    }

    if (!this.combo && t >= this.nextComboAt) {
      this.nextComboAt = Infinity;
      const combo = this.makeCombo(t);
      if (combo.punches.at(-1)!.at <= this.endsAt) {
        this.combo = combo;
        // Target yang masih tampil ditarik tanpa dihitung terlewat, karena tangan harus naik ke guard.
        if (this.target) {
          this.target = null;
          this.n.targets--;
        }
        ev.push({ type: 'combo', combo });
      }
    }

    return ev;
  }

  stats(): PracticeStats {
    const n = this.n;
    return {
      score: this.score,
      targets: n.targets,
      hits: n.hits,
      thrown: n.thrown,
      accuracy: n.thrown ? n.hits / n.thrown : 0,
      avgReactionMs: n.hits ? Math.round(n.reactionSum / n.hits) : 0,
      punchesPerMin: (n.thrown * 60_000) / P.sessionMs,
      dodges: n.dodges,
      dodgesOk: n.dodgesOk,
      blocked: n.blocked,
      evaded: n.evaded,
      taken: n.taken,
      guardBreaks: n.guardBreaks,
    };
  }

  private makeCombo(t: number): Combo {
    const span = P.comboMax - P.comboMin + 1;
    const count = P.comboMin + Math.min(span - 1, Math.floor(this.rng() * span));
    const punches = Array.from({ length: count }, (_, i) => ({
      kind: pick(KINDS, this.rng),
      at: t + P.comboLeadMs + i * P.comboGapMs,
    }));
    return { at: t, punches, next: 0 };
  }

  // Dinilai dengan aturan kena yang sama dengan pertandingan: pukulan lurus ke tengah kepala.
  private judgeCombo(combo: Combo, t: number, view: BodyView | null, ev: PracticeEvent[]): void {
    while (combo.next < combo.punches.length && combo.punches[combo.next]!.at <= t) {
      const p = combo.punches[combo.next++]!;
      const { result } = resolvePunch({ aimX: 0, aimY: P.comboAimY }, guardedView(view, this.guard));
      const points = result === 'blocked' ? P.blockOk : result === 'miss' ? P.evadeOk : P.comboHit;
      this.score += points;
      this.n[result === 'blocked' ? 'blocked' : result === 'miss' ? 'evaded' : 'taken']++;
      ev.push({ type: 'incoming', kind: p.kind, result, points });
      if (result === 'blocked' && blockPunch(this.guard, p.kind, P.comboPower, p.at)) {
        this.n.guardBreaks++;
        ev.push({ type: 'guardBreak' });
      }
    }
    if (combo.next >= combo.punches.length) {
      this.combo = null;
      this.nextTargetAt = Math.max(this.nextTargetAt, t + P.targetGapMs);
      ev.push({ type: 'comboEnd' });
    }
  }

  private cueGap(): number {
    return P.dodgeMinMs + this.rng() * (P.dodgeMaxMs - P.dodgeMinMs);
  }
}
