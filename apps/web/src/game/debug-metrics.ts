import {
  ARM, dist3, elbowAngle, headOffset, isGuard,
  type Calibration, type PoseFrame, type Side,
} from '@jotos/shared';

export interface DebugMetrics {
  extL: number;
  extR: number;
  angleL: number;
  angleR: number;
  guard: boolean;
  headX: number;
  headY: number;
}

export function debugMetrics(f: PoseFrame, c: Calibration): DebugMetrics {
  const ext = (side: Side) => dist3(f.j[ARM[side].wrist], f.j[ARM[side].shoulder]) / c.armLength;
  const head = headOffset(f, c);
  return {
    extL: ext('left'),
    extR: ext('right'),
    angleL: elbowAngle(f, 'left'),
    angleR: elbowAngle(f, 'right'),
    guard: isGuard(f, c),
    headX: head.x,
    headY: head.y,
  };
}

const num = (x: number) => x.toFixed(2).replace('.', ',').replace(/^-0,00$/, '0,00');

export function formatMetrics(m: DebugMetrics, fps: number): string {
  return [
    `fps      ${fps}`,
    `ext      L ${num(m.extL)}  R ${num(m.extR)}`,
    `siku     L ${Math.round(m.angleL)}°  R ${Math.round(m.angleR)}°`,
    `guard    ${m.guard ? 'ya' : 'tidak'}`,
    `kepala   x ${num(m.headX)}  y ${num(m.headY)}`,
  ].join('\n');
}
