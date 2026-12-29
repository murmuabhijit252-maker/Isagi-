import { useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Film,
  Loader2,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import type {
  CameraPresetId,
  CharacterId,
  LoadedVoice,
  StageThemeId,
  VoiceDirection,
} from "../types/studio";
import {
  CAMERA_OPTIONS,
  CHARACTER_OPTIONS,
  formatDuration,
  STAGE_THEMES,
} from "../types/studio";

export type DockTab = "scene" | "direction" | "export";

interface StudioDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;

  voice: LoadedVoice | null;
  isRecording: boolean;
  recordingSeconds: number;
  isPlaying: boolean;
  currentTime: number;
  onUploadFile: (file: File) => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onClearVoice: () => void;

  character: CharacterId;
  onCharacterChange: (id: CharacterId) => void;
  cameraPreset: CameraPresetId;
  onCameraPresetChange: (id: CameraPresetId) => void;
  theme: StageThemeId;
  onThemeChange: (id: StageThemeId) => void;

  direction: VoiceDirection | null;
  isAnalyzing: boolean;
  analyzeError: string | null;
  onAnalyzeVoice: () => void;
  showCaptions: boolean;
  onToggleCaptions: () => void;

  exportFormatLabel: string;
  resolution: "720p" | "1080p";
  onResolutionChange: (res: "720p" | "1080p") => void;
  burnCaptions: boolean;
  onToggleBurnCaptions: () => void;
  isExporting: boolean;
  exportProgress: number;
  exportError: string | null;
  onStartExport: () => void;
  onCancelExport: () => void;
}

const THEME_LIST = Object.values(STAGE_THEMES);

