declare global {
  class Pose {
    constructor(config: {
      locateFile: (file: string) => string;
    });
    setOptions(options: {
      modelComplexity?: 0 | 1 | 2;
      smoothLandmarks?: boolean;
      enableSegmentation?: boolean;
      smoothSegmentation?: boolean;
      minDetectionConfidence?: number;
      minTrackingConfidence?: number;
    }): void;
    onResults(callback: (results: PoseResults) => void): void;
    send(inputs: { image: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement }): Promise<void>;
    close(): void;
  }

  interface PoseResults {
    poseLandmarks: Array<{
      x: number;
      y: number;
      z: number;
      visibility?: number;
    }> | null;
    poseWorldLandmarks: Array<{
      x: number;
      y: number;
      z: number;
      visibility?: number;
    }> | null;
    image: HTMLCanvasElement;
    segmentationMask?: HTMLCanvasElement;
  }

  namespace drawingUtils {
    function drawConnectors(
      ctx: CanvasRenderingContext2D,
      landmarks: Array<{ x: number; y: number }>,
      connections: Array<[number, number]>,
      style?: { color?: string; lineWidth?: number }
    ): void;
    function drawLandmarks(
      ctx: CanvasRenderingContext2D,
      landmarks: Array<{ x: number; y: number }>,
      style?: { color?: string; lineWidth?: number; radius?: number }
    ): void;
  }

  const POSE_CONNECTIONS: Array<[number, number]>;
}

export {};
