import type { CaptionSegment } from "../types/studio";

export interface ExportFormatInfo {
  mimeType: string;
  extension: "mp4" | "webm";
  label: string;
}

export function detectExportFormat(): ExportFormatInfo {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "video/webm", extension: "webm", label: "WebM" };
  }
  const mp4Candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=h264,aac",
    "video/mp4",
  ];
  for (const mime of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, extension: "mp4", label: "MP4" };
    }
  }
  const webmCandidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of webmCandidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, extension: "webm", label: "WebM" };
    }
  }
  return { mimeType: "video/webm", extension: "webm", label: "WebM" };
}

export interface ExportRenderOptions {
  sourceCanvas: HTMLCanvasElement;
  onBeforeCaptureFrame?: () => void;
  audioElement: HTMLAudioElement;
  audioTrack: MediaStreamTrack | null;
  duration: number;
  resolution: "720p" | "1080p";
  burnCaptions: boolean;
  captions: CaptionSegment[];
  title: string;
  accentHex: string;
  onProgress: (ratio: number) => void;
  signal: AbortSignal;
}

export interface ExportRenderResult {
  blob: Blob;
  mimeType: string;
  extension: "mp4" | "webm";
  thumbnailDataUrl: string;
  duration: number;
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  accentHex: string
) {
  const padX = Math.round(width * 0.06);
  const bottomY = Math.round(height * 0.89);
  const fontSize = Math.max(22, Math.round(height * 0.038));

  ctx.save();
  ctx.font = `600 ${fontSize}px "Outfit", "DM Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Subtle bottom gradient scrim for strong legibility
  const scrim = ctx.createLinearGradient(0, height * 0.72, 0, height);
  scrim.addColorStop(0, "rgba(8, 8, 23, 0)");
  scrim.addColorStop(1, "rgba(8, 8, 23, 0.78)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);

  // Word wrap up to 2 lines
  const maxWidth = width - padX * 2;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const visible = lines.slice(0, 2);

  const lineHeight = fontSize * 1.28;
  const startY = bottomY - ((visible.length - 1) * lineHeight) / 2;

  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#F8FAFC";
  visible.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight);
  });

  // Thin accent underline beneath captions
  ctx.shadowBlur = 0;
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(width / 2 - 28, bottomY + visible.length * (lineHeight * 0.48), 56, 2);
  ctx.restore();
}

export function renderAndRecord3DVideo(opts: ExportRenderOptions): Promise<ExportRenderResult> {
  return new Promise((resolve, reject) => {
    const {
      sourceCanvas,
      onBeforeCaptureFrame,
      audioElement,
      audioTrack,
      duration,
      resolution,
      burnCaptions,
      captions,
      accentHex,
      onProgress,
      signal,
    } = opts;

    if (signal.aborted) {
      reject(new DOMException("Export cancelled", "AbortError"));
      return;
    }

    const format = detectExportFormat();
    const outWidth = resolution === "1080p" ? 1920 : 1280;
    const outHeight = resolution === "1080p" ? 1080 : 720;

    const compCanvas = document.createElement("canvas");
    compCanvas.width = outWidth;
    compCanvas.height = outHeight;
    const ctx = compCanvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Could not initialize video export canvas."));
      return;
    }

    const paintFrame = (currentRatio: number) => {
      onBeforeCaptureFrame?.();
      const sw = sourceCanvas.width || 1;
      const sh = sourceCanvas.height || 1;
      const srcAspect = sw / sh;
      const dstAspect = outWidth / outHeight;

      let sx = 0;
      let sy = 0;
      let sWidth = sw;
      let sHeight = sh;

      if (srcAspect > dstAspect) {
        sWidth = sh * dstAspect;
        sx = (sw - sWidth) / 2;
      } else {
        sHeight = sw / dstAspect;
        sy = (sh - sHeight) / 2;
      }

      ctx.fillStyle = "#080817";
      ctx.fillRect(0, 0, outWidth, outHeight);
      ctx.drawImage(sourceCanvas, sx, sy, sWidth, sHeight, 0, 0, outWidth, outHeight);

      if (burnCaptions && captions.length > 0) {
        const activeSeg = captions.find(
          (seg) => currentRatio >= seg.startRatio && currentRatio <= seg.endRatio
        );
        if (activeSeg) {
          drawCaptionOverlay(ctx, outWidth, outHeight, activeSeg.text, accentHex);
        }
      }
    };

    paintFrame(0);

    // Capture poster thumbnail
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = 480;
    thumbCanvas.height = 270;
    const tctx = thumbCanvas.getContext("2d");
    if (tctx) {
      tctx.drawImage(compCanvas, 0, 0, 480, 270);
    }
    const thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.82);

    const videoStream = compCanvas.captureStream(30);
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioTrack && audioTrack.readyState === "live") {
      combinedTracks.push(audioTrack);
    }
    const mixedStream = new MediaStream(combinedTracks);

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(mixedStream, {
        mimeType: format.mimeType,
        videoBitsPerSecond: resolution === "1080p" ? 6_000_000 : 3_200_000,
      });
    } catch {
      recorder = new MediaRecorder(mixedStream);
    }

    const chunks: BlobPart[] = [];
    let rafId = 0;
    let settled = false;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      audioElement.removeEventListener("ended", handleEnded);
      signal.removeEventListener("abort", handleAbort);
    };

    const handleEnded = () => {
      if (recorder.state === "recording") {
        onProgress(1);
        recorder.stop();
      }
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      audioElement.pause();
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      reject(new DOMException("Export cancelled", "AbortError"));
    };

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      audioElement.pause();
      reject(new Error("Video recording encountered an unexpected error."));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const blob = new Blob(chunks, { type: format.mimeType });
      resolve({
        blob,
        mimeType: format.mimeType,
        extension: format.extension,
        thumbnailDataUrl,
        duration,
      });
    };

    const pump = () => {
      if (settled) return;
      const ratio = duration > 0 ? Math.min(1, audioElement.currentTime / duration) : 0;
      paintFrame(ratio);
      onProgress(ratio);
      if (!audioElement.ended && recorder.state === "recording") {
        rafId = requestAnimationFrame(pump);
      }
    };

    signal.addEventListener("abort", handleAbort);
    audioElement.addEventListener("ended", handleEnded);

    audioElement.pause();
    audioElement.currentTime = 0;
    audioElement.loop = false;

    recorder.start(250);
    audioElement
      .play()
      .then(() => {
        pump();
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          recorder.stop();
        } catch {
          // ignore
        }
        reject(err instanceof Error ? err : new Error("Playback blocked during export."));
      });
  });
}
