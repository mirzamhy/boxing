import {
  RULES, blockPunch, freshGuard, tickGuard,
  type BodyView, type GuardState, type PunchEvent, type PunchKind,
} from '@jotos/shared';

// Pelajaran pemula: satu gerakan per langkah, tanpa batas waktu dan tanpa skor.
export type LessonId = 'guard' | 'jab' | 'hook' | 'uppercut' | 'slipLeft' | 'slipRight' | 'duck' | 'block';

export interface LessonStep {
  id: LessonId;
  title: string;
  count: number;
  who: string; // siapa yang bergerak di langkah ini
  how: readonly string[];
}

export const LESSON: readonly LessonStep[] = [
  {
    id: 'guard', title: 'Guard', count: 1, who: 'Posisi siap',
    how: ['Angkat kedua tangan ke depan dagu.', 'Lingkaran tangan jadi hijau kalau sudah pas.', 'Tahan 2 detik.'],
  },
  {
    id: 'jab', title: 'Jab', count: 3, who: 'Kamu yang memukul',
    how: ['Mulai dari guard.', 'Luruskan satu tangan ke arah kamera.', 'Tarik lagi ke dagu.'],
  },
  {
    id: 'hook', title: 'Hook', count: 3, who: 'Kamu yang memukul',
    how: ['Buka tangan sedikit ke samping, siku tetap menekuk.', 'Ayun cepat ke tengah, di depan wajah.', 'Kembali ke guard.'],
  },
  {
    id: 'uppercut', title: 'Uppercut', count: 3, who: 'Kamu yang memukul',
    how: ['Mulai dari guard.', 'Turunkan satu tangan ke depan perut, siku tetap menekuk.', 'Ayun cepat ke atas sampai setinggi dagu.'],
  },
  {
    id: 'slipLeft', title: 'Slip kiri', count: 2, who: 'Kamu yang menghindar',
    how: ['Geser kepala dan bahu ke kiri.', 'Lalu kembali ke tengah.'],
  },
  {
    id: 'slipRight', title: 'Slip kanan', count: 2, who: 'Kamu yang menghindar',
    how: ['Geser kepala dan bahu ke kanan.', 'Lalu kembali ke tengah.'],
  },
  {
    id: 'duck', title: 'Duck', count: 2, who: 'Kamu yang menghindar',
    how: ['Tekuk lutut sampai kepala turun.', 'Lalu berdiri lagi.'],
  },
  {
    id: 'block', title: 'Tahan pukulan', count: 3, who: 'Musuh yang memukul',
    how: ['Lingkaran merah di wajahmu = pukulan musuh.', 'Angkat guard sebelum lingkarannya penuh.', 'Lihat bar guard: berkurang setiap kali menahan.'],
  },
];

export const GUARD_HOLD_MS = 2000;
export const PAUSE_MS = 1500;
export const INCOMING_MS = 1800;
export const STUCK_MS = 20_000;
const CENTER = 0.35; // S, kepala dianggap sudah kembali ke tengah
const EXT_TRY = 0.75; // ext yang sudah kelihatan sebagai percobaan jab
const EXT_BACK = 0.12;

const WANT: Partial<Record<LessonId, PunchKind>> = { jab: 'straight', hook: 'hook', uppercut: 'uppercut' };

const KIND_NAME: Record<PunchKind, string> = { straight: 'jab', hook: 'hook', uppercut: 'uppercut' };
const FIX: Record<PunchKind, string> = {
  straight: 'Luruskan tangan ke depan, ke arah kamera.',
  hook: 'Ayun dari samping ke tengah dengan siku menekuk.',
  uppercut: 'Turunkan tangan dulu, lalu ayun ke atas.',
};

export type LessonEvent =
  | { type: 'good'; done: number; count: number }
  | { type: 'hint'; text: string }
  | { type: 'stepDone'; step: LessonStep }
  | { type: 'step'; step: LessonStep }
  | { type: 'finished' };

export class Lesson {
  index = 0;
  done = 0;
  holdMs = 0;
  finished = false;
  incomingAt: number | null = null; // waktu pukulan musuh berikutnya mengenai
  readonly guard: GuardState = freshGuard();

  private pauseUntil: number | null = null;
  private lastT: number;
  private centered = true;
  private peakExt = 0;
  private returning = false; // tangan sedang ditarik pulang, belum percobaan baru
  private progressAt: number;

  constructor(t: number) {
    this.lastT = t;
    this.progressAt = t;
  }

  get step(): LessonStep {
    return LESSON[this.index]!;
  }

  get paused(): boolean {
    return this.pauseUntil !== null;
  }

  skip(t: number): LessonEvent[] {
    return this.finished ? [] : this.next(t);
  }

