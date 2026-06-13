export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export const PoseLandmarkIndex = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export interface JointAngles {
  leftKneeValgus: number;
  rightKneeValgus: number;
  hipToAnkleDeviation: number;
  spineTilt: number;
}

export interface FrameResult {
  timeSeconds: number;
  landmarks: Landmark[];
  angles: JointAngles;
}

export type RiskLevel = "safe" | "warning" | "danger";

export interface RiskEvent {
  timeSeconds: number;
  angle: number;
}

export interface MetricSummary {
  key: string;
  label: string;
  description: string;
  min: number;
  max: number;
  avg: number;
  peakFrame: number;
  safeMax: number;
  warningMax: number;
  risk: RiskLevel;
  unit: string;
  riskEvents: RiskEvent[];
}

export interface BiomechanicalReport {
  durationSeconds: number;
  framesAnalyzed: number;
  fps: number;
  metrics: MetricSummary[];
  frames: FrameResult[];
}

export type ProcessingStatus =
  | { stage: "idle" }
  | { stage: "initializing" }
  | { stage: "processing"; progress: number; framesTotal: number }
  | { stage: "done"; report: BiomechanicalReport }
  | { stage: "error"; message: string };
