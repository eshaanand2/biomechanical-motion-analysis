import { useRef, useCallback, useState } from "react";
import { computeJointAngles } from "../lib/angleCalculator";
import type { Landmark, JointAngles } from "../lib/poseTypes";

export interface LiveFrame {
  timeSeconds: number;
  landmarks: Landmark[];
  angles: JointAngles;
}

export function useLivePoseEstimation(onError: (msg: string) => void) {
  const poseRef = useRef<Pose | null>(null);
  const runningRef = useRef(false);
  const processingRef = useRef(false);
  const latestLandmarksRef = useRef<Landmark[] | null>(null);
  const latestAnglesRef = useRef<JointAngles | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const initPose = useCallback(async (): Promise<Pose> => {
    if (poseRef.current) return poseRef.current;
    if (typeof Pose === "undefined") {
      throw new Error("MediaPipe Pose is not loaded. Check your internet connection and reload.");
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

  const start = useCallback(
    async (videoEl: HTMLVideoElement, onFrame: (frame: LiveFrame) => void) => {
      let pose: Pose;
      try {
        pose = await initPose();
      } catch (e) {
        onError(e instanceof Error ? e.message : "Failed to initialize MediaPipe");
        return;
      }

      runningRef.current = true;
      setIsRunning(true);
      processingRef.current = false;

      const startTime = performance.now();

      pose.onResults((results) => {
        if (!results.poseLandmarks) {
          processingRef.current = false;
          return;
        }
        const landmarks: Landmark[] = results.poseLandmarks.map((lm) => ({
          x: lm.x,
          y: lm.y,
          z: lm.z,
          visibility: lm.visibility,
        }));
        const angles = computeJointAngles(landmarks);
        const timeSeconds = (performance.now() - startTime) / 1000;
        latestLandmarksRef.current = landmarks;
        latestAnglesRef.current = angles;
        onFrame({ timeSeconds, landmarks, angles });
        processingRef.current = false;
      });

      const loop = () => {
        if (!runningRef.current) return;
        if (!processingRef.current && videoEl.readyState >= 2) {
          processingRef.current = true;
          pose.send({ image: videoEl }).catch(() => {
            processingRef.current = false;
          });
        }
        requestAnimationFrame(loop);
      };
      loop();
    },
    [initPose, onError]
  );

  const stop = useCallback(() => {
    runningRef.current = false;
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    stop();
    latestLandmarksRef.current = null;
    latestAnglesRef.current = null;
  }, [stop]);

  return { start, stop, reset, isRunning, latestLandmarksRef, latestAnglesRef };
}
