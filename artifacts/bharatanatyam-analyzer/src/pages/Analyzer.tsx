import { useState, useRef, useCallback, useEffect } from "react";
import { VideoUpload } from "../components/VideoUpload";
import { SkeletonCanvas } from "../components/SkeletonCanvas";
import { ReportCard } from "../components/ReportCard";
import { usePoseEstimation } from "../hooks/usePoseEstimation";
import type { ProcessingStatus, BiomechanicalReport, FrameResult } from "../lib/poseTypes";
import { Activity, ChevronLeft, Play, Pause } from "lucide-react";

const SAFE_THRESHOLDS = {
  kneeValgus: 10,
  hipAnkle: 15,
  spine: 10,
};

type Tab = "overlay" | "report";

export function Analyzer() {
  const [status, setStatus] = useState<ProcessingStatus>({ stage: "idle" });
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [report, setReport] = useState<BiomechanicalReport | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("overlay");
  const [currentFrame, setCurrentFrame] = useState<FrameResult | null>(null);
  const [scrubTime, setScrubTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [canvasDims, setCanvasDims] = useState({ width: 640, height: 360 });
  const animFrameRef = useRef<number>(0);

  const { processVideo, abort } = usePoseEstimation({
    onProgress: (done, total) => {
      setStatus({ stage: "processing", progress: done, framesTotal: total });
    },
    onComplete: (r) => {
      setReport(r);
      setStatus({ stage: "done", report: r });
      setActiveTab("report");
    },
    onError: (msg) => {
      setStatus({ stage: "error", message: msg });
    },
  });

  const handleVideoReady = useCallback(
    (videoEl: HTMLVideoElement, file: File) => {
      videoElRef.current = videoEl;
      setVideoFile(file);
      setReport(null);
      setCurrentFrame(null);
      setScrubTime(0);
      setStatus({ stage: "idle" });

      videoEl.onloadeddata = () => {
        const vw = videoEl.videoWidth || 640;
        const vh = videoEl.videoHeight || 360;
        const maxW = canvasContainerRef.current?.clientWidth ?? 640;
        const scale = Math.min(1, maxW / vw);
        setCanvasDims({ width: Math.round(vw * scale), height: Math.round(vh * scale) });
      };
    },
    []
  );

  const handleAnalyze = useCallback(async () => {
    const videoEl = videoElRef.current;
    if (!videoEl) return;
    setStatus({ stage: "initializing" });
    setReport(null);
    setCurrentFrame(null);
    await processVideo(videoEl);
  }, [processVideo]);

  const handleScrub = useCallback(
    (t: number) => {
      if (!report) return;
      setScrubTime(t);
      const closest = report.frames.reduce((best, f) =>
        Math.abs(f.timeSeconds - t) < Math.abs(best.timeSeconds - t) ? f : best
      );
      setCurrentFrame(closest);

      const videoEl = videoElRef.current;
      if (videoEl) videoEl.currentTime = t;
    },
    [report]
  );

  useEffect(() => {
    if (!isPlaying || !report) return;

    const tick = () => {
      const videoEl = videoElRef.current;
      if (!videoEl) return;
      const t = videoEl.currentTime;
      if (t >= report.durationSeconds) {
        setIsPlaying(false);
        return;
      }
      setScrubTime(t);
      const closest = report.frames.reduce((best, f) =>
        Math.abs(f.timeSeconds - t) < Math.abs(best.timeSeconds - t) ? f : best
      );
      setCurrentFrame(closest);
      animFrameRef.current = requestAnimationFrame(tick);
    };

    const videoEl = videoElRef.current;
    if (videoEl) {
      videoEl.play().catch(() => {});
    }
    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      if (videoEl) videoEl.pause();
    };
  }, [isPlaying, report]);

  const isDone = status.stage === "done";
  const isProcessing = status.stage === "processing" || status.stage === "initializing";

  const progressPct =
    status.stage === "processing"
      ? Math.round((status.progress / status.framesTotal) * 100)
      : 0;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card/60 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-primary/15">
              <Activity className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground leading-tight">
                Bharatanatyam Analyzer
              </h1>
              <p className="text-xs text-muted-foreground leading-tight">
                Biomechanical Risk Assessment
              </p>
            </div>
          </div>

          {isDone && (
            <button
              onClick={() => {
                abort();
                setStatus({ stage: "idle" });
                setReport(null);
                setVideoFile(null);
                setCurrentFrame(null);
                videoElRef.current = null;
              }}
              className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              New Analysis
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-8">
        {status.stage === "idle" && (
          <div className="flex flex-col items-center gap-8">
            <div className="text-center max-w-xl">
              <h2 className="text-3xl font-bold text-foreground mb-3">
                Upload a Dance Video
              </h2>
              <p className="text-muted-foreground">
                Program runs entirely in your browser — no data is uploaded to any server. Works best with a clip shot from the front or side.
              </p>
            </div>

            <VideoUpload onVideoReady={handleVideoReady} />

            {videoFile && (
              <button
                onClick={handleAnalyze}
                className="px-8 py-3 rounded-xl bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity shadow-lg"
              >
                Analyze Video
              </button>
            )}
          </div>
        )}

        {status.stage === "initializing" && (
          <div className="flex flex-col items-center gap-6 py-16">
            <div className="w-12 h-12 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <div className="text-center">
              <p className="font-semibold text-foreground">Loading MediaPipe Pose</p>
              <p className="text-sm text-muted-foreground mt-1">Downloading model weights (~25 MB)…</p>
            </div>
          </div>
        )}

        {status.stage === "processing" && (
          <div className="flex flex-col items-center gap-6 py-16">
            <div className="w-full max-w-sm">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-foreground font-medium">Extracting pose landmarks</span>
                <span className="font-mono text-primary">{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Frame {status.progress} of {status.framesTotal}
              </p>
            </div>
            <button
              onClick={() => { abort(); setStatus({ stage: "idle" }); }}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
            >
              Cancel
            </button>
          </div>
        )}

        {status.stage === "error" && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="p-4 rounded-full bg-red-500/10">
              <Activity className="w-8 h-8 text-red-400" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Analysis Failed</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">{status.message}</p>
            </div>
            <button
              onClick={() => setStatus({ stage: "idle" })}
              className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm hover:bg-muted transition-colors"
            >
              Try Again
            </button>
          </div>
        )}

        {isDone && report && (
          <div className="flex flex-col gap-6">
            <div className="flex gap-1 p-1 rounded-xl bg-muted w-fit">
              {(["overlay", "report"] as Tab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    activeTab === tab
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab === "overlay" ? "Skeleton Overlay" : "Risk Report"}
                </button>
              ))}
            </div>

            {activeTab === "overlay" && (
              <div className="flex flex-col gap-4">
                <div
                  ref={canvasContainerRef}
                  className="rounded-xl overflow-hidden bg-card border border-border"
                  style={{ minHeight: canvasDims.height }}
                >
                  <SkeletonCanvas
                    frame={currentFrame ?? report.frames[0] ?? null}
                    videoEl={videoElRef.current}
                    width={canvasDims.width}
                    height={canvasDims.height}
                    safeThresholds={SAFE_THRESHOLDS}
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setIsPlaying((p) => !p)}
                      className="p-2 rounded-lg bg-secondary border border-border hover:bg-muted transition-colors"
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 text-foreground" />
                      ) : (
                        <Play className="w-4 h-4 text-foreground" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={report.durationSeconds}
                      step={0.05}
                      value={scrubTime}
                      onChange={(e) => {
                        setIsPlaying(false);
                        handleScrub(parseFloat(e.target.value));
                      }}
                      className="flex-1 accent-primary"
                    />
                    <span className="font-mono text-xs text-muted-foreground w-12 text-right">
                      {scrubTime.toFixed(2)}s
                    </span>
                  </div>

                  {currentFrame && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { label: "L. Knee Valgus", val: currentFrame.angles.leftKneeValgus, thresh: 10 },
                        { label: "R. Knee Valgus", val: currentFrame.angles.rightKneeValgus, thresh: 10 },
                        { label: "Hip–Ankle Dev.", val: currentFrame.angles.hipToAnkleDeviation, thresh: 15 },
                        { label: "Spine Tilt", val: currentFrame.angles.spineTilt, thresh: 10 },
                      ].map((m) => (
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
                </div>
              </div>
            )}

            {activeTab === "report" && (
              <ReportCard
                report={report}
                onSeekTo={(t) => {
                  setIsPlaying(false);
                  handleScrub(t);
                  setActiveTab("overlay");
                }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
