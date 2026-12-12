import { RULES, type BodyView, type GuardState, type PunchEvent, type Side } from '@jotos/shared';
import type { DebugMetrics } from './debug-metrics';
import { KIND_LABEL } from './draw';

const SIDE_LABEL: Record<Side, string> = { left: 'KIRI', right: 'KANAN' };

export interface Stance {
  label: string;
  cls: 'ok' | 'warn' | 'idle';
}

// Sikap bertahan yang sedang terbaca. Duck dan slip didahulukan karena membuat pukulan meleset.
export function stance(v: BodyView | null, hands: Record<Side, boolean> | null, g: GuardState | null): Stance {
  if (!v) return { label: 'BADAN TIDAK TERBACA', cls: 'warn' };
  if (v.head.y <= RULES.defense.duckY) return { label: 'DUCK', cls: 'ok' };
  if (v.head.x >= RULES.practice.slipX) return { label: 'SLIP KANAN', cls: 'ok' };
  if (v.head.x <= -RULES.practice.slipX) return { label: 'SLIP KIRI', cls: 'ok' };
  if (g && g.brokenUntil !== null) return { label: 'GUARD PECAH', cls: 'warn' };
  if (v.guard) return { label: 'GUARD', cls: 'ok' };
  if (hands?.left) return { label: 'TANGAN KANAN TURUN', cls: 'idle' };
  if (hands?.right) return { label: 'TANGAN KIRI TURUN', cls: 'idle' };
  return { label: 'TERBUKA', cls: 'idle' };
}

export function punchTitle(p: Pick<PunchEvent, 'kind' | 'hand'>): string {
  return `${KIND_LABEL[p.kind]} ${SIDE_LABEL[p.hand]}`;
}

// Alasan pukulan terbaca sebagai jenis itu, dari ukuran di frame yang sama.
export function punchReason(p: Pick<PunchEvent, 'kind' | 'hand' | 'power'>, m: DebugMetrics): string {
  const ext = Math.round((p.hand === 'left' ? m.extL : m.extR) * 100);
  const angle = Math.round(p.hand === 'left' ? m.angleL : m.angleR);
  const power = `Tenaga ${Math.round(p.power * 100)}%.`;
  if (p.kind === 'straight') return `Kepalan maju ke kamera, lengan lurus ${ext}%. ${power}`;
  if (p.kind === 'hook') return `Tangan mengayun ke tengah, siku ${angle}°. ${power}`;
  return `Tangan naik dari bawah, siku ${angle}°. ${power}`;
}
