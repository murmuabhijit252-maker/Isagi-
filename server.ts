import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const VALID_CHARACTERS = new Set(["aurelia", "sonora", "monolith", "kinetix"]);
const VALID_CAMERAS = new Set(["hero", "closeup", "orbit", "wide"]);
const VALID_THEMES = new Set(["indigo-cyan", "solar-amber", "crimson-stage", "arctic-silver"]);
const VALID_MOODS = new Set(["energetic", "calm", "dramatic", "warm", "playful", "focused"]);

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function normalizeMimeType(raw: string): string {
  const cleaned = raw.split(";")[0].trim().toLowerCase();
  const supported = new Set([
    "audio/wav",
    "audio/wave",
    "audio/x-wav",
    "audio/mp3",
    "audio/mpeg",
    "audio/aiff",
    "audio/aac",
    "audio/ogg",
    "audio/flac",
    "audio/webm",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
  ]);
  if (cleaned === "audio/x-m4a" || cleaned === "audio/m4a") return "audio/mp4";
  if (cleaned === "audio/wave" || cleaned === "audio/x-wav") return "audio/wav";
  if (cleaned === "audio/mp3") return "audio/mpeg";
  if (supported.has(cleaned)) return cleaned;
  return "audio/webm";
}

function extractGeminiErrorMessage(err: unknown): { status: number; message: string } {
  if (err && typeof err === "object") {
    const anyErr = err as { status?: number; message?: string; code?: number };
    const rawMsg = typeof anyErr.message === "string" ? anyErr.message : String(err);
    const status = typeof anyErr.status === "number" ? anyErr.status : 500;

    if (rawMsg.includes("API_KEY_INVALID") || rawMsg.includes("PERMISSION_DENIED") || status === 403) {
      return {
        status: 403,
        message: "Gemini API key is missing or invalid. Please check your key in Settings > Secrets.",
      };
    }
    if (rawMsg.includes("RESOURCE_EXHAUSTED") || status === 429) {
      return {
        status: 429,
        message: "Gemini API quota reached. Please wait briefly or check your billing plan in Settings > Secrets.",
      };
    }
    return { status: status >= 400 && status < 600 ? status : 500, message: rawMsg.slice(0, 300) };
  }
  return { status: 500, message: "Unexpected server error during voice analysis." };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "24mb" }));

  app.post("/api/analyze-voice", async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(400).json({
          error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }

      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        durationSeconds?: unknown;
        fileName?: unknown;
      };

      if (typeof body.audioBase64 !== "string" || body.audioBase64.length < 32) {
        res.status(400).json({ error: "Please upload or record a valid voice clip first." });
        return;
      }

      const mimeType =
        typeof body.mimeType === "string" && body.mimeType.trim().length > 0
          ? normalizeMimeType(body.mimeType)
          : "audio/webm";

      const durationSeconds =
        typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds)
          ? Math.max(0.5, Math.min(600, body.durationSeconds))
          : 10;

      const fileName =
        typeof body.fileName === "string" ? body.fileName.replace(/[\r\n]/g, " ").slice(0, 80) : "Voice clip";

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: [
          {
            type: "audio",
            mime_type: mimeType,
            data: body.audioBase64,
          },
          {
            type: "text",
            text:
              `Analyze this spoken voice clip named "${fileName}" (duration ${durationSeconds.toFixed(1)}s). ` +
              "Transcribe the spoken words accurately, identify the vocal mood and pacing, and recommend " +
              "the best 3D character host, camera framing, stage lighting theme, accent hex color, animation energy (0.25 to 1.0), " +
              "and 2 to 8 timed subtitle caption segments covering 0.0 to 1.0 of the clip duration.",
          },
        ],
        system_instruction:
          "You are a 3D animation director for Voice3D AI. Character choices: " +
          "'aurelia' (expressive android host for clear narration, storytelling, tutorials), " +
          "'sonora' (vintage studio condenser mic bot for podcasts, announcements, radio), " +
          "'monolith' (architectural kinetic totem for cinematic, dramatic, musical, or ambient speech), " +
          "'kinetix' (iridescent acoustic gyroscope core for energetic, playful, futuristic, or upbeat speech). " +
          "Camera choices: 'hero', 'closeup', 'orbit', 'wide'. " +
          "Theme choices: 'indigo-cyan', 'solar-amber', 'crimson-stage', 'arctic-silver'. " +
          "If audio is silent or purely instrumental, note that honestly in the transcript and still choose fitting direction.",
        generation_config: {
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: "Short 2-5 word title for the video." },
              transcript: { type: "string", description: "Accurate transcript of what was spoken." },
              mood: {
                type: "string",
                enum: ["energetic", "calm", "dramatic", "warm", "playful", "focused"],
              },
              recommendedCharacter: {
                type: "string",
                enum: ["aurelia", "sonora", "monolith", "kinetix"],
              },
              recommendedCamera: {
                type: "string",
                enum: ["hero", "closeup", "orbit", "wide"],
              },
              recommendedTheme: {
                type: "string",
                enum: ["indigo-cyan", "solar-amber", "crimson-stage", "arctic-silver"],
              },
              accentHex: { type: "string", description: "Six-digit hex color like #22D3EE." },
              energy: { type: "number", description: "Animation intensity multiplier between 0.25 and 1.0." },
              directorSummary: { type: "string", description: "One crisp sentence explaining the visual direction." },
              captionSegments: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    text: { type: "string" },
                    startRatio: { type: "number" },
                    endRatio: { type: "number" },
                  },
                  required: ["text", "startRatio", "endRatio"],
                },
              },
            },
            required: [
              "title",
              "transcript",
              "mood",
              "recommendedCharacter",
              "recommendedCamera",
              "recommendedTheme",
              "accentHex",
              "energy",
              "directorSummary",
              "captionSegments",
            ],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "Gemini returned an empty response. Please try again." });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const rawCaptions = Array.isArray(parsed.captionSegments) ? parsed.captionSegments : [];
      const captionSegments = rawCaptions
        .map((seg) => {
          const item = seg as Record<string, unknown>;
          const start = typeof item.startRatio === "number" ? Math.max(0, Math.min(1, item.startRatio)) : 0;
          const end = typeof item.endRatio === "number" ? Math.max(start, Math.min(1, item.endRatio)) : 1;
          const text = typeof item.text === "string" ? item.text.trim().slice(0, 180) : "";
          return { text, startRatio: start, endRatio: end };
        })
        .filter((seg) => seg.text.length > 0);

      const safeResult = {
        title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim().slice(0, 60) : "Voice 3D Scene",
        transcript: typeof parsed.transcript === "string" ? parsed.transcript.trim() : "",
        mood: VALID_MOODS.has(String(parsed.mood)) ? String(parsed.mood) : "focused",
        recommendedCharacter: VALID_CHARACTERS.has(String(parsed.recommendedCharacter))
          ? String(parsed.recommendedCharacter)
          : "aurelia",
        recommendedCamera: VALID_CAMERAS.has(String(parsed.recommendedCamera))
          ? String(parsed.recommendedCamera)
          : "hero",
        recommendedTheme: VALID_THEMES.has(String(parsed.recommendedTheme))
          ? String(parsed.recommendedTheme)
          : "indigo-cyan",
        accentHex: HEX_PATTERN.test(String(parsed.accentHex)) ? String(parsed.accentHex) : "#22D3EE",
        energy:
          typeof parsed.energy === "number" && Number.isFinite(parsed.energy)
            ? Math.max(0.25, Math.min(1, parsed.energy))
            : 0.72,
        directorSummary:
          typeof parsed.directorSummary === "string" ? parsed.directorSummary.trim().slice(0, 220) : "",
        captionSegments,
      };

      res.json(safeResult);
    } catch (err) {
      const mapped = extractGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Voice3D AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
