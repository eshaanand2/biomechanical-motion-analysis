import { useEffect, useRef } from "react";
import type { FrameResult } from "../lib/poseTypes";

const CONNECTIONS: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31],
  [24, 26], [26, 28], [28, 30], [28, 32],
];

const LOWER_BODY_JOINTS = new Set([23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);

interface SkeletonCanvasProps {
  frame: FrameResult | null;
  videoEl: HTMLVideoElement | null;
  width: number;
  height: number;
  safeThresholds: Record<string, number>;
}

export function SkeletonCanvas({ frame, videoEl, width, height, safeThresholds }: SkeletonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frame) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    const lms = frame.landmarks;
    const angles = frame.angles;

    const isKneeProblematic =
      angles.leftKneeValgus > safeThresholds.kneeValgus ||
      angles.rightKneeValgus > safeThresholds.kneeValgus;

    const isHipProblematic = angles.hipToAnkleDeviation > safeThresholds.hipAnkle;
    const isSpineProblematic = angles.spineTilt > safeThresholds.spine;

    function isJointRisk(idx: number): boolean {
      if (isKneeProblematic && (idx === 25 || idx === 26)) return true;
      if (isHipProblematic && (idx === 23 || idx === 24)) return true;
      if (isSpineProblematic && (idx === 11 || idx === 12)) return true;
      return false;
    }

    CONNECTIONS.forEach(([a, b]) => {
      const lmA = lms[a];
      const lmB = lms[b];
      if (!lmA || !lmB) return;

      const riskA = isJointRisk(a);
      const riskB = isJointRisk(b);
      const isRisk = riskA || riskB;
      const isLower = LOWER_BODY_JOINTS.has(a) && LOWER_BODY_JOINTS.has(b);

      ctx.beginPath();
      ctx.moveTo(lmA.x * width, lmA.y * height);
      ctx.lineTo(lmB.x * width, lmB.y * height);
      ctx.strokeStyle = isRisk
        ? "rgba(239, 68, 68, 0.9)"
        : isLower
        ? "rgba(212, 160, 23, 0.85)"
        : "rgba(100, 200, 255, 0.7)";
      ctx.lineWidth = isRisk ? 3 : 2;
      ctx.stroke();
    });

    lms.forEach((lm, idx) => {
      if (!lm || (lm.visibility ?? 1) < 0.3) return;
      const risk = isJointRisk(idx);
      const x = lm.x * width;
      const y = lm.y * height;

      ctx.beginPath();
      ctx.arc(x, y, risk ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = risk
        ? "rgba(239, 68, 68, 1)"
        : LOWER_BODY_JOINTS.has(idx)
        ? "rgba(212, 160, 23, 1)"
        : "rgba(100, 200, 255, 0.9)";
      ctx.fill();

      if (risk) {
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });

  }, [frame, width, height, safeThresholds]);

  useEffect(() => {
    const videoCanvas = videoCanvasRef.current;
    if (!videoCanvas || !videoEl || !frame) return;
    const ctx = videoCanvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, width, height);
  }, [frame, videoEl, width, height]);

  if (!frame) return null;

  return (
    <div className="relative" style={{ width, height }}>
      <canvas
        ref={videoCanvasRef}
        width={width}
        height={height}
        className="absolute inset-0 rounded-lg"
      />
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="absolute inset-0 rounded-lg"
      />
    </div>
  );
}
