import type { Calibration, PoseFrame } from '@jotos/shared';
import { debugMetrics, formatMetrics } from './debug-metrics';
import { createRecorder, type Recording } from './recorder';

const RECORD_MS = 10_000;

function download(name: string, data: Recording): void {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface DebugPanel {
  frame(f: PoseFrame, calib: Calibration | null, t: number): void;
}

export function createDebugPanel(el: HTMLElement): DebugPanel {
  const pre = el.querySelector('pre')!;
  const btn = el.querySelector<HTMLButtonElement>('button')!;
  const rec = createRecorder(RECORD_MS);
  const times: number[] = [];
  let pendingStart = false;

  btn.addEventListener('click', () => {
    pendingStart = true;
    btn.disabled = true;
    btn.textContent = 'Merekam…';
  });

  return {
    frame(f, calib, t) {
      times.push(t);
      while (times.length > 0 && t - times[0]! > 1000) times.shift();
      pre.textContent = calib ? formatMetrics(debugMetrics(f, calib), times.length) : `fps      ${times.length}\nbelum kalibrasi`;

      if (pendingStart) {
        rec.start(f.t);
        pendingStart = false;
      }
      if (rec.active && rec.push(f)) {
        download(`jotos-rekaman-${Math.round(f.t)}.json`, rec.finish(calib));
        btn.disabled = false;
        btn.textContent = 'Rekam 10 detik';
      }
    },
  };
}
