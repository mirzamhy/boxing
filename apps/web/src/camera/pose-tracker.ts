import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrame } from '@jotos/shared';
import { toPoseFrame } from './landmarks';

const WASM_DIR = '/mediapipe/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export interface PoseTracker {
  detect(video: HTMLVideoElement, t: number): PoseFrame | null;
  close(): void;
}

export async function createPoseTracker(): Promise<PoseTracker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_DIR);
  const landmarker = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  return {
    detect(video, t) {
      const r = landmarker.detectForVideo(video, t);
      return toPoseFrame(t, r.landmarks[0], r.worldLandmarks[0]);
    },
    close() {
      landmarker.close();
    },
  };
}
