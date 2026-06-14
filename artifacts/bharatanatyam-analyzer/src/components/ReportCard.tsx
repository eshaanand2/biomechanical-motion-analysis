import { useRef } from "react";
import type { BiomechanicalReport, MetricSummary } from "../lib/poseTypes";
import { CheckCircle, AlertTriangle, XCircle, Download, Printer } from "lucide-react";

interface ReportCardProps {
  report: BiomechanicalReport;
  onSeekTo?: (t: number) => void;
}

function RiskBadge({ risk }: { risk: MetricSummary["risk"] }) {
  if (risk === "safe") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <CheckCircle className="w-3 h-3" />
        Safe
      </span>
    );
  }
  if (risk === "warning") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
        <AlertTriangle className="w-3 h-3" />
        Caution
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
      <XCircle className="w-3 h-3" />
      High Risk
    </span>
  );
}

function MetricBar({ metric }: { metric: MetricSummary }) {
  const clampedPct = Math.min((metric.max / (metric.warningMax * 1.5)) * 100, 100);
  const safePct = (metric.safeMax / (metric.warningMax * 1.5)) * 100;
  const warnPct = (metric.warningMax / (metric.warningMax * 1.5)) * 100;

  return (
    <div className="relative h-2 rounded-full bg-muted overflow-hidden">
      <div
        className="absolute left-0 top-0 h-full rounded-full transition-all"
        style={{
          width: `${clampedPct}%`,
          background:
            metric.risk === "safe"
              ? "hsl(148 42% 30%)"
              : metric.risk === "warning"
              ? "hsl(40 70% 40%)"
              : "hsl(14 62% 44%)",
        }}
      />
      <div
        className="absolute top-0 h-full w-0.5 bg-emerald-400/60"
        style={{ left: `${safePct}%` }}
      />
      <div
        className="absolute top-0 h-full w-0.5 bg-amber-400/60"
        style={{ left: `${warnPct}%` }}
      />
    </div>
  );
}

