export type CharacterId = "aurelia" | "sonora" | "monolith" | "kinetix";

export type CameraPresetId = "hero" | "closeup" | "orbit" | "wide";

export type StageThemeId =
  | "indigo-cyan"
  | "solar-amber"
  | "crimson-stage"
  | "arctic-silver";

export type VoiceMood =
  | "energetic"
  | "calm"
  | "dramatic"
  | "warm"
  | "playful"
  | "focused";

export interface CaptionSegment {
  text: string;
  startRatio: number;
  endRatio: number;
}

export interface VoiceDirection {
  title: string;
  transcript: string;
  mood: VoiceMood;
  recommendedCharacter: CharacterId;
  recommendedCamera: CameraPresetId;
  recommendedTheme: StageThemeId;
  accentHex: string;
  energy: number;
  directorSummary: string;
  captionSegments: CaptionSegment[];
}

export interface AudioMetrics {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  centroid: number;
  bins: Float32Array;
  active: boolean;
}

export interface LoadedVoice {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  duration: number;
  peaks: number[];
  source: "upload" | "recording";
}

export interface SavedVideoRecord {
  id: string;
  title: string;
  createdAt: number;
  duration: number;
  character: CharacterId;
  theme: StageThemeId;
  mood: VoiceMood | "custom";
  resolution: "720p" | "1080p";
  mimeType: string;
  extension: "mp4" | "webm";
  sizeBytes: number;
  thumbnailDataUrl: string;
  transcript: string;
  blob: Blob;
}

export interface StageThemeSpec {
  id: StageThemeId;
  label: string;
  accent: string;
  secondary: string;
  bgTop: string;
  bgBottom: string;
  fogColor: string;
  keyColor: string;
  rimColor: string;
  hemiSky: string;
  hemiGround: string;
  metalTint: string;
}

export const STAGE_THEMES: Record<StageThemeId, StageThemeSpec> = {
  "indigo-cyan": {
    id: "indigo-cyan",
    label: "Indigo Cyan",
    accent: "#22D3EE",
    secondary: "#7C3AED",
    bgTop: "#191042",
    bgBottom: "#080817",
    fogColor: "#0E0B24",
    keyColor: "#FFEAD6",
    rimColor: "#22D3EE",
    hemiSky: "#9B87F5",
    hemiGround: "#15122E",
    metalTint: "#CBD5E1",
  },
  "solar-amber": {
    id: "solar-amber",
    label: "Solar Amber",
    accent: "#F59E0B",
    secondary: "#B45309",
    bgTop: "#261812",
    bgBottom: "#0B090C",
    fogColor: "#140D0B",
    keyColor: "#FFE4B5",
    rimColor: "#F59E0B",
    hemiSky: "#FDBA74",
    hemiGround: "#1F1612",
    metalTint: "#E5D3B3",
  },
  "crimson-stage": {
    id: "crimson-stage",
    label: "Crimson Stage",
    accent: "#F43F5E",
    secondary: "#6D28D9",
    bgTop: "#2A0F28",
    bgBottom: "#0A0710",
    fogColor: "#150914",
    keyColor: "#FFE4E6",
    rimColor: "#F43F5E",
    hemiSky: "#C084FC",
    hemiGround: "#1D0E18",
    metalTint: "#E2DCE8",
  },
  "arctic-silver": {
    id: "arctic-silver",
    label: "Arctic Silver",
    accent: "#E2E8F0",
    secondary: "#38BDF8",
    bgTop: "#162235",
    bgBottom: "#070B12",
    fogColor: "#0C121D",
    keyColor: "#F8FAFC",
    rimColor: "#38BDF8",
    hemiSky: "#CBD5E1",
    hemiGround: "#0F172A",
    metalTint: "#E2E8F0",
  },
};

export const CHARACTER_OPTIONS: Array<{
  id: CharacterId;
  label: string;
  subtitle: string;
}> = [
  { id: "aurelia", label: "Aurelia", subtitle: "Android host" },
  { id: "sonora", label: "Sonora", subtitle: "Studio mic bot" },
  { id: "monolith", label: "Monolith", subtitle: "Kinetic totem" },
  { id: "kinetix", label: "Kinetix", subtitle: "Acoustic core" },
];

export const CAMERA_OPTIONS: Array<{
  id: CameraPresetId;
  label: string;
}> = [
  { id: "hero", label: "Hero" },
  { id: "closeup", label: "Close-Up" },
  { id: "orbit", label: "Orbit" },
  { id: "wide", label: "Wide" },
];

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
