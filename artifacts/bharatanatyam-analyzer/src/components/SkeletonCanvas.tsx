import { useEffect, useRef } from "react";
import type { FrameResult } from "../lib/poseTypes";

const CONNECTIONS: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31],
  [24, 26], [26, 28], [28, 30], [28, 32],
];

const LOWER_BODY_JOINTS = new Set([23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);

const METRIC_JOINTS: Record<string, Set<number>> = {
  leftKneeValgus:       new Set([23, 25, 27, 29, 31]),
  rightKneeValgus:      new Set([24, 26, 28, 30, 32]),
  hipToAnkleDeviation:  new Set([23, 24, 25, 26, 27, 28]),
  spineTilt:            new Set([11, 12, 23, 24]),
};

const PEACOCK = "rgba(20, 160, 185, 1)";
const PEACOCK_GLOW = "rgba(20, 160, 185, 0.35)";
const PEACOCK_LINE = "rgba(20, 160, 185, 0.9)";

interface SkeletonCanvasProps {
  frame: FrameResult | null;
  videoEl: HTMLVideoElement | null;
  width: number;
  height: number;
  safeThresholds: Record<string, number>;
  highlightMetric?: string | null;
}

export function SkeletonCanvas({ frame, videoEl, width, height, safeThresholds, highlightMetric }: SkeletonCanvasProps) {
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
    const highlightJoints = highlightMetric ? METRIC_JOINTS[highlightMetric] : null;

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

    function isHighlighted(idx: number): boolean {
      return highlightJoints ? highlightJoints.has(idx) : false;
    }

    function connectionHighlighted(a: number, b: number): boolean {
      return highlightJoints ? highlightJoints.has(a) && highlightJoints.has(b) : false;
    }

    CONNECTIONS.forEach(([a, b]) => {
      const lmA = lms[a];
      const lmB = lms[b];
      if (!lmA || !lmB) return;

      const highlighted = connectionHighlighted(a, b);
      const dimmed = highlightJoints && !highlighted;
      const riskA = isJointRisk(a);
      const riskB = isJointRisk(b);
      const isRisk = riskA || riskB;
      const isLower = LOWER_BODY_JOINTS.has(a) && LOWER_BODY_JOINTS.has(b);

      ctx.beginPath();
      ctx.moveTo(lmA.x * width, lmA.y * height);
      ctx.lineTo(lmB.x * width, lmB.y * height);

      if (highlighted) {
        ctx.strokeStyle = PEACOCK_LINE;
        ctx.lineWidth = 4;
      } else {
        const alpha = dimmed ? 0.15 : 1;
        ctx.strokeStyle = isRisk
          ? `rgba(239, 68, 68, ${0.9 * alpha})`
          : isLower
          ? `rgba(212, 160, 23, ${0.85 * alpha})`
          : `rgba(100, 200, 255, ${0.7 * alpha})`;
        ctx.lineWidth = isRisk ? 3 : 2;
      }
      ctx.stroke();
    });

    lms.forEach((lm, idx) => {
      if (!lm || (lm.visibility ?? 1) < 0.3) return;
      const risk = isJointRisk(idx);
      const highlighted = isHighlighted(idx);
      const dimmed = highlightJoints && !highlighted;
      const x = lm.x * width;
      const y = lm.y * height;

      if (highlighted) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fillStyle = PEACOCK_GLOW;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = PEACOCK;
        ctx.fill();
      } else {
        const alpha = dimmed ? 0.18 : 1;
        ctx.beginPath();
        ctx.arc(x, y, risk ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle = risk
          ? `rgba(239, 68, 68, ${alpha})`
          : LOWER_BODY_JOINTS.has(idx)
          ? `rgba(212, 160, 23, ${alpha})`
          : `rgba(100, 200, 255, ${0.9 * alpha})`;
        ctx.fill();

        if (risk && !dimmed) {
          ctx.beginPath();
          ctx.arc(x, y, 10, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    });

  }, [frame, width, height, safeThresholds, highlightMetric]);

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
