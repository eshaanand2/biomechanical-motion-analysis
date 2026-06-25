import type { Landmark, JointAngles, FrameResult, MetricSummary, BiomechanicalReport, RiskEvent } from "./poseTypes";
import { PoseLandmarkIndex } from "./poseTypes";

interface Point2D {
  x: number;
  y: number;
}

function angleBetweenVectors(v1: Point2D, v2: Point2D): number {
  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag1 = Math.sqrt(v1.x ** 2 + v1.y ** 2);
  const mag2 = Math.sqrt(v2.x ** 2 + v2.y ** 2);
  if (mag1 === 0 || mag2 === 0) return 0;
  const cosAngle = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cosAngle) * 180) / Math.PI;
}

function angleAtJoint(a: Point2D, b: Point2D, c: Point2D): number {
  const ba: Point2D = { x: a.x - b.x, y: a.y - b.y };
  const bc: Point2D = { x: c.x - b.x, y: c.y - b.y };
  return angleBetweenVectors(ba, bc);
}

// True valgus: how much the knee deviates medially from the hip-ankle line
function kneeValgusAngle(hip: Point2D, knee: Point2D, ankle: Point2D): number {
  // Vector from hip to ankle (the "ideal" leg axis)
  const hipToAnkle: Point2D = { x: ankle.x - hip.x, y: ankle.y - hip.y };
  // Vector from hip to knee
  const hipToKnee: Point2D = { x: knee.x - hip.x, y: knee.y - hip.y };
  // Project knee onto hip-ankle line
  const t = (hipToKnee.x * hipToAnkle.x + hipToKnee.y * hipToAnkle.y) /
            (hipToAnkle.x ** 2 + hipToAnkle.y ** 2);
  const projected: Point2D = { x: hip.x + t * hipToAnkle.x, y: hip.y + t * hipToAnkle.y };
  // Lateral deviation of knee from that line
  const deviation = Math.sqrt((knee.x - projected.x) ** 2 + (knee.y - projected.y) ** 2);
  // Convert to angle using hip-to-ankle length as hypotenuse
  const legLength = Math.sqrt(hipToAnkle.x ** 2 + hipToAnkle.y ** 2);
  if (legLength < 1e-6) return 0;
  return (Math.atan2(deviation, legLength * t) * 180) / Math.PI;
}

