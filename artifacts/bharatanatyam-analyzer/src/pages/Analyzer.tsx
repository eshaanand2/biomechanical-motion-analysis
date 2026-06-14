import { useState, useRef, useCallback, useEffect } from "react";
import { VideoUpload } from "../components/VideoUpload";
import { SkeletonCanvas } from "../components/SkeletonCanvas";
import { ReportCard } from "../components/ReportCard";
import { LiveCamera } from "../components/LiveCamera";
import { usePoseEstimation } from "../hooks/usePoseEstimation";
import type { ProcessingStatus, BiomechanicalReport, FrameResult } from "../lib/poseTypes";
import { Activity, ChevronLeft, Play, Pause, Upload, Camera, Scan, FileBarChart2 } from "lucide-react";

const SAFE_THRESHOLDS = { kneeValgus: 10, hipAnkle: 15, spine: 10 };

function calcCanvasDims(vw: number, vh: number) {
  const isMobile = window.innerWidth < 640;
  const maxH = Math.max(180, Math.min(480, window.innerHeight - 225));
  const maxW = isMobile
    ? Math.max(220, window.innerWidth - 32)
    : Math.max(260, Math.min(520, Math.round(window.innerWidth * 0.37)));
  const scale = Math.min(1, maxW / vw, maxH / vh);
  return { width: Math.round(vw * scale), height: Math.round(vh * scale) };
}

type Tab = "overlay" | "report";
type InputMode = null | "upload" | "live";

