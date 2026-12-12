import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrame } from '@jotos/shared';
import { skeletonFromLandmarks, type SkeletonPoint } from '../game/skeleton';
import { toPoseFrame } from './landmarks';

const WASM_DIR = '/mediapipe/wasm';
// Model "full" membaca siku dan tangan yang mengarah ke kamera lebih tepat daripada "lite".
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

export interface PoseTracker {
  // null hanya kalau video belum punya ukuran; "tidak ada orang" jadi frame kosong.
  detect(video: HTMLVideoElement, t: number): PoseFrame | null;
  skeleton(): readonly SkeletonPoint[];
  close(): void;
}

export async function createPoseTracker(): Promise<PoseTracker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_DIR);
  const make = (delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
  let landmarker: PoseLandmarker;
  try {
    landmarker = await make('GPU');
  } catch {
    landmarker = await make('CPU');
  }
  let points: SkeletonPoint[] = [];
  return {
    detect(video, t) {
      if (video.videoWidth === 0) return null;
      const r = landmarker.detectForVideo(video, t);
      const aspect = video.videoHeight / video.videoWidth;
      points = skeletonFromLandmarks(r.landmarks[0], aspect);
      return toPoseFrame(t, r.landmarks[0], r.worldLandmarks[0], aspect);
    },
    skeleton: () => points,
    close() {
      landmarker.close();
    },
  };
}
