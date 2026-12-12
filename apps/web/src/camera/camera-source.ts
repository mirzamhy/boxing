import { openCamera, stopCamera } from './camera';
import { createPoseTracker, type PoseTracker } from './pose-tracker';
import type { PoseSource } from './source';

export async function createCameraSource(video: HTMLVideoElement): Promise<PoseSource> {
  // Pelacak dibuat dulu (tidak butuh video) supaya unduhan model yang macet
  // tidak meninggalkan lampu kamera menyala.
  let tracker: PoseTracker;
  try {
    tracker = await createPoseTracker();
  } catch (e) {
    throw new Error('TRACKER_FAILED', { cause: e });
  }
  let stream: MediaStream;
  try {
    stream = await openCamera(video);
  } catch (e) {
    tracker.close();
    throw e;
  }

  let lastVideoTime = -1;
  return {
    next(t) {
      // MediaPipe mode VIDEO butuh waktu yang selalu naik dan gambar yang benar-benar baru.
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return null;
      lastVideoTime = video.currentTime;
      return tracker.detect(video, t);
    },
    skeleton: () => tracker.skeleton(),
    close() {
      try {
        tracker.close();
      } finally {
        stopCamera(stream);
        video.srcObject = null;
      }
    },
  };
}
