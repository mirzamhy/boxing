import { RULES, type BodyView, type PunchEvent, type PunchKind, type Zone } from '@jotos/shared';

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
}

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
}

export type PracticeEvent =
  | { type: 'target'; target: Target }
  | { type: 'hit'; target: Target; points: number; reactionMs: number }
  | { type: 'expired'; target: Target }
  | { type: 'cue'; cue: Cue }
  | { type: 'dodge'; cue: Cue; ok: boolean; points: number }
  | { type: 'done'; stats: PracticeStats };

export const KINDS: readonly PunchKind[] = ['straight', 'hook', 'uppercut'];

export const SLOTS: Record<PunchKind, readonly Slot[]> = {
  straight: [
    { zone: 'head', lane: 'kiri' },
    { zone: 'head', lane: 'tengah' },
    { zone: 'head', lane: 'kanan' },
    { zone: 'body', lane: 'kiri' },
    { zone: 'body', lane: 'tengah' },
    { zone: 'body', lane: 'kanan' },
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
  t: Pick<Target, 'kind' | 'zone' | 'x'>,
  p: Pick<PunchEvent, 'kind' | 'aimX' | 'aimY'>,
): boolean {
  if (p.kind !== t.kind || punchZone(p.aimY) !== t.zone) return false;
  return t.kind !== 'straight' || Math.abs(p.aimX - t.x) <= P.targetRadius;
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
  readonly endsAt: number;

  private readonly rng: () => number;
  private nextTargetAt: number;
  private nextCueAt: number;
  private nextId = 1;
  private n = { targets: 0, hits: 0, thrown: 0, reactionSum: 0, dodges: 0, dodgesOk: 0 };

  constructor(start: number, rng: () => number) {
    this.rng = rng;
    this.endsAt = start + P.sessionMs;
    this.nextTargetAt = start + P.targetGapMs;
    this.nextCueAt = start + this.cueGap();
  }

  update(t: number, punches: readonly PunchEvent[], view: BodyView | null): PracticeEvent[] {
    if (this.phase === 'done') return [];
    const ev: PracticeEvent[] = [];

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

    if (this.cue && t >= this.cue.judgeAt) {
      const ok = dodged(this.cue.from, view);
      const points = ok ? P.dodgeOk : P.dodgeFail;
      this.score += points;
      this.n.dodges++;
      if (ok) this.n.dodgesOk++;
      ev.push({ type: 'dodge', cue: this.cue, ok, points });
      this.nextCueAt = this.cue.at + this.cueGap();
      this.cue = null;
    }

    if (t >= this.endsAt) {
      this.phase = 'done';
      this.target = null;
      this.cue = null;
      ev.push({ type: 'done', stats: this.stats() });
      return ev;
    }

    if (!this.target && t >= this.nextTargetAt) {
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
      const cue: Cue = { from: pick(CUES, this.rng), at: t, judgeAt: t + P.dodgeWindowMs };
      this.cue = cue;
      ev.push({ type: 'cue', cue });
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
    };
  }

  private cueGap(): number {
    return P.dodgeMinMs + this.rng() * (P.dodgeMaxMs - P.dodgeMinMs);
  }
}
