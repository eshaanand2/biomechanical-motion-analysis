import { useRef, useState, useCallback } from "react";
import { Upload, Film } from "lucide-react";

interface VideoUploadProps {
  onVideoReady: (videoEl: HTMLVideoElement, file: File) => void;
}

export function VideoUpload({ onVideoReady }: VideoUploadProps) {
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(document.createElement("video"));

  const loadFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("video/")) {
        alert("Please upload a video file.");
        return;
      }
      setFileName(file.name);
      const url = URL.createObjectURL(file);
      const video = videoRef.current;
      video.preload = "auto";
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = "anonymous";
      video.src = url;
      video.onloadedmetadata = () => {
        onVideoReady(video, file);
      };
      video.load();
    },
    [onVideoReady]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) loadFile(file);
    },
    [loadFile]
  );

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) loadFile(file);
    },
    [loadFile]
  );

  return (
    <div className="w-full max-w-xl mx-auto">
      <div
        className={`
          relative border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-200
          ${
            dragOver
              ? "border-primary bg-accent/30 scale-[1.01]"
              : "border-border hover:border-primary/50 hover:bg-muted/40"
          }
        `}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={onFileChange}
        />

        <div className="flex flex-col items-center gap-4">
          <div className={`p-4 rounded-full transition-colors ${dragOver ? "bg-primary/20" : "bg-muted"}`}>
            {fileName ? (
              <Film className="w-8 h-8 text-primary" />
            ) : (
              <Upload className="w-8 h-8 text-muted-foreground" />
            )}
          </div>

          {fileName ? (
            <div>
              <p className="font-medium text-foreground truncate max-w-xs">{fileName}</p>
              <p className="text-sm text-muted-foreground mt-1">Click to choose a different file</p>
            </div>
          ) : (
            <div>
              <p className="font-semibold text-foreground">Drop a video here</p>
              <p className="text-sm text-muted-foreground mt-1">
                or click to browse — MP4, MOV, WebM (5–15 seconds recommended)
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 justify-center">
        {["Aramandi", "Nataraja", "Bharatamuni", "Alaripu"].map((pose) => (
          <span
            key={pose}
            className="px-2.5 py-1 text-xs rounded-full bg-muted text-muted-foreground border border-border"
          >
            {pose}
          </span>
        ))}
        <span className="px-2.5 py-1 text-xs rounded-full bg-muted text-muted-foreground border border-border">
          + more
        </span>
      </div>
    </div>
  );
}