  // ext = lengan paling lurus di antara kedua tangan, untuk petunjuk jab yang kurang lurus.
  update(t: number, punches: readonly PunchEvent[], view: BodyView | null, ext: number): LessonEvent[] {
    if (this.finished) return [];
    const dt = t - this.lastT;
    this.lastT = t;
    tickGuard(this.guard, t, dt);
    if (this.pauseUntil !== null) return t >= this.pauseUntil ? this.next(t) : [];

    const ev = this.judge(t, dt, punches, view, ext);
    if (ev.length > 0 || t - this.progressAt < STUCK_MS) return ev;
    this.progressAt = t;
    return [{
      type: 'hint',
      text: view
        ? 'Belum terbaca. Coba lebih cepat dan lebih lebar, atau tekan Lewati.'
        : 'Badanmu tidak terlihat. Mundur sampai kepala dan pinggul masuk layar.',
    }];
  }

  private judge(t: number, dt: number, punches: readonly PunchEvent[], view: BodyView | null, ext: number): LessonEvent[] {
    switch (this.step.id) {
      case 'guard':
        this.holdMs = view?.guard ? this.holdMs + dt : 0;
        return this.holdMs >= GUARD_HOLD_MS ? this.good(t) : [];
      case 'jab':
      case 'hook':
      case 'uppercut':
        return this.punchStep(WANT[this.step.id]!, t, punches, ext);
      case 'slipLeft':
        return this.dodgeStep(t, view, (v) => v.head.x <= -RULES.practice.slipX, (v) => v.head.x >= RULES.practice.slipX && 'Itu ke kanan. Geser ke kiri.');
      case 'slipRight':
        return this.dodgeStep(t, view, (v) => v.head.x >= RULES.practice.slipX, (v) => v.head.x <= -RULES.practice.slipX && 'Itu ke kiri. Geser ke kanan.');
      case 'duck':
        return this.dodgeStep(t, view, (v) => v.head.y <= RULES.defense.duckY, () => false);
      case 'block':
        return this.blockStep(t, view);
    }
  }

  private punchStep(want: PunchKind, t: number, punches: readonly PunchEvent[], ext: number): LessonEvent[] {
    const ev: LessonEvent[] = [];
    for (const p of punches) {
      this.returning = true;
      if (p.kind === want) {
        ev.push(...this.good(t));
        if (this.pauseUntil !== null) return ev;
      } else {
        ev.push({ type: 'hint', text: `Itu terbaca ${KIND_NAME[p.kind]}. ${FIX[want]}` });
      }
    }
    if (want !== 'straight' || punches.length > 0) return ev;

    if (this.returning) {
      this.returning = ext >= EXT_TRY;
      this.peakExt = ext;
      return ev;
    }
    this.peakExt = Math.max(this.peakExt, ext);
    if (ext < this.peakExt - EXT_BACK) {
      const peak = this.peakExt;
      this.returning = true;
      if (peak >= EXT_TRY && peak < RULES.punch.straightExt) {
        ev.push({
          type: 'hint',
          text: `Hampir. Lenganmu baru lurus ${Math.round(peak * 100)}%, perlu ${Math.round(RULES.punch.straightExt * 100)}%.`,
        });
      }
    }
    return ev;
  }

  private dodgeStep(
    t: number, view: BodyView | null, ok: (v: BodyView) => boolean, wrong: (v: BodyView) => string | false,
  ): LessonEvent[] {
    if (!view) return [];
    if (!this.centered) {
      this.centered = Math.abs(view.head.x) <= CENTER && view.head.y >= -CENTER;
      return [];
    }
    if (ok(view)) {
      this.centered = false;
      return this.good(t);
    }
    const text = wrong(view);
    if (!text) return [];
    this.centered = false;
    return [{ type: 'hint', text }];
  }

  private blockStep(t: number, view: BodyView | null): LessonEvent[] {
    this.incomingAt ??= t + INCOMING_MS;
    if (t < this.incomingAt) return [];
    const at = this.incomingAt;
    this.incomingAt = t + INCOMING_MS;
    if (!view?.guard) return [{ type: 'hint', text: 'Kena! Angkat kedua tangan ke depan dagu sebelum lingkaran merah penuh.' }];
    blockPunch(this.guard, 'straight', 1, at);
    return this.good(t);
  }

  private good(t: number): LessonEvent[] {
    this.done++;
    this.progressAt = t;
    const ev: LessonEvent[] = [{ type: 'good', done: this.done, count: this.step.count }];
    if (this.done >= this.step.count) {
      this.pauseUntil = t + PAUSE_MS;
      this.incomingAt = null;
      ev.push({ type: 'stepDone', step: this.step });
    }
    return ev;
  }

  private next(t: number): LessonEvent[] {
    this.progressAt = t;
    this.pauseUntil = null;
    this.incomingAt = null;
    this.done = 0;
    this.holdMs = 0;
    this.centered = true;
    this.returning = false;
    this.peakExt = 0;
    if (this.index + 1 >= LESSON.length) {
      this.finished = true;
      return [{ type: 'finished' }];
    }
    this.index++;
    return [{ type: 'step', step: this.step }];
  }
}
