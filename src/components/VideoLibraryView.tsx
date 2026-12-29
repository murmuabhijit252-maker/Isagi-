import { useEffect, useState } from "react";
import { Download, Play, Trash2, Video, X } from "lucide-react";
import type { SavedVideoRecord } from "../types/studio";
import { CHARACTER_OPTIONS, formatBytes, formatDuration } from "../types/studio";

interface VideoLibraryViewProps {
  videos: SavedVideoRecord[];
  onClose: () => void;
  onDelete: (id: string) => void;
}

function characterLabel(id: string): string {
  return CHARACTER_OPTIONS.find((c) => c.id === id)?.label || id;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function downloadVideo(record: SavedVideoRecord) {
  const url = URL.createObjectURL(record.blob);
  const a = document.createElement("a");
  const safeName = record.title.replace(/[^a-z0-9-_]+/gi, "_").replace(/^_+|_+$/g, "") || "voice3d_video";
  a.href = url;
  a.download = `${safeName}.${record.extension}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function VideoLibraryView({ videos, onClose, onDelete }: VideoLibraryViewProps) {
  const [previewRecord, setPreviewRecord] = useState<SavedVideoRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewRecord) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(previewRecord.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [previewRecord]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previewRecord) setPreviewRecord(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, previewRecord]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080817]/95 pt-20 pb-8 px-6 md:px-12 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1120px]">
        <div className="flex items-end justify-between border-b border-white/10 pb-5 mb-8">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-2xl md:text-3xl font-semibold tracking-tight text-white">
              My Videos
            </h1>
            <p className="mt-1 text-sm text-[#A5A9C4]">
              {videos.length === 0
                ? "Exported 3D voice animations are saved locally in your browser."
                : `${videos.length} saved ${videos.length === 1 ? "render" : "renders"} stored locally`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#E4E7F5] border border-white/15 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            Back to Studio
          </button>
        </div>

        {videos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#100B2E]/55 px-6 py-20 text-center">
            <Video className="h-9 w-9 text-[#22D3EE] mb-4" strokeWidth={1.6} />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-medium text-white">
              No exported videos yet
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#A5A9C4] leading-relaxed">
              Upload or record your voice in the studio, pick a 3D character, and export your first animated video.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 px-5 py-2.5 text-sm font-semibold text-[#06111B] bg-[#22D3EE] rounded-lg hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
            >
              Open Studio
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos.map((record) => (
              <article
                key={record.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#100B2E]/75 transition-colors hover:border-white/25"
              >
                <button
                  type="button"
                  onClick={() => setPreviewRecord(record)}
                  className="relative aspect-video w-full overflow-hidden bg-[#0A081C] text-left"
                  aria-label={`Play ${record.title}`}
                >
                  {record.thumbnailDataUrl ? (
                    <img
                      src={record.thumbnailDataUrl}
                      alt={record.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#140F35]">
                      <Video className="h-8 w-8 text-[#22D3EE]/70" />
                    </div>
                  )}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#22D3EE] text-[#06111B]">
                      <Play className="h-5 w-5 fill-current ml-0.5" />
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-[family-name:var(--font-display)] text-base font-medium text-white truncate">
                    {record.title}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A5A9C4] tabular-nums">
                    <span>{characterLabel(record.character)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(record.duration)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{record.extension.toUpperCase()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(record.sizeBytes)}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#7D82A3]">{formatDate(record.createdAt)}</p>

                  <div className="mt-4 flex items-center gap-2 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => downloadVideo(record)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#22D3EE] px-3 py-2 text-xs font-semibold text-[#06111B] hover:bg-[#67E8F9] transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(record.id)}
                      className="flex items-center justify-center rounded-lg border border-white/15 p-2 text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-300 transition-colors"
                      aria-label={`Delete ${record.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {previewRecord && previewUrl && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4 md:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={previewRecord.title}
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="w-full max-w-4xl overflow-hidden rounded-xl border border-white/15 bg-[#0E0A26]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-white truncate">
                  {previewRecord.title}
                </h2>
                <p className="text-xs text-[#A5A9C4] tabular-nums">
                  {characterLabel(previewRecord.character)} · {formatDuration(previewRecord.duration)} ·{" "}
                  {previewRecord.resolution} · {previewRecord.extension.toUpperCase()}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadVideo(previewRecord)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#22D3EE] px-3.5 py-2 text-xs font-semibold text-[#06111B] hover:bg-[#67E8F9] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRecord(null)}
                  className="rounded-lg p-2 text-[#CBD5E1] hover:bg-white/10 hover:text-white transition-colors"
                  aria-label="Close video preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="bg-black">
              <video
                src={previewUrl}
                controls
                autoPlay
                playsInline
                className="aspect-video w-full max-h-[68vh]"
              />
            </div>

            {previewRecord.transcript && (
              <div className="border-t border-white/10 px-5 py-3 text-sm text-[#D1D5EB]">
                {previewRecord.transcript}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
