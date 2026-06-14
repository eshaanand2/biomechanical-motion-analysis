import { useRef, useState, useCallback, useEffect } from "react";
import { useLivePoseEstimation } from "../hooks/useLivePoseEstimation";
import { buildReport } from "../lib/angleCalculator";
import type { FrameResult, BiomechanicalReport, JointAngles } from "../lib/poseTypes";
import { Camera, Circle, Square, VideoOff, Loader2 } from "lucide-react";

const CONNECTIONS: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31],
  [24, 26], [26, 28], [28, 30], [28, 32],
];
const LOWER_BODY = new Set([23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: Array<{ x: number; y: number; visibility?: number }>,
  angles: JointAngles,
  w: number,
  h: number
) {
  ctx.clearRect(0, 0, w, h);

  const isKneeRisk = angles.leftKneeValgus > 10 || angles.rightKneeValgus > 10;
  const isHipRisk = angles.hipToAnkleDeviation > 15;
  const isSpineRisk = angles.spineTilt > 10;

  function isRisk(idx: number) {
    if (isKneeRisk && (idx === 25 || idx === 26)) return true;
    if (isHipRisk && (idx === 23 || idx === 24)) return true;
    if (isSpineRisk && (idx === 11 || idx === 12)) return true;
    return false;
  }

  CONNECTIONS.forEach(([a, b]) => {
    const lmA = landmarks[a];
    const lmB = landmarks[b];
    if (!lmA || !lmB) return;
    const risk = isRisk(a) || isRisk(b);
    const lower = LOWER_BODY.has(a) && LOWER_BODY.has(b);
    ctx.beginPath();
    ctx.moveTo(lmA.x * w, lmA.y * h);
    ctx.lineTo(lmB.x * w, lmB.y * h);
    ctx.strokeStyle = risk
      ? "rgba(239,68,68,0.9)"
      : lower
      ? "rgba(212,160,23,0.85)"
      : "rgba(100,200,255,0.7)";
    ctx.lineWidth = risk ? 3 : 2;
    ctx.stroke();
  });

  landmarks.forEach((lm, idx) => {
    if (!lm || (lm.visibility ?? 1) < 0.3) return;
    const risk = isRisk(idx);
    ctx.beginPath();
    ctx.arc(lm.x * w, lm.y * h, risk ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = risk
      ? "rgba(239,68,68,1)"
      : LOWER_BODY.has(idx)
      ? "rgba(212,160,23,1)"
      : "rgba(100,200,255,0.9)";
    ctx.fill();
    if (risk) {
      ctx.beginPath();
      ctx.arc(lm.x * w, lm.y * h, 10, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(239,68,68,0.4)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });
}

interface LiveCameraProps {
  onReport: (report: BiomechanicalReport, vw: number, vh: number, videoUrl: string) => void;
  onError: (msg: string) => void;
}

type CamState = "requesting" | "loading-model" | "previewing" | "recording" | "done" | "error";

function fmt(secs: number) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function LiveCamera({ onReport, onError }: LiveCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rAFRef = useRef<number>(0);
  const recordingStartRef = useRef(0);
  const recordedFramesRef = useRef<FrameResult[]>([]);
  const isRecordingRef = useRef(false);
  const videoDimsRef = useRef({ w: 640, h: 360 });
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);

  const [camState, setCamState] = useState<CamState>("requesting");
  const [camError, setCamError] = useState("");
  const [liveAngles, setLiveAngles] = useState<JointAngles | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);

  const { start, stop, latestLandmarksRef, latestAnglesRef } = useLivePoseEstimation(onError);

  const startPoseAndDraw = useCallback(
    (videoEl: HTMLVideoElement) => {
      setCamState("loading-model");

      start(videoEl, (frame) => {
        setLiveAngles(frame.angles);
        if (isRecordingRef.current) {
          const t = (performance.now() - recordingStartRef.current) / 1000;
          recordedFramesRef.current.push({ ...frame, timeSeconds: t });
        }
      }).then(() => {
        setCamState("previewing");

        const drawLoop = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext("2d");
          const lms = latestLandmarksRef.current;
          const angles = latestAnglesRef.current;
          if (ctx && lms && angles) {
            drawSkeleton(ctx, lms, angles, canvas.width, canvas.height);
          }
          rAFRef.current = requestAnimationFrame(drawLoop);
        };
        rAFRef.current = requestAnimationFrame(drawLoop);
      });
    },
    [start, latestLandmarksRef, latestAnglesRef]
  );

  useEffect(() => {
    let cancelled = false;

    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false })
      .then((stream) => {
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        videoEl.onloadedmetadata = () => {
          videoEl.play().then(() => {
            const vw = videoEl.videoWidth || 640;
            const vh = videoEl.videoHeight || 480;
            videoDimsRef.current = { w: vw, h: vh };
            const canvas = canvasRef.current;
            if (canvas) {
              canvas.width = vw;
              canvas.height = vh;
            }
            startPoseAndDraw(videoEl);
          });
        };
      })
      .catch((err) => {
        if (!cancelled) {
          setCamState("error");
          setCamError(
            err.name === "NotAllowedError"
              ? "Camera access was denied. Please allow camera access and try again."
              : err.name === "NotFoundError"
              ? "No camera found on this device."
              : err.message || "Could not access camera."
          );
        }
      });

    return () => {
      cancelled = true;
      stop();
      cancelAnimationFrame(rAFRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [startPoseAndDraw, stop]);

  useEffect(() => {
    if (camState !== "recording") return;
    const interval = setInterval(() => {
      setRecordingTime((performance.now() - recordingStartRef.current) / 1000);
    }, 100);
    return () => clearInterval(interval);
  }, [camState]);

  const handleStartRecording = () => {
    recordedFramesRef.current = [];
    videoChunksRef.current = [];
    recordingStartRef.current = performance.now();
    isRecordingRef.current = true;
    setRecordingTime(0);
    setCamState("recording");

    const stream = streamRef.current;
    if (stream) {
      const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
        .find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mr.ondataavailable = (e) => { if (e.data.size > 0) videoChunksRef.current.push(e.data); };
      mr.start(100);
      mediaRecorderRef.current = mr;
    }
  };

  const handleStopRecording = () => {
    isRecordingRef.current = false;
    stop();
    cancelAnimationFrame(rAFRef.current);

    const frames = recordedFramesRef.current;
    const dims = videoDimsRef.current;

    const finish = (videoUrl: string) => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCamState("done");
      if (frames.length < 5) {
        onError("Not enough pose data collected. Please dance for at least 2–3 seconds before stopping.");
        return;
      }
      const report = buildReport(frames, 10);
      onReport(report, dims.w, dims.h, videoUrl);
    };

    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      mr.onstop = () => {
        const blob = new Blob(videoChunksRef.current, { type: mr.mimeType || "video/webm" });
        finish(URL.createObjectURL(blob));
      };
      mr.stop();
    } else {
      finish("");
    }
  };

  if (camState === "error") {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <div className="p-4 rounded-full bg-red-500/10">
          <VideoOff className="w-8 h-8 text-red-400" />
        </div>
        <div>
          <p className="font-semibold text-foreground">Camera Unavailable</p>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">{camError}</p>
        </div>
      </div>
    );
  }

  const METRICS = liveAngles
    ? [
        { label: "L. Knee", val: liveAngles.leftKneeValgus, thresh: 10 },
        { label: "R. Knee", val: liveAngles.rightKneeValgus, thresh: 10 },
        { label: "Hip–Ankle", val: liveAngles.hipToAnkleDeviation, thresh: 15 },
        { label: "Spine Tilt", val: liveAngles.spineTilt, thresh: 10 },
      ]
    : null;

  return (
    <div className="flex flex-col gap-4 w-full max-w-3xl mx-auto">
      <div
        className="relative rounded-xl overflow-hidden border"
        style={{ backgroundColor: "hsl(222 52% 16%)", borderColor: "hsl(222 40% 24%)", transform: "scaleX(-1)" }}
      >
        <video
          ref={videoRef}
          className="w-full block"
          autoPlay
          muted
          playsInline
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
        />

        {(camState === "requesting" || camState === "loading-model") && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 gap-3">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">
              {camState === "requesting" ? "Requesting camera access…" : "Loading pose model…"}
            </p>
          </div>
        )}

        {camState === "recording" && (
          <div className="absolute top-3 left-3" style={{ transform: "scaleX(-1)" }}>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/90 text-white text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              REC {fmt(recordingTime)}
            </span>
          </div>
        )}
      </div>

      {METRICS && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {METRICS.map((m) => (
            <div
              key={m.label}
              className={`px-3 py-2 rounded-lg border text-center ${
                m.val > m.thresh * 1.8
                  ? "bg-red-500/8 border-red-500/20"
                  : m.val > m.thresh
                  ? "bg-amber-500/8 border-amber-500/20"
                  : "bg-emerald-500/8 border-emerald-500/20"
              }`}
            >
              <p className="text-xs text-muted-foreground">{m.label}</p>
              <p
                className={`font-mono font-bold text-lg ${
                  m.val > m.thresh * 1.8
                    ? "text-red-400"
                    : m.val > m.thresh
                    ? "text-amber-400"
                    : "text-emerald-400"
                }`}
              >
                {m.val}°
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-center gap-3">
        {(camState === "previewing" || camState === "loading-model") && (
          <button
            onClick={handleStartRecording}
            disabled={camState !== "previewing"}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition-colors"
          >
            <Circle className="w-4 h-4 fill-white" />
            Start Recording
          </button>
        )}
        {camState === "recording" && (
          <button
            onClick={handleStopRecording}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-foreground hover:opacity-80 text-background font-semibold transition-colors"
          >
            <Square className="w-4 h-4 fill-background" />
            Stop &amp; Analyze
          </button>
        )}
      </div>

      {camState === "previewing" && (
        <p className="text-center text-xs text-muted-foreground">
          Get into position, then press <span className="text-foreground font-medium">Start Recording</span>. Dance, then press <span className="text-foreground font-medium">Stop &amp; Analyze</span> to generate your report.
        </p>
      )}
    </div>
  );
}