export function Analyzer() {
  const [inputMode, setInputMode] = useState<InputMode>(null);
  const [status, setStatus] = useState<ProcessingStatus>({ stage: "idle" });
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [report, setReport] = useState<BiomechanicalReport | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("overlay");
  const [currentFrame, setCurrentFrame] = useState<FrameResult | null>(null);
  const [scrubTime, setScrubTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<string | null>(null);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [canvasDims, setCanvasDims] = useState({ width: 640, height: 360 });
  const animFrameRef = useRef<number>(0);

  const { processVideo, abort } = usePoseEstimation({
    onProgress: (done, total) => setStatus({ stage: "processing", progress: done, framesTotal: total }),
    onComplete: (r) => {
      setReport(r);
      setStatus({ stage: "done", report: r });
      setActiveTab("report");
    },
    onError: (msg) => setStatus({ stage: "error", message: msg }),
  });

  const handleReset = useCallback(() => {
    abort();
    setInputMode(null);
    setStatus({ stage: "idle" });
    setReport(null);
    setVideoFile(null);
    setCurrentFrame(null);
    setScrubTime(0);
    setIsPlaying(false);
    setSelectedMetric(null);
    const vid = videoElRef.current;
    if (vid && vid.src.startsWith("blob:")) URL.revokeObjectURL(vid.src);
    videoElRef.current = null;
  }, [abort]);

  const handleBack = useCallback(() => {
    if (status.stage === "done") {
      // From results → back to the input step (keep mode active)
      abort();
      setReport(null);
      setCurrentFrame(null);
      setScrubTime(0);
      setIsPlaying(false);
      setSelectedMetric(null);
      setStatus({ stage: "idle" });
      if (inputMode === "live") {
        const vid = videoElRef.current;
        if (vid && vid.src.startsWith("blob:")) URL.revokeObjectURL(vid.src);
        videoElRef.current = null;
      }
    } else {
      // From input step → back to mode selection
      handleReset();
    }
  }, [status.stage, inputMode, abort, handleReset]);

  const handleVideoReady = useCallback((videoEl: HTMLVideoElement, file: File) => {
    videoElRef.current = videoEl;
    setVideoFile(file);
    setReport(null);
    setCurrentFrame(null);
    setScrubTime(0);
    setStatus({ stage: "idle" });
    videoEl.onloadeddata = () => {
      setCanvasDims(calcCanvasDims(videoEl.videoWidth || 640, videoEl.videoHeight || 360));
    };
  }, []);

  const handleAnalyze = useCallback(async () => {
    const videoEl = videoElRef.current;
    if (!videoEl) return;
    setStatus({ stage: "initializing" });
    setReport(null);
    setCurrentFrame(null);
    await processVideo(videoEl);
  }, [processVideo]);

  const handleScrub = useCallback((t: number) => {
    if (!report) return;
    setScrubTime(t);
    const closest = report.frames.reduce((best, f) =>
      Math.abs(f.timeSeconds - t) < Math.abs(best.timeSeconds - t) ? f : best
    );
    setCurrentFrame(closest);
    if (videoElRef.current) videoElRef.current.currentTime = t;
  }, [report]);

  // Recalculate canvas dims whenever overlay tab is active (catches already-analysed videos)
  useEffect(() => {
    if (activeTab !== "overlay" || !videoElRef.current) return;
    const videoEl = videoElRef.current;
    setCanvasDims(calcCanvasDims(videoEl.videoWidth || 640, videoEl.videoHeight || 360));
  }, [activeTab]);

  useEffect(() => {
    if (!isPlaying || !report) return;
    const tick = () => {
      const videoEl = videoElRef.current;
      if (!videoEl) return;
      const t = videoEl.currentTime;
      if (t >= report.durationSeconds) { setIsPlaying(false); return; }
      setScrubTime(t);
      const closest = report.frames.reduce((best, f) =>
        Math.abs(f.timeSeconds - t) < Math.abs(best.timeSeconds - t) ? f : best
      );
      setCurrentFrame(closest);
      animFrameRef.current = requestAnimationFrame(tick);
    };
    const videoEl = videoElRef.current;
    if (videoEl) videoEl.play().catch(() => {});
    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      if (videoEl) videoEl.pause();
    };
  }, [isPlaying, report]);

  const handleLiveReport = useCallback((r: BiomechanicalReport, vw: number, vh: number, videoUrl: string) => {
    setReport(r);
    setStatus({ stage: "done", report: r });
    setActiveTab("overlay");
    setCanvasDims(calcCanvasDims(vw, vh));

    if (videoUrl) {
      const vid = document.createElement("video");
      vid.src = videoUrl;
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = "auto";
      videoElRef.current = vid;
    }
  }, []);

  const handleLiveError = useCallback((msg: string) => {
    setStatus({ stage: "error", message: msg });
  }, []);

  const isDone = status.stage === "done";
  const isProcessing = status.stage === "processing" || status.stage === "initializing";
  const progressPct = status.stage === "processing"
    ? Math.round((status.progress / status.framesTotal) * 100) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="site-header border-b sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-primary/15">
              <Activity className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xs text-muted-foreground leading-tight">Biomechanical Risk Assessment</p>
          </div>
          {(isDone || inputMode !== null) && (
            <button
              onClick={handleBack}
              className="ml-auto flex items-center gap-1.5 text-xs text-white font-medium bg-[hsl(190_62%_35%)] hover:bg-[hsl(190_62%_28%)] transition-colors px-3 py-1.5 rounded"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10">

        {/* Mode selection */}
        {inputMode === null && !isDone && (
          <div className="flex flex-col items-center gap-8">
            <div className="text-center max-w-xl">
              <h2 className="text-5xl font-normal text-foreground mb-3">Choose Input Mode</h2>
              <p className="text-muted-foreground">
                Program runs entirely in your browser — no data is uploaded to any server.
                Works best with a view of the full body from the front or side.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-xl">
              <button
                onClick={() => setInputMode("upload")}
                className="group flex flex-col items-center gap-4 p-8 rounded-2xl border-2 border-border hover:border-primary/50 bg-card hover:bg-muted/40 transition-all text-left"
              >
                <div className="p-4 rounded-xl bg-muted group-hover:bg-primary/10 transition-colors">
                  <Upload className="w-7 h-7 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-center">Upload Recording</p>
                  <p className="text-sm text-muted-foreground mt-1 text-center">
                    Analyze a pre-recorded video at your own pace
                  </p>
                </div>
              </button>

              <button
                onClick={() => setInputMode("live")}
                className="group flex flex-col items-center gap-4 p-8 rounded-2xl border-2 border-border hover:border-primary/50 bg-card hover:bg-muted/40 transition-all text-left"
              >
                <div className="p-4 rounded-xl bg-muted group-hover:bg-primary/10 transition-colors">
                  <Camera className="w-7 h-7 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-center">Live Camera</p>
                  <p className="text-sm text-muted-foreground mt-1 text-center">
                    Use your webcam to analyze movement in real time
                  </p>
                </div>
              </button>
            </div>

            {/* How it works */}
            <div className="w-full max-w-2xl mt-4">
              <p className="text-center text-xs uppercase tracking-widest text-muted-foreground mb-6 font-sans">How it works</p>
              <div className="relative flex items-start justify-between gap-2">
                {/* connecting line */}
                <div className="absolute top-6 left-[calc(16.67%)] right-[calc(16.67%)] h-px border-t-2 border-dashed border-border" />

                {[
                  {
                    icon: <Upload className="w-5 h-5" />,
                    step: "1",
                    label: "Choose input",
                    desc: "Upload a recording or open your webcam",
                  },
                  {
                    icon: <Scan className="w-5 h-5" />,
                    step: "2",
                    label: "Pose analysis",
                    desc: "MediaPipe traces 33 joint landmarks per frame",
                  },
                  {
                    icon: <FileBarChart2 className="w-5 h-5" />,
                    step: "3",
                    label: "Risk report",
                    desc: "Review angles, risk flags, and timestamps",
                  },
                ].map(({ icon, step, label, desc }) => (
                  <div key={step} className="relative flex flex-col items-center gap-3 flex-1 px-2 text-center z-10">
                    <div className="w-12 h-12 rounded-full bg-card border-2 border-border flex items-center justify-center text-primary shadow-sm">
                      {icon}
                    </div>
                    <div>
                      <p className="text-[10px] font-sans uppercase tracking-wider text-muted-foreground mb-0.5">Step {step}</p>
                      <p className="font-semibold text-foreground text-sm">{label}</p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Upload mode — idle state */}
        {inputMode === "upload" && status.stage === "idle" && (
          <div className="flex flex-col items-center gap-8">
            <div className="text-center max-w-xl">
              <h2 className="text-3xl font-normal text-foreground mb-3">Upload a Dance Video</h2>
              <p className="text-muted-foreground">
                Program runs entirely in your browser — no data is uploaded to any server.
                Works best with a clip shot from the front or side.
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

        {/* Live camera mode */}
        {inputMode === "live" && !isDone && status.stage !== "error" && (
          <div className="flex flex-col items-center gap-6">
            <div className="text-center max-w-lg">
              <h2 className="text-2xl font-normal text-foreground mb-2">Live Camera Analysis</h2>
              <p className="text-sm text-muted-foreground">
                Stand so your full body is visible. Hit <span className="text-foreground font-medium">Start Recording</span> when ready to dance.
              </p>
            </div>
            <LiveCamera onReport={handleLiveReport} onError={handleLiveError} />
          </div>
        )}

        {/* Initializing */}
        {status.stage === "initializing" && (
          <div className="flex flex-col items-center gap-6 py-16">
            <div className="w-12 h-12 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <div className="text-center">
              <p className="font-semibold text-foreground">Loading MediaPipe Pose</p>
              <p className="text-sm text-muted-foreground mt-1">Downloading model weights (~25 MB)…</p>
            </div>
          </div>
        )}

        {/* Processing */}
        {status.stage === "processing" && (
          <div className="flex flex-col items-center gap-6 py-16">
            <div className="w-full max-w-sm">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-foreground font-medium">Extracting pose landmarks</span>
                <span className="font-mono text-primary">{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-primary transition-all duration-150" style={{ width: `${progressPct}%` }} />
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

        {/* Error */}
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
              onClick={handleReset}
              className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm hover:bg-muted transition-colors"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Done */}
        {isDone && report && (
          <div className="flex flex-col gap-6">
            {/* Tab bar */}
            <div className="flex gap-1 p-1 rounded-xl bg-muted w-fit">
                {(["overlay", "report"] as Tab[]).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      activeTab === tab ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab === "overlay" ? "Skeleton Overlay" : "Risk Report"}
                  </button>
                ))}
            </div>

            {/* Skeleton overlay */}
            {activeTab === "overlay" && (
              <div className="flex flex-col lg:flex-row gap-4 items-start">
                {/* Left: video canvas + scrub controls */}
                <div className="w-full lg:w-auto lg:shrink-0 flex flex-col gap-3" ref={canvasContainerRef}>
                  <div className="rounded-xl overflow-hidden border border-border w-full lg:w-fit">
                    <SkeletonCanvas
                      frame={currentFrame ?? report.frames[0] ?? null}
                      videoEl={videoElRef.current}
                      width={canvasDims.width}
                      height={canvasDims.height}
                      safeThresholds={SAFE_THRESHOLDS}
                      highlightMetric={selectedMetric}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setIsPlaying((p) => !p)}
                      className="p-2 rounded-lg bg-secondary border border-border hover:bg-muted transition-colors"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 text-foreground" /> : <Play className="w-4 h-4 text-foreground" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={report.durationSeconds}
                      step={0.05}
                      value={scrubTime}
                      onChange={(e) => { setIsPlaying(false); handleScrub(parseFloat(e.target.value)); }}
                      className="flex-1 min-w-0 accent-primary"
                    />
                    <span className="font-mono text-xs text-muted-foreground w-12 text-right">{scrubTime.toFixed(2)}s</span>
                  </div>
                </div>

                {/* Right: live per-frame metric cards — 2×2 grid filling remaining space */}
                {currentFrame && (
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <p className="text-xs uppercase tracking-widest text-muted-foreground font-sans">Live Metrics</p>
                    <div className="grid grid-cols-2 gap-3 flex-1">
                      {[
                        { key: "leftKneeValgus",      label: "L. Knee Valgus", desc: "Inward knee drift when bending deep",       val: currentFrame.angles.leftKneeValgus,       thresh: 10, safe: "Safe < 10°" },
                        { key: "rightKneeValgus",     label: "R. Knee Valgus", desc: "Inward knee drift when bending deep",       val: currentFrame.angles.rightKneeValgus,      thresh: 10, safe: "Safe < 10°" },
                        { key: "hipToAnkleDeviation", label: "Hip–Ankle Dev.", desc: "Weight distribution between both feet",     val: currentFrame.angles.hipToAnkleDeviation,  thresh: 15, safe: "Safe < 15°" },
                        { key: "spineTilt",           label: "Spine Tilt",     desc: "Upper body sideways tilt during movement", val: currentFrame.angles.spineTilt,            thresh: 10, safe: "Safe < 10°" },
                      ].map((m) => {
                        const isOver = m.val > m.thresh;
                        const isDanger = m.val > m.thresh * 1.8;
                        const overBy = Math.max(0, m.val - m.thresh).toFixed(1);
                        const isSelected = selectedMetric === m.key;
                        return (
                          <button
                            key={m.key}
                            onClick={() => setSelectedMetric(prev => prev === m.key ? null : m.key)}
                            className={`rounded-xl border flex flex-col items-center justify-between p-3 sm:p-5 text-center h-full transition-all cursor-pointer ${
                              isSelected
                                ? "ring-2 ring-[hsl(190_62%_35%)] ring-offset-1 border-[hsl(190_62%_35%)] bg-[hsl(190_62%_35%)]/10"
                                : isDanger ? "bg-red-500/8 border-red-500/20 hover:bg-red-500/12"
                                : isOver ? "bg-amber-500/8 border-amber-500/20 hover:bg-amber-500/12"
                                : "bg-emerald-500/8 border-emerald-500/20 hover:bg-emerald-500/12"
                            }`}
                          >
                            <div className="flex flex-col gap-0.5 sm:gap-1">
                              <p className="text-sm sm:text-base font-semibold text-foreground leading-tight">{m.label}</p>
                              <p className="text-xs text-muted-foreground leading-snug hidden sm:block">{m.desc}</p>
                            </div>
                            <p className={`font-mono font-bold text-3xl sm:text-4xl tabular-nums ${
                              isDanger ? "text-red-400" : isOver ? "text-amber-400" : "text-emerald-400"
                            }`}>{m.val}°</p>
                            <div className="flex flex-col gap-0.5">
                              <p className="text-xs text-muted-foreground">{m.safe}</p>
                              {isOver
                                ? <p className={`text-xs font-medium ${isDanger ? "text-red-400" : "text-amber-400"}`}>+{overBy}° over</p>
                                : <p className="text-xs font-medium text-emerald-500">Safe ✓</p>
                              }
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Report — tab-gated for both modes */}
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