function MetricCard({ metric, onSeekTo }: { metric: MetricSummary; onSeekTo?: (t: number) => void }) {
  const overBy = Math.max(0, metric.max - metric.safeMax);

  return (
    <div
      className={`
        p-4 rounded-xl border print-break-inside
        ${
          metric.risk === "safe"
            ? "bg-emerald-500/5 border-emerald-500/15"
            : metric.risk === "warning"
            ? "bg-amber-500/5 border-amber-500/15"
            : "bg-red-500/5 border-red-500/15"
        }
      `}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-normal text-foreground text-xl font-serif">{metric.label}</h3>
          <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed max-w-xs">
            {metric.description}
          </p>
        </div>
        <RiskBadge risk={metric.risk} />
      </div>

      <MetricBar metric={metric} />

      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-bold font-mono ${
                metric.risk === "safe"
                  ? "text-emerald-400"
                  : metric.risk === "warning"
                  ? "text-amber-400"
                  : "text-red-400"
              }`}
            >
              {metric.max}{metric.unit}
            </span>
            <span className="text-xs text-muted-foreground">peak</span>
          </div>
          {overBy > 0 && (
            <p className="text-xs text-muted-foreground">
              {overBy.toFixed(1)}{metric.unit} outside safe range ({metric.safeMax}{metric.unit})
            </p>
          )}
          {overBy === 0 && (
            <p className="text-xs text-muted-foreground">
              Within safe range (&lt;{metric.safeMax}{metric.unit})
            </p>
          )}
        </div>

        <div className="text-right text-xs text-muted-foreground space-y-0.5">
          <div>avg <span className="font-mono text-foreground">{metric.avg}{metric.unit}</span></div>
          <div>min <span className="font-mono text-foreground">{metric.min}{metric.unit}</span></div>
          <div>peak at <span className="font-mono text-foreground">{metric.peakFrame}s</span></div>
        </div>
      </div>

      {metric.riskEvents.length > 0 && (
        <div className="mt-3 pt-3 border-t border-current/10">
          <p className="text-xs text-muted-foreground mb-2">
            {metric.riskEvents.length} risky moment{metric.riskEvents.length > 1 ? "s" : ""} detected
            {onSeekTo ? " — click to jump" : ""}:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {metric.riskEvents.map((ev) => (
              <button
                key={ev.timeSeconds}
                onClick={() => onSeekTo?.(ev.timeSeconds)}
                className={`
                  inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-xs font-medium transition-colors
                  ${
                    metric.risk === "danger"
                      ? "bg-red-500/12 text-red-400 border border-red-500/20 hover:bg-red-500/20"
                      : "bg-amber-500/12 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20"
                  }
                  ${onSeekTo ? "cursor-pointer" : "cursor-default"}
                `}
              >
                {ev.timeSeconds}s
                <span className="opacity-60">·</span>
                <span>{ev.angle}{metric.unit}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function overallRisk(metrics: MetricSummary[]): "safe" | "warning" | "danger" {
  if (metrics.some((m) => m.risk === "danger")) return "danger";
  if (metrics.some((m) => m.risk === "warning")) return "warning";
  return "safe";
}

export function ReportCard({ report, onSeekTo }: ReportCardProps) {
  const reportRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const el = reportRef.current;
    if (!el) return;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>Bharatanatyam Biomechanical Report</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #fff; color: #111; padding: 32px; }
    h1 { font-size: 20px; font-weight: 700; margin-bottom: 4px; }
    .meta { font-size: 12px; color: #666; margin-bottom: 24px; }
    .metric { border: 1px solid #ddd; border-radius: 8px; padding: 16px; margin-bottom: 12px; page-break-inside: avoid; }
    .metric-label { font-weight: 600; font-size: 14px; }
    .metric-desc { font-size: 11px; color: #666; margin: 2px 0 8px; }
    .metric-row { display: flex; justify-content: space-between; font-size: 12px; }
    .safe { color: #16a34a; } .warning { color: #d97706; } .danger { color: #dc2626; }
    .peak { font-size: 20px; font-weight: 700; }
  </style>
</head>
<body>
  <h1>Biomechanical Risk Report</h1>
  <div class="meta">
    Analyzed ${report.framesAnalyzed} frames over ${report.durationSeconds}s &nbsp;|&nbsp; 
    Generated ${new Date().toLocaleString()}
  </div>
  ${report.metrics
    .map(
      (m) => `
  <div class="metric">
    <div class="metric-label">${m.label}</div>
    <div class="metric-desc">${m.description}</div>
    <div class="metric-row">
      <span>
        <span class="peak ${m.risk}">${m.max}${m.unit}</span> peak &nbsp;
        ${m.max > m.safeMax ? `<span class="${m.risk}">${(m.max - m.safeMax).toFixed(1)}${m.unit} outside safe range</span>` : "<span class='safe'>Within safe range</span>"}
      </span>
      <span style="text-align:right">avg ${m.avg}${m.unit} &nbsp; min ${m.min}${m.unit} &nbsp; safe &lt;${m.safeMax}${m.unit}</span>
    </div>
  </div>`
    )
    .join("")}
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "biomechanical-report.html";
    a.click();
    URL.revokeObjectURL(url);
  };

  const overall = overallRisk(report.metrics);
  const riskCount = {
    danger: report.metrics.filter((m) => m.risk === "danger").length,
    warning: report.metrics.filter((m) => m.risk === "warning").length,
    safe: report.metrics.filter((m) => m.risk === "safe").length,
  };

  return (
    <div className="w-full max-w-4xl mx-auto" ref={reportRef}>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-normal text-foreground font-serif">Biomechanical Risk Report</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {report.framesAnalyzed} frames &nbsp;·&nbsp; {report.durationSeconds}s duration
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border bg-secondary text-secondary-foreground hover:bg-muted transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border bg-secondary text-secondary-foreground hover:bg-muted transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      <div
        className={`mb-6 px-4 py-3 rounded-xl border flex items-center gap-3
          ${
            overall === "safe"
              ? "bg-emerald-500/8 border-emerald-500/20"
              : overall === "warning"
              ? "bg-amber-500/8 border-amber-500/20"
              : "bg-red-500/8 border-red-500/20"
          }
        `}
      >
        {overall === "safe" && <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />}
        {overall === "warning" && <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />}
        {overall === "danger" && <XCircle className="w-5 h-5 text-red-400 shrink-0" />}
        <div>
          <p className="text-sm font-semibold text-foreground">
            {overall === "safe"
              ? "All metrics within safe range"
              : overall === "warning"
              ? "Some metrics require attention"
              : "High-risk movement patterns detected"}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {riskCount.danger > 0 && `${riskCount.danger} high-risk · `}
            {riskCount.warning > 0 && `${riskCount.warning} caution · `}
            {riskCount.safe} safe
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {report.metrics.map((metric) => (
          <MetricCard key={metric.key} metric={metric} onSeekTo={onSeekTo} />
        ))}
      </div>

      <div className="mt-6 p-4 rounded-xl bg-muted/50 border border-border text-xs text-muted-foreground">
        <p className="font-medium text-foreground mb-1">Clinical Reference Thresholds</p>
        <p>
          Knee valgus: safe &lt;10°, caution 10–18°, high risk &gt;18° &nbsp;·&nbsp;
          Hip–ankle deviation: safe &lt;15°, caution 15–25°, high risk &gt;25° &nbsp;·&nbsp;
          Spine tilt: safe &lt;10°, caution 10–18°, high risk &gt;18°
        </p>
        <p className="mt-1">
          This tool is for research and educational use only. It is not a substitute for clinical evaluation by a qualified physiotherapist or sports medicine professional.
        </p>
      </div>
    </div>
  );
}
