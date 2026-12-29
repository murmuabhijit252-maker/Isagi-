import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  blobToBase64,
  extractAudioMetadataAndPeaks,
  pickRecorderAudioMime,
  VoiceEngine,
} from "./audio/voiceEngine";
import { StudioDock, type DockTab } from "./components/StudioDock";
import { VideoLibraryView } from "./components/VideoLibraryView";
import {
  deleteVideoRecord,
  listSavedVideos,
  saveVideoRecord,
} from "./storage/videoLibrary";
import { VoiceStage } from "./three/VoiceStage";
import type {
  CameraPresetId,
  CharacterId,
  LoadedVoice,
  SavedVideoRecord,
  StageThemeId,
  VoiceDirection,
} from "./types/studio";
import { STAGE_THEMES } from "./types/studio";
import { detectExportFormat, renderAndRecord3DVideo } from "./video/exportVideo";

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<VoiceStage | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const voiceEngineRef = useRef<VoiceEngine | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [view, setView] = useState<"studio" | "library">("studio");
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>("scene");
  const [contextLost, setContextLost] = useState(false);

  // Scene state
  const [character, setCharacter] = useState<CharacterId>("aurelia");
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("hero");
  const [theme, setTheme] = useState<StageThemeId>("indigo-cyan");

  // Voice & recording state
  const [voice, setVoice] = useState<LoadedVoice | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Gemini AI Direction state
  const [direction, setDirection] = useState<VoiceDirection | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [showCaptions, setShowCaptions] = useState(true);

  // Export state
  const exportFormat = useMemo(() => detectExportFormat(), []);
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");
  const [burnCaptions, setBurnCaptions] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Saved videos library (IndexedDB)
  const [savedVideos, setSavedVideos] = useState<SavedVideoRecord[]>([]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3600);
  }, []);

  // Load saved videos on mount
  useEffect(() => {
    listSavedVideos()
      .then((rows) => setSavedVideos(rows))
      .catch(() => {
        // Ignore IDB errors gracefully in private mode
      });
  }, []);

  // Initialize Three.js VoiceStage & VoiceEngine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new VoiceEngine();
    voiceEngineRef.current = engine;

    const stage = new VoiceStage(container, {
      getMetrics: () => engine.getMetrics(),
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });
    stageRef.current = stage;

    return () => {
      stage.dispose();
      stageRef.current = null;
      engine.dispose();
      voiceEngineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts (H to collapse/expand controls, Space to play/pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (inInput) return;

      if (e.key.toLowerCase() === "h" && view === "studio") {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === " " && view === "studio" && voice && !isExporting) {
        e.preventDefault();
        const el = audioElRef.current;
        if (!el) return;
        if (el.paused) {
          voiceEngineRef.current?.attachAudioElement(el);
          voiceEngineRef.current?.resume().catch(() => {});
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExporting, view, voice]);

  // Clean up object URLs on voice change/unmount
  useEffect(() => {
    return () => {
      if (voice?.url) {
        URL.revokeObjectURL(voice.url);
      }
    };
  }, [voice]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Scene sync handlers
  const handleCharacterChange = useCallback((id: CharacterId) => {
    setCharacter(id);
    stageRef.current?.setCharacter(id);
  }, []);

  const handleCameraPresetChange = useCallback((id: CameraPresetId) => {
    setCameraPreset(id);
    stageRef.current?.setCameraPreset(id);
  }, []);

  const handleThemeChange = useCallback((id: StageThemeId, accentOverride?: string) => {
    setTheme(id);
    stageRef.current?.setTheme(id, accentOverride);
  }, []);

  const ingestAudioBlob = useCallback(
    async (blob: Blob, name: string, source: "upload" | "recording") => {
      setVoiceError(null);
      setAnalyzeError(null);
      setExportError(null);
      setDirection(null);

      try {
        const { duration, peaks } = await extractAudioMetadataAndPeaks(blob, 64);
        const url = URL.createObjectURL(blob);
        setVoice((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            id: crypto.randomUUID(),
            name,
            blob,
            url,
            mimeType: blob.type || "audio/webm",
            duration,
            peaks,
            source,
          };
        });
        setCurrentTime(0);
        setIsPlaying(false);
        showToast(source === "recording" ? "Voice recording ready" : "Voice uploaded");
      } catch {
        setVoiceError("Could not decode that audio file. Please try WAV, MP3, M4A, or WebM.");
      }
    },
    [showToast]
  );

  const handleUploadFile = useCallback(
    (file: File) => {
      if (file.size > 20 * 1024 * 1024) {
        setVoiceError("Audio file is too large (max 20 MB).");
        return;
      }
      ingestAudioBlob(file, file.name, "upload");
    },
    [ingestAudioBlob]
  );

  const stopMicResources = useCallback(() => {
    voiceEngineRef.current?.disconnectMicStream();
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const handleStartRecording = useCallback(async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError("Microphone recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      voiceEngineRef.current?.connectMicStream(stream);
      await voiceEngineRef.current?.resume();

      const mimeType = pickRecorderAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stopMicResources();
        setIsRecording(false);
        const finalType = recorder.mimeType || mimeType || "audio/webm";
        const recordedBlob = new Blob(chunks, { type: finalType });
        if (recordedBlob.size > 0) {
          const ext = finalType.includes("mp4") ? "m4a" : finalType.includes("ogg") ? "ogg" : "webm";
          const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          ingestAudioBlob(recordedBlob, `Recording ${stamp}.${ext}`, "recording");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecording(true);
    } catch {
      stopMicResources();
      setVoiceError("Microphone access was denied. Please allow microphone permission to record.");
    }
  }, [ingestAudioBlob, stopMicResources]);

  const handleStopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      stopMicResources();
      setIsRecording(false);
    }
  }, [stopMicResources]);

  // Cleanup active mic on unmount
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      stopMicResources();
    };
  }, [stopMicResources]);

  const handleTogglePlay = useCallback(async () => {
    const el = audioElRef.current;
    if (!el || !voice) return;
    if (el.paused) {
      try {
        voiceEngineRef.current?.attachAudioElement(el);
        await voiceEngineRef.current?.resume();
        if (el.ended) el.currentTime = 0;
        await el.play();
      } catch {
        setVoiceError("Unable to start audio playback.");
      }
    } else {
      el.pause();
    }
  }, [voice]);

  const handleSeek = useCallback((time: number) => {
    const el = audioElRef.current;
    if (!el) return;
    el.currentTime = time;
    setCurrentTime(time);
  }, []);

  const handleClearVoice = useCallback(() => {
    const el = audioElRef.current;
    if (el) el.pause();
    setVoice(null);
    setDirection(null);
    setAnalyzeError(null);
    setExportError(null);
    setCurrentTime(0);
    setIsPlaying(false);
    stageRef.current?.setEnergyScale(0.85);
  }, []);

  const handleAnalyzeVoice = useCallback(async () => {
    if (!voice) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const audioBase64 = await blobToBase64(voice.blob);
      const response = await fetch("/api/analyze-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          mimeType: voice.mimeType,
          durationSeconds: voice.duration,
          fileName: voice.name,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Voice analysis failed.");
      }

      const result = data as VoiceDirection;
      setDirection(result);
      handleCharacterChange(result.recommendedCharacter);
      handleCameraPresetChange(result.recommendedCamera);
      handleThemeChange(result.recommendedTheme, result.accentHex);
      stageRef.current?.setEnergyScale(result.energy);
      showToast(`Scene directed: ${result.title}`);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : "Could not analyze voice clip.");
    } finally {
      setIsAnalyzing(false);
    }
  }, [handleCameraPresetChange, handleCharacterChange, handleThemeChange, showToast, voice]);

  const handleStartExport = useCallback(async () => {
    const el = audioElRef.current;
    const stage = stageRef.current;
    const engine = voiceEngineRef.current;
    if (!voice || !el || !stage || !engine) {
      setActiveTab("scene");
      setDockCollapsed(false);
      showToast("Upload or record your voice first.");
      return;
    }

    setView("studio");
    setActiveTab("export");
    setDockCollapsed(false);
    setExportError(null);
    setExportProgress(0);
    setIsExporting(true);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      engine.attachAudioElement(el);
      await engine.resume();
      const audioTrack = engine.getExportAudioTrack();

      const result = await renderAndRecord3DVideo({
        sourceCanvas: stage.getCanvas(),
        onBeforeCaptureFrame: () => stage.renderSnapshot(),
        audioElement: el,
        audioTrack,
        duration: voice.duration,
        resolution,
        burnCaptions: burnCaptions && Boolean(direction?.captionSegments?.length),
        captions: direction?.captionSegments ?? [],
        title: direction?.title || voice.name,
        accentHex: direction?.accentHex || STAGE_THEMES[theme].accent,
        onProgress: (ratio) => setExportProgress(ratio),
        signal: controller.signal,
      });

      const record: SavedVideoRecord = {
        id: crypto.randomUUID(),
        title: direction?.title || voice.name.replace(/\.[^.]+$/, ""),
        createdAt: Date.now(),
        duration: result.duration,
        character,
        theme,
        mood: direction?.mood || "custom",
        resolution,
        mimeType: result.mimeType,
        extension: result.extension,
        sizeBytes: result.blob.size,
        thumbnailDataUrl: result.thumbnailDataUrl,
        transcript: direction?.transcript || "",
        blob: result.blob,
      };

      await saveVideoRecord(record);
      setSavedVideos((prev) => [record, ...prev]);
      showToast(`Saved ${record.extension.toUpperCase()} video to My Videos`);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setExportError(err instanceof Error ? err.message : "Could not export video.");
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  }, [burnCaptions, character, direction, resolution, showToast, theme, voice]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleDeleteVideo = useCallback(
    async (id: string) => {
      try {
        await deleteVideoRecord(id);
        setSavedVideos((prev) => prev.filter((item) => item.id !== id));
        showToast("Video removed");
      } catch {
        showToast("Could not delete video");
      }
    },
    [showToast]
  );

  // Active live caption text synced to audio playback position
  const activeCaption = useMemo(() => {
    if (!showCaptions || !direction || !voice || voice.duration <= 0) return null;
    if (!isPlaying && !isExporting) return null;
    const ratio = currentTime / voice.duration;
    return (
      direction.captionSegments.find(
        (seg) => ratio >= seg.startRatio && ratio <= seg.endRatio
      )?.text ?? null
    );
  }, [currentTime, direction, isExporting, isPlaying, showCaptions, voice]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080817] text-[#F4F4FB]">
      {/* Hidden audio playback element wired into Web Audio analyser & export stream */}
      {voice && (
        <audio
          ref={audioElRef}
          src={voice.url}
          preload="auto"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(voice.duration);
          }}
        />
      )}

      {/* Isolated WebGL 3D Stage Container */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Interactive 3D voice animation stage"
      />

      {contextLost && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#080817]/95 text-center p-6">
          <div>
            <p className="font-[family-name:var(--font-display)] text-lg font-medium text-white">
              3D view paused
            </p>
            <p className="mt-1 text-sm text-[#A5A9C4]">
              WebGL graphics context was interrupted. Waiting for restoration…
            </p>
          </div>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-8 px-6 md:px-10 border-b border-white/10 bg-[#080817]/88">
        <button
          type="button"
          onClick={() => setView("studio")}
          className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Voice3D AI
        </button>

        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setView("studio")}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
              view === "studio"
                ? "text-white border-[#22D3EE]"
                : "text-[#A5A9C4] border-transparent hover:text-white"
            }`}
          >
            Studio
          </button>
          <button
            type="button"
            onClick={() => setView("library")}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
              view === "library"
                ? "text-white border-[#22D3EE]"
                : "text-[#A5A9C4] border-transparent hover:text-white"
            }`}
          >
            My Videos{savedVideos.length > 0 ? ` (${savedVideos.length})` : ""}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!voice) {
                setView("studio");
                setDockCollapsed(false);
                showToast("Upload or record your voice to export a video.");
              } else {
                handleStartExport();
              }
            }}
            disabled={isExporting}
            className="rounded-lg bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#06111B] hover:bg-[#67E8F9] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {isExporting ? `Exporting ${Math.round(exportProgress * 100)}%` : "Export Video"}
          </button>
        </div>
      </header>

      {/* Live synchronized caption overlay above bottom dock */}
      {view === "studio" && activeCaption && (
        <div
          className={`pointer-events-none fixed left-1/2 z-10 w-[min(740px,90vw)] -translate-x-1/2 text-center transition-all duration-200 ${
            dockCollapsed ? "bottom-16" : "bottom-[184px]"
          }`}
        >
          <p className="inline-block rounded-lg bg-[#080817]/78 px-4 py-2 font-[family-name:var(--font-display)] text-base md:text-lg font-medium text-white shadow-lg">
            {activeCaption}
          </p>
        </div>
      )}

      {/* Error & toast notifications */}
      {(voiceError || toast) && (
        <div className="fixed top-20 left-1/2 z-50 -translate-x-1/2 px-4">
          <div
            className={`rounded-lg border px-4 py-2 text-xs font-medium shadow-lg whitespace-nowrap ${
              voiceError
                ? "border-rose-400/40 bg-[#2A0E18] text-rose-100"
                : "border-[#22D3EE]/40 bg-[#0D1A2B] text-[#E0F9FF]"
            }`}
            role="status"
          >
            {voiceError || toast}
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Studio View) */}
      {view === "studio" && (
        <StudioDock
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          voice={voice}
          isRecording={isRecording}
          recordingSeconds={recordingSeconds}
          isPlaying={isPlaying}
          currentTime={currentTime}
          onUploadFile={handleUploadFile}
          onStartRecording={handleStartRecording}
          onStopRecording={handleStopRecording}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onClearVoice={handleClearVoice}
          character={character}
          onCharacterChange={handleCharacterChange}
          cameraPreset={cameraPreset}
          onCameraPresetChange={handleCameraPresetChange}
          theme={theme}
          onThemeChange={handleThemeChange}
          direction={direction}
          isAnalyzing={isAnalyzing}
          analyzeError={analyzeError}
          onAnalyzeVoice={handleAnalyzeVoice}
          showCaptions={showCaptions}
          onToggleCaptions={() => setShowCaptions((prev) => !prev)}
          exportFormatLabel={exportFormat.label}
          resolution={resolution}
          onResolutionChange={setResolution}
          burnCaptions={burnCaptions}
          onToggleBurnCaptions={() => setBurnCaptions((prev) => !prev)}
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportError={exportError}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
        />
      )}

      {/* Saved Videos Library View */}
      {view === "library" && (
        <VideoLibraryView
          videos={savedVideos}
          onClose={() => setView("studio")}
          onDelete={handleDeleteVideo}
        />
      )}
    </div>
  );
}
