import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"] as const;
type VoiceName = (typeof ALLOWED_VOICES)[number];

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function isValidVoice(value: unknown): value is VoiceName {
  return typeof value === "string" && (ALLOWED_VOICES as readonly string[]).includes(value);
}

function hasExpressiveTags(text: string): boolean {
  return /<(laugh|gasp|breath)>|\|[^|]+\|/i.test(text);
}

function formatTtsError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: "Konfigurasi API belum tersedia di server. Periksa panel Settings > Secrets.",
    };
  }
  if (lower.includes("403") || lower.includes("permission_denied") || lower.includes("api_key_invalid")) {
    return {
      status: 403,
      message: "Kunci API tidak valid atau tidak memiliki izin. Periksa panel Settings > Secrets.",
    };
  }
  if (lower.includes("429") || lower.includes("resource_exhausted")) {
    return {
      status: 429,
      message: "Batas penggunaan API tercapai sementara. Silakan coba lagi beberapa saat lagi.",
    };
  }
  if (lower.includes("400") || lower.includes("invalid_argument")) {
    return {
      status: 400,
      message: "Format teks atau pengaturan suara tidak valid. Periksa kembali naskah Anda.",
    };
  }
  return {
    status: 500,
    message: "Gagal menghasilkan audio. Silakan coba lagi.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.post("/api/tts/single", async (req, res) => {
    try {
      const body = req.body ?? {};
      const text = typeof body.text === "string" ? body.text.trim() : "";
      const voiceName = body.voiceName;
      const style = typeof body.style === "string" ? body.style.trim() : "";
      const modelPreference = body.model === "expressive" ? "expressive" : "standard";

      if (!text) {
        res.status(400).json({ error: "Teks naskah tidak boleh kosong." });
        return;
      }
      if (text.length > 5000) {
        res.status(400).json({ error: "Panjang teks maksimal 5.000 karakter per proses." });
        return;
      }
      if (!isValidVoice(voiceName)) {
        res.status(400).json({ error: "Pilihan suara tidak valid." });
        return;
      }
      if (style.length > 240) {
        res.status(400).json({ error: "Deskripsi gaya bicara maksimal 240 karakter." });
        return;
      }

      const useExpressive = modelPreference === "expressive" || hasExpressiveTags(text);
      const selectedModel = useExpressive ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

      const part: { text: string; speechMetadata?: { style: string } } = { text };
      if (style) {
        part.speechMetadata = { style };
      }

      const response = await ttsAi.models.generateContent({
        model: selectedModel,
        contents: [
          {
            role: "user",
            parts: [part],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        res.status(502).json({ error: "Model tidak mengembalikan data audio. Coba ubah teks Anda." });
        return;
      }

      res.json({
        audioBase64: inlineData.data,
        mimeType: inlineData.mimeType || "audio/wav",
        model: selectedModel,
      });
    } catch (err) {
      console.error("TTS single error:", err);
      const formatted = formatTtsError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/tts/dialogue", async (req, res) => {
    try {
      const body = req.body ?? {};
      const speakersRaw = Array.isArray(body.speakers) ? body.speakers : [];
      const turnsRaw = Array.isArray(body.turns) ? body.turns : [];

      if (speakersRaw.length !== 2) {
        res.status(400).json({ error: "Mode dialog membutuhkan tepat 2 pembicara." });
        return;
      }

      const speakers: Array<{ name: string; voiceName: VoiceName; style: string }> = [];
      for (let i = 0; i < 2; i++) {
        const s = speakersRaw[i] ?? {};
        const name = typeof s.name === "string" ? s.name.trim() : "";
        const style = typeof s.style === "string" ? s.style.trim() : "";
        if (!name || name.length > 40) {
          res.status(400).json({ error: `Nama pembicara ${i + 1} wajib diisi (maks 40 karakter).` });
          return;
        }
        if (!isValidVoice(s.voiceName)) {
          res.status(400).json({ error: `Pilihan suara pembicara ${i + 1} tidak valid.` });
          return;
        }
        if (style.length > 200) {
          res.status(400).json({ error: `Gaya bicara pembicara ${i + 1} maksimal 200 karakter.` });
          return;
        }
        speakers.push({ name, voiceName: s.voiceName, style });
      }

      if (speakers[0].name.toLowerCase() === speakers[1].name.toLowerCase()) {
        res.status(400).json({ error: "Nama Pembicara 1 dan Pembicara 2 harus berbeda." });
        return;
      }

      const validTurns: Array<{ speakerIndex: 0 | 1; text: string }> = [];
      let totalChars = 0;
      for (const t of turnsRaw) {
        const speakerIndex = t?.speakerIndex === 1 ? 1 : 0;
        const text = typeof t?.text === "string" ? t.text.trim() : "";
        if (text) {
          totalChars += text.length;
          validTurns.push({ speakerIndex, text });
        }
      }

      if (validTurns.length === 0) {
        res.status(400).json({ error: "Tambahkan minimal satu baris dialog yang berisi teks." });
        return;
      }
      if (validTurns.length > 40) {
        res.status(400).json({ error: "Maksimal 40 baris dialog per proses." });
        return;
      }
      if (totalChars > 5000) {
        res.status(400).json({ error: "Total panjang naskah dialog maksimal 5.000 karakter." });
        return;
      }

      const parts = validTurns.map((turn) => {
        const speaker = speakers[turn.speakerIndex];
        const speechMetadata: { speaker: string; style?: string } = {
          speaker: speaker.name,
        };
        if (speaker.style) {
          speechMetadata.style = speaker.style;
        }
        return {
          text: `${speaker.name}: ${turn.text}`,
          speechMetadata,
        };
      });

      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [
          {
            role: "user",
            parts,
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: speakers.map((speaker) => ({
                speaker: speaker.name,
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: speaker.voiceName },
                },
              })),
            },
          },
        },
      });

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        res.status(502).json({ error: "Model tidak mengembalikan data audio dialog. Coba periksa naskah Anda." });
        return;
      }

      res.json({
        audioBase64: inlineData.data,
        mimeType: inlineData.mimeType || "audio/wav",
        model: "gemini-3.8-flash-tts",
      });
    } catch (err) {
      console.error("TTS dialogue error:", err);
      const formatted = formatTtsError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
