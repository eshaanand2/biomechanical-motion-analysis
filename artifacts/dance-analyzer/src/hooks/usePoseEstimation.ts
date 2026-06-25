import { useRef, useCallback } from "react";
import { computeJointAngles, buildReport } from "../lib/angleCalculator";
import type { FrameResult, BiomechanicalReport } from "../lib/poseTypes";

interface UsePoseEstimationOptions {
  onProgress: (framesProcessed: number, framesTotal: number) => void;
  onComplete: (report: BiomechanicalReport) => void;
  onError: (message: string) => void;
}

export function usePoseEstimation({ onProgress, onComplete, onError }: UsePoseEstimationOptions) {
  const poseRef = useRef<Pose | null>(null);
  const abortRef = useRef(false);

  const initPose = useCallback(async (): Promise<Pose> => {
    if (poseRef.current) return poseRef.current;

    if (typeof Pose === "undefined") {
      throw new Error("MediaPipe Pose is not loaded. Please check your internet connection and reload.");
    }

    const pose = new Pose({
      locateFile: (file: string) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`,
    });

    pose.setOptions({
      modelComplexity: 1,
      smoothLandmarks: true,
      enableSegmentation: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    poseRef.current = pose;
    return pose;
  }, []);

  const processVideo = useCallback(
    async (videoEl: HTMLVideoElement) => {
      abortRef.current = false;

      let pose: Pose;
      try {
        pose = await initPose();
      } catch (e) {
        onError(e instanceof Error ? e.message : "Failed to initialize MediaPipe Pose");
        return;
      }

      const duration = videoEl.duration;
      if (!isFinite(duration) || duration <= 0) {
        onError("Could not read video duration. Please try a different file.");
        return;
      }

      const sampleInterval = 0.1;
      const times: number[] = [];
      for (let t = 0; t < duration; t += sampleInterval) {
        times.push(parseFloat(t.toFixed(2)));
      }
      if (times[times.length - 1] < duration - 0.05) {
        times.push(parseFloat(duration.toFixed(2)));
      }

      const collectedFrames: FrameResult[] = [];

      const seekTo = (t: number): Promise<void> =>
        new Promise((resolve) => {
          const onSeeked = () => {
            videoEl.removeEventListener("seeked", onSeeked);
            resolve();
          };
          videoEl.addEventListener("seeked", onSeeked);
          videoEl.currentTime = t;
        });

      for (let i = 0; i < times.length; i++) {
        if (abortRef.current) break;

        const t = times[i];
        await seekTo(t);

        let landmarks: FrameResult["landmarks"] | null = null;

        await new Promise<void>((resolve) => {
          pose.onResults((results) => {
            if (results.poseLandmarks) {
              landmarks = results.poseLandmarks.map((lm) => ({
                x: lm.x,
                y: lm.y,
                z: lm.z,
                visibility: lm.visibility,
              }));
            }
            resolve();
          });
          pose.send({ image: videoEl }).catch(() => resolve());
        });

        if (landmarks) {
          const angles = computeJointAngles(landmarks);
          collectedFrames.push({ timeSeconds: t, landmarks, angles });
        }

        onProgress(i + 1, times.length);
      }

      if (abortRef.current) return;

      if (collectedFrames.length === 0) {
        onError("No pose landmarks detected. Ensure the dancer is clearly visible in the video.");
        return;
      }

      const report = buildReport(collectedFrames, Math.round(1 / sampleInterval));
      onComplete(report);
    },
    [initPose, onProgress, onComplete, onError]
  );

  const abort = useCallback(() => {
    abortRef.current = true;
  }, []);

  const getLastLandmarks = useCallback((): FrameResult["landmarks"] | null => null, []);

  return { processVideo, abort, getLastLandmarks };
}