function deviationFromVertical(top: Point2D, bottom: Point2D): number {
  const dx = top.x - bottom.x;
  const dy = bottom.y - top.y;
  if (Math.abs(dy) < 1e-6) return 90;
  return (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
}

function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function isVisible(lm: Landmark, threshold = 0.4): boolean {
  return (lm.visibility ?? 1) >= threshold;
}

export function computeJointAngles(landmarks: Landmark[]): JointAngles {
  const L = landmarks;
  const idx = PoseLandmarkIndex;

  const leftHip = L[idx.LEFT_HIP];
  const rightHip = L[idx.RIGHT_HIP];
  const leftKnee = L[idx.LEFT_KNEE];
  const rightKnee = L[idx.RIGHT_KNEE];
  const leftAnkle = L[idx.LEFT_ANKLE];
  const rightAnkle = L[idx.RIGHT_ANKLE];
  const leftShoulder = L[idx.LEFT_SHOULDER];
  const rightShoulder = L[idx.RIGHT_SHOULDER];

  // let leftKneeValgus = 0;
  // if (isVisible(leftHip) && isVisible(leftKnee) && isVisible(leftAnkle)) {
  //   const rawAngle = angleAtJoint(leftHip, leftKnee, leftAnkle);
  //   leftKneeValgus = Math.max(0, 180 - rawAngle);
  // }

  // let rightKneeValgus = 0;
  // if (isVisible(rightHip) && isVisible(rightKnee) && isVisible(rightAnkle)) {
  //   const rawAngle = angleAtJoint(rightHip, rightKnee, rightAnkle);
  //   rightKneeValgus = Math.max(0, 180 - rawAngle);
  // }

  let leftKneeValgus = 0;
if (isVisible(leftHip) && isVisible(leftKnee) && isVisible(leftAnkle)) {
  leftKneeValgus = kneeValgusAngle(leftHip, leftKnee, leftAnkle);
}

let rightKneeValgus = 0;
if (isVisible(rightHip) && isVisible(rightKnee) && isVisible(rightAnkle)) {
  rightKneeValgus = kneeValgusAngle(rightHip, rightKnee, rightAnkle);
}

  let hipToAnkleDeviation = 0;
  if (isVisible(leftHip) && isVisible(rightHip) && isVisible(leftAnkle) && isVisible(rightAnkle)) {
    const hipMid = midpoint(leftHip, rightHip);
    const ankleMid = midpoint(leftAnkle, rightAnkle);
    hipToAnkleDeviation = deviationFromVertical(hipMid, ankleMid);
  }

  let spineTilt = 0;
  if (
    isVisible(leftShoulder) &&
    isVisible(rightShoulder) &&
    isVisible(leftHip) &&
    isVisible(rightHip)
  ) {
    const shoulderMid = midpoint(leftShoulder, rightShoulder);
    const hipMid = midpoint(leftHip, rightHip);
    spineTilt = deviationFromVertical(shoulderMid, hipMid);
  }

  return {
    leftKneeValgus: +leftKneeValgus.toFixed(2),
    rightKneeValgus: +rightKneeValgus.toFixed(2),
    hipToAnkleDeviation: +hipToAnkleDeviation.toFixed(2),
    spineTilt: +spineTilt.toFixed(2),
  };
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function buildReport(frames: FrameResult[], videoFps: number): BiomechanicalReport {
  if (frames.length === 0) {
    return {
      durationSeconds: 0,
      framesAnalyzed: 0,
      fps: videoFps,
      metrics: [],
      frames: [],
    };
  }

  const durationSeconds = frames[frames.length - 1].timeSeconds;

  const lkv = frames.map((f) => f.angles.leftKneeValgus);
  const rkv = frames.map((f) => f.angles.rightKneeValgus);
  const hta = frames.map((f) => f.angles.hipToAnkleDeviation);
  const st = frames.map((f) => f.angles.spineTilt);

  function clusterRiskEvents(values: number[], safeMax: number, gapSeconds = 1.5): RiskEvent[] {
    const riskFrames = frames
      .map((f, i) => ({ time: f.timeSeconds, angle: values[i] }))
      .filter((f) => f.angle > safeMax);

    if (riskFrames.length === 0) return [];

    const clusters: Array<typeof riskFrames> = [];
    let current = [riskFrames[0]];

    for (let i = 1; i < riskFrames.length; i++) {
      if (riskFrames[i].time - riskFrames[i - 1].time <= gapSeconds) {
        current.push(riskFrames[i]);
      } else {
        clusters.push(current);
        current = [riskFrames[i]];
      }
    }
    clusters.push(current);

    return clusters.map((cluster) => {
      const peak = cluster.reduce((best, f) => (f.angle > best.angle ? f : best));
      return { timeSeconds: +peak.time.toFixed(2), angle: +peak.angle.toFixed(1) };
    });
  }

  function makeMetric(
    key: string,
    label: string,
    description: string,
    values: number[],
    safeMax: number,
    warningMax: number,
    unit: string = "°"
  ): MetricSummary {
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const avgVal = avg(values);
    const peakIdx = values.indexOf(maxVal);
    const peakFrame = frames[peakIdx]?.timeSeconds ?? 0;

    let risk: MetricSummary["risk"] = "safe";
    if (maxVal > warningMax) risk = "danger";
    else if (maxVal > safeMax) risk = "warning";

    const riskEvents = clusterRiskEvents(values, safeMax);

    return {
      key,
      label,
      description,
      min: +minVal.toFixed(1),
      max: +maxVal.toFixed(1),
      avg: +avgVal.toFixed(1),
      peakFrame: +peakFrame.toFixed(2),
      safeMax,
      warningMax,
      risk,
      unit,
      riskEvents,
    };
  }

  const metrics: MetricSummary[] = [
    makeMetric(
      "leftKneeValgus",
      "Left Knee Valgus",
      "How far your left knee caves inward when bending deep. A straight knee tracks over your toes; too much inward drift puts stress on the knee joint.",
      lkv,
      10,
      18
    ),
    makeMetric(
      "rightKneeValgus",
      "Right Knee Valgus",
      "How far your right knee caves inward when bending deep. A straight knee tracks over your toes; too much inward drift puts stress on the knee joint.",
      rkv,
      10,
      18
    ),
    makeMetric(
      "hipToAnkleDeviation",
      "Hip–Ankle Load Vector",
      "How evenly your weight is distributed between both feet. A large lean means one side is bearing most of the load, which can strain the hips and ankles over time.",
      hta,
      15,
      25
    ),
    makeMetric(
      "spineTilt",
      "Spine Lateral Tilt",
      "How much your upper body tilts sideways during movement. A small tilt is natural in dance, but a large one can compress the lower back and throw off balance.",
      st,
      10,
      18
    ),
  ];

  return {
    durationSeconds: +durationSeconds.toFixed(2),
    framesAnalyzed: frames.length,
    fps: videoFps,
    metrics,
    frames,
  };
}
