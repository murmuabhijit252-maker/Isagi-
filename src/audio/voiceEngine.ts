import type { AudioMetrics } from "../types/studio";

export class VoiceEngine {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaElement: HTMLAudioElement | null = null;
  private elementSource: MediaElementAudioSourceNode | null = null;
  private exportDestination: MediaStreamAudioDestinationNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  private freqData = new Uint8Array(256);
  private binsOut = new Float32Array(64);
  private isMonitoringMic = false;
  private emptyMetrics: AudioMetrics = {
    rms: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    centroid: 0,
    bins: new Float32Array(64),
    active: false,
  };

  private ensureContext(): AudioContext {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.exportDestination = this.audioCtx.createMediaStreamDestination();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public attachAudioElement(el: HTMLAudioElement): void {
    const ctx = this.ensureContext();
    if (this.mediaElement === el && this.elementSource) return;

    if (this.elementSource) {
      try {
        this.elementSource.disconnect();
      } catch {
        // ignore
      }
      this.elementSource = null;
    }

    this.mediaElement = el;
    this.elementSource = ctx.createMediaElementSource(el);
    this.elementSource.connect(this.analyser!);
    this.analyser!.connect(ctx.destination);
    this.elementSource.connect(this.exportDestination!);
  }

  public getExportAudioTrack(): MediaStreamTrack | null {
    this.ensureContext();
    const tracks = this.exportDestination?.stream.getAudioTracks();
    return tracks && tracks.length > 0 ? tracks[0] : null;
  }

  public async resume(): Promise<void> {
    this.ensureContext();
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      await this.audioCtx.resume();
    }
  }

  public connectMicStream(stream: MediaStream): void {
    const ctx = this.ensureContext();
    this.disconnectMicStream();
    this.micStream = stream;
    this.micSource = ctx.createMediaStreamSource(stream);
    // Connect mic ONLY to analyser (not speakers) to avoid feedback howl
    this.micSource.connect(this.analyser!);
    this.isMonitoringMic = true;
  }

  public disconnectMicStream(): void {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    this.micStream = null;
    this.isMonitoringMic = false;
  }

  public getMetrics(): AudioMetrics {
    const isPlayingAudio =
      this.mediaElement !== null &&
      !this.mediaElement.paused &&
      !this.mediaElement.ended;

    if (!this.analyser || (!isPlayingAudio && !this.isMonitoringMic)) {
      return this.emptyMetrics;
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const n = this.freqData.length;

    let sumSq = 0;
    let bassSum = 0;
    let midSum = 0;
    let trebleSum = 0;
    let weightedSum = 0;
    let totalMag = 0;

    for (let i = 0; i < n; i++) {
      const v = this.freqData[i] / 255;
      sumSq += v * v;
      weightedSum += i * v;
      totalMag += v;

      if (i < 16) bassSum += v;
      else if (i < 64) midSum += v;
      else if (i < 160) trebleSum += v;
    }

    const rms = Math.min(1, Math.sqrt(sumSq / n) * 2.15);
    const bass = Math.min(1, (bassSum / 16) * 1.45);
    const mid = Math.min(1, (midSum / 48) * 1.85);
    const treble = Math.min(1, (trebleSum / 96) * 2.5);
    const centroid = totalMag > 0.001 ? Math.min(1, weightedSum / (totalMag * n)) : 0;

    // Sample 64 perceptually spaced frequency bins
    for (let i = 0; i < 64; i++) {
      const idx = Math.min(n - 1, Math.floor(Math.pow(i / 63, 1.45) * (n * 0.72)));
      this.binsOut[i] = this.freqData[idx] / 255;
    }

    return {
      rms,
      bass,
      mid,
      treble,
      centroid,
      bins: this.binsOut,
      active: true,
    };
  }

  public dispose(): void {
    this.disconnectMicStream();
    if (this.elementSource) {
      try {
        this.elementSource.disconnect();
      } catch {
        // ignore
      }
      this.elementSource = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

export async function extractAudioMetadataAndPeaks(
  blob: Blob,
  barCount = 64
): Promise<{ duration: number; peaks: number[] }> {
  const arrayBuffer = await blob.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const raw = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(raw.length / barCount));
    const peaks: number[] = [];
    let maxPeak = 0.01;

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(raw.length, start + blockSize);
      let max = 0;
      for (let j = start; j < end; j += Math.max(1, Math.floor((end - start) / 128))) {
        const abs = Math.abs(raw[j]);
        if (abs > max) max = abs;
      }
      peaks.push(max);
      if (max > maxPeak) maxPeak = max;
    }

    const normalized = peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
    return { duration: audioBuffer.duration, peaks: normalized };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      if (commaIdx === -1) {
        reject(new Error("Could not encode audio file."));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error("Failed to read audio file."));
    reader.readAsDataURL(blob);
  });
}

export function pickRecorderAudioMime(): string | undefined {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}