export function StudioDock(props: StudioDockProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);

  const progressRatio =
    props.voice && props.voice.duration > 0
      ? Math.min(1, props.currentTime / props.voice.duration)
      : 0;

  return (
    <div
      className={`fixed bottom-4 left-1/2 z-20 w-[min(920px,94vw)] -translate-x-1/2 transition-transform duration-200 ease-out ${
        props.collapsed ? "translate-y-[calc(100%-34px)]" : "translate-y-0"
      }`}
    >
      {/* Collapse / Expand tab attached to top edge of dock */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={props.onToggleCollapse}
          className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#0F0B26]/92 px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap shrink-0"
          aria-expanded={!props.collapsed}
          title="Shortcut: H"
        >
          {props.collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Hide Controls
            </>
          )}
        </button>
      </div>

      {/* Main Dock Panel (solid translucent surface, no backdrop-filter over WebGL) */}
      <div className="rounded-xl border border-white/15 bg-[#0F0B26]/94 shadow-2xl p-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              props.onUploadFile(file);
            }
            e.target.value = "";
          }}
        />

        {/* Row 1: Voice Input & Live Playback Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pb-3.5 border-b border-white/10">
          {!props.voice && !props.isRecording && (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white">
                  Turn your voice into 3D animation
                </p>
                <p className="text-xs text-[#9FA4C2]">
                  Upload an audio clip or record live to drive the 3D character.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 rounded-lg bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#06111B] hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Voice
                </button>
                <button
                  type="button"
                  onClick={props.onStartRecording}
                  className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <Mic className="h-3.5 w-3.5 text-[#22D3EE]" />
                  Record Voice
                </button>
              </div>
            </div>
          )}

          {props.isRecording && (
            <div className="flex w-full items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Mic className="h-4 w-4 text-rose-400 shrink-0" />
                <span className="text-sm font-medium text-white whitespace-nowrap">
                  Recording microphone
                </span>
                <span className="font-[family-name:var(--font-mono)] text-xs text-[#CBD5E1] tabular-nums">
                  {formatDuration(props.recordingSeconds)}
                </span>
              </div>
              <button
                type="button"
                onClick={props.onStopRecording}
                className="flex items-center gap-1.5 rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop Recording
              </button>
            </div>
          )}

          {props.voice && !props.isRecording && (
            <div className="flex w-full items-center gap-3">
              <button
                type="button"
                onClick={props.onTogglePlay}
                disabled={props.isExporting}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#22D3EE] text-[#06111B] hover:bg-[#67E8F9] disabled:opacity-50 transition-colors"
                aria-label={props.isPlaying ? "Pause audio" : "Play audio"}
              >
                {props.isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                )}
              </button>

              <div className="flex flex-1 flex-col gap-1 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-white truncate">
                    {props.voice.name}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-[#A5A9C4] tabular-nums whitespace-nowrap shrink-0">
                    {formatDuration(props.currentTime)} / {formatDuration(props.voice.duration)}
                  </span>
                </div>

                {/* Interactive waveform scrub bar */}
                <div
                  className="relative flex h-6 cursor-pointer items-center gap-[2px]"
                  role="slider"
                  tabIndex={0}
                  aria-label="Audio playback timeline"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(props.voice.duration)}
                  aria-valuenow={Math.round(props.currentTime)}
                  onClick={(e) => {
                    if (props.isExporting) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    props.onSeek(ratio * props.voice!.duration);
                  }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoverProgress(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
                  }}
                  onMouseLeave={() => setHoverProgress(null)}
                  onKeyDown={(e) => {
                    if (props.isExporting || !props.voice) return;
                    if (e.key === "ArrowRight") props.onSeek(Math.min(props.voice.duration, props.currentTime + 2));
                    if (e.key === "ArrowLeft") props.onSeek(Math.max(0, props.currentTime - 2));
                  }}
                >
                  {props.voice.peaks.map((peak, idx) => {
                    const barRatio = idx / Math.max(1, props.voice!.peaks.length - 1);
                    const played = barRatio <= progressRatio;
                    const hovered = hoverProgress !== null && barRatio <= hoverProgress && !played;
                    return (
                      <span
                        key={idx}
                        className="flex-1 rounded-sm transition-colors duration-75"
                        style={{
                          height: `${Math.max(16, Math.round(peak * 100))}%`,
                          backgroundColor: played
                            ? "#22D3EE"
                            : hovered
                              ? "rgba(34, 211, 238, 0.45)"
                              : "rgba(255, 255, 255, 0.18)",
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={props.isExporting}
                  className="rounded-lg border border-white/15 p-2 text-[#CBD5E1] hover:bg-white/10 hover:text-white disabled:opacity-40 transition-colors"
                  aria-label="Replace audio file"
                  title="Replace audio"
                >
                  <Upload className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={props.onStartRecording}
                  disabled={props.isExporting}
                  className="rounded-lg border border-white/15 p-2 text-[#CBD5E1] hover:bg-white/10 hover:text-white disabled:opacity-40 transition-colors"
                  aria-label="Record new voice"
                  title="Record new voice"
                >
                  <Mic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={props.onClearVoice}
                  disabled={props.isExporting}
                  className="rounded-lg border border-white/15 p-2 text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-300 disabled:opacity-40 transition-colors"
                  aria-label="Remove voice clip"
                  title="Remove audio"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Row 2: Dock Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
          <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1" role="tablist">
            {(
              [
                { id: "scene", label: "Scene" },
                { id: "direction", label: "AI Direction" },
                { id: "export", label: "Export" },
              ] as Array<{ id: DockTab; label: string }>
            ).map((tab) => {
              const active = props.activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => props.onTabChange(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#22D3EE] text-[#06111B]"
                      : "text-[#B8BCD6] hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {props.activeTab === "scene" && (
            <div className="flex flex-wrap items-center gap-4">
              {/* Characters */}
              <div className="flex items-center gap-1.5">
                {CHARACTER_OPTIONS.map((char) => {
                  const selected = props.character === char.id;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => props.onCharacterChange(char.id)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? "border-[#22D3EE] bg-[#22D3EE]/15 text-white"
                          : "border-white/10 bg-transparent text-[#A5A9C4] hover:border-white/25 hover:text-white"
                      }`}
                    >
                      {char.label}
                    </button>
                  );
                })}
              </div>

              <span className="hidden md:block h-5 w-px bg-white/10" aria-hidden="true" />

              {/* Camera presets */}
              <div className="flex items-center gap-1">
                {CAMERA_OPTIONS.map((cam) => {
                  const selected = props.cameraPreset === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => props.onCameraPresetChange(cam.id)}
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? "bg-white/15 text-white"
                          : "text-[#9FA4C2] hover:text-white"
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>

              <span className="hidden md:block h-5 w-px bg-white/10" aria-hidden="true" />

              {/* Lighting theme swatches */}
              <div className="flex items-center gap-2">
                {THEME_LIST.map((theme) => {
                  const selected = props.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => props.onThemeChange(theme.id)}
                      aria-label={theme.label}
                      title={theme.label}
                      className={`h-6 w-6 rounded-full border-2 transition-transform ${
                        selected ? "border-white scale-110" : "border-white/20 hover:scale-105"
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${theme.bgTop}, ${theme.accent})`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {props.activeTab === "direction" && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-3 min-w-0">
              {props.direction && (
                <div className="flex-1 min-w-[200px] text-left sm:text-right">
                  <p className="text-xs font-medium text-white truncate">
                    {props.direction.title}{" "}
                    <span className="font-normal text-[#9FA4C2]">
                      · {props.direction.mood}
                    </span>
                  </p>
                  <p className="text-xs text-[#A5A9C4] truncate">
                    {props.direction.directorSummary || props.direction.transcript}
                  </p>
                </div>
              )}

              {props.analyzeError && (
                <p className="flex-1 min-w-[200px] text-xs text-rose-300 truncate sm:text-right">
                  {props.analyzeError}
                </p>
              )}

              {props.direction && (
                <label className="flex items-center gap-1.5 text-xs text-[#CBD5E1] whitespace-nowrap shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={props.showCaptions}
                    onChange={props.onToggleCaptions}
                    className="accent-[#22D3EE]"
                  />
                  Captions
                </label>
              )}

              <button
                type="button"
                onClick={props.onAnalyzeVoice}
                disabled={!props.voice || props.isAnalyzing || props.isExporting}
                className="flex items-center gap-1.5 rounded-lg bg-[#22D3EE] px-3.5 py-2 text-xs font-semibold text-[#06111B] hover:bg-[#67E8F9] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                {props.isAnalyzing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Directing…
                  </>
                ) : (
                  <>
                    <Wand2 className="h-3.5 w-3.5" />
                    {props.direction ? "Re-analyze Voice" : "Generate AI Direction"}
                  </>
                )}
              </button>
            </div>
          )}

          {props.activeTab === "export" && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
              {!props.isExporting ? (
                <>
                  <div className="flex items-center gap-1 rounded-md border border-white/10 p-0.5">
                    {(["720p", "1080p"] as const).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => props.onResolutionChange(res)}
                        className={`rounded px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                          props.resolution === res
                            ? "bg-white/15 text-white"
                            : "text-[#9FA4C2] hover:text-white"
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>

                  <span className="text-xs text-[#A5A9C4] whitespace-nowrap">
                    Format: {props.exportFormatLabel}
                  </span>

                  <label className="flex items-center gap-1.5 text-xs text-[#CBD5E1] whitespace-nowrap cursor-pointer">
                    <input
                      type="checkbox"
                      checked={props.burnCaptions}
                      onChange={props.onToggleBurnCaptions}
                      disabled={!props.direction || props.direction.captionSegments.length === 0}
                      className="accent-[#22D3EE]"
                    />
                    Burn captions
                  </label>

                  <button
                    type="button"
                    onClick={props.onStartExport}
                    disabled={!props.voice}
                    className="flex items-center gap-1.5 rounded-lg bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#06111B] hover:bg-[#67E8F9] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                  >
                    <Film className="h-3.5 w-3.5" />
                    Render & Save Video
                  </button>
                </>
              ) : (
                <div className="flex flex-1 items-center gap-3 min-w-[240px]">
                  <div className="flex-1">
                    <div className="flex justify-between text-xs text-[#CBD5E1] mb-1">
                      <span>Recording 3D video…</span>
                      <span className="font-[family-name:var(--font-mono)] tabular-nums">
                        {Math.round(props.exportProgress * 100)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full bg-[#22D3EE] transition-all duration-150"
                        style={{ width: `${Math.round(props.exportProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={props.onCancelExport}
                    className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {props.exportError && (
                <p className="w-full text-right text-xs text-rose-300">{props.exportError}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
