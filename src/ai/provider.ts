import { config, IS_VERCEL } from "../config";
import { normalizeForEmbedding } from "./banglish";
import os from "node:os";
import path from "node:path";

export interface EmbeddingProvider {
  readonly name: string;
  readonly status: "configured" | "idle" | "loading" | "ready" | "fallback" | "unavailable";
  embedText(text: string): Promise<number[] | null>;
}

/**
 * 1. Google Gemini Embedding API (fast, serverless-friendly, excellent Bangla + English)
 */
class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini";
  readonly status = "configured" as const;
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async embedText(text: string): Promise<number[] | null> {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: normalizeForEmbedding(text) }] },
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { embedding?: { values?: number[] } };
      return data.embedding?.values ?? null;
    } catch {
      return null;
    }
  }
}

/**
 * 2. OpenAI Embedding API (serverless-friendly)
 */
class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly name = "openai";
  readonly status = "configured" as const;
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async embedText(text: string): Promise<number[] | null> {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: normalizeForEmbedding(text),
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
      return data.data?.[0]?.embedding ?? null;
    } catch {
      return null;
    }
  }
}

/**
 * 3. Local ONNX Multilingual Transformer via @huggingface/transformers (zero API keys)
 * Runs Xenova/paraphrase-multilingual-MiniLM-L12-v2 directly inside Node.js.
 */
class LocalTransformersProvider implements EmbeddingProvider {
  readonly name = "local-onnx";
  private extractorPromise: Promise<any> | null = null;
  private failed = false;
  private loaded = false;

  get status(): "idle" | "loading" | "ready" | "unavailable" {
    if (this.failed) return "unavailable";
    if (this.loaded) return "ready";
    return this.extractorPromise ? "loading" : "idle";
  }

  private async getExtractor() {
    if (this.failed) return null;
    if (!this.extractorPromise) {
      this.extractorPromise = (async () => {
        try {
          const { env, pipeline } = await import("@huggingface/transformers");
          // Vercel's deployment filesystem is read-only; keep downloaded model
          // files in the writable per-instance cache instead.
          if (IS_VERCEL) env.cacheDir = path.join(os.tmpdir(), "campusfind-model-cache");
          const extractor = await pipeline(
            "feature-extraction",
            "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
            { dtype: "q8" }
          );
          this.loaded = true;
          return extractor;
        } catch {
          console.warn("[AI] Local inference unavailable; matching is using the lexical fallback.");
          this.failed = true;
          return null;
        }
      })();
    }
    return this.extractorPromise;
  }

  async embedText(text: string): Promise<number[] | null> {
    const extractor = await this.getExtractor();
    if (!extractor) return null;
    try {
      const output = await extractor(normalizeForEmbedding(text), {
        pooling: "mean",
        normalize: true,
      });
      return Array.from(output.data as Float32Array);
    } catch {
      this.failed = true;
      console.warn("[AI] Local inference failed; matching is using the lexical fallback.");
      return null;
    }
  }
}

/**
 * 4. Built-in Lexical Fallback (returns null embedding so matcher uses concept+token similarity)
 */
class LexicalOnlyProvider implements EmbeddingProvider {
  readonly name = "lexical-crosslingual";
  readonly status = "fallback" as const;
  async embedText(): Promise<number[] | null> {
    return null;
  }
}

let cachedProvider: EmbeddingProvider | null = null;

export function getEmbeddingProvider(): EmbeddingProvider {
  if (cachedProvider) return cachedProvider;

  const mode = config.aiProvider;
  if (mode === "gemini" && config.geminiApiKey) {
    cachedProvider = new GeminiEmbeddingProvider(config.geminiApiKey);
  } else if (mode === "openai" && config.openaiApiKey) {
    cachedProvider = new OpenAIEmbeddingProvider(config.openaiApiKey);
  } else if (mode === "local") {
    cachedProvider = new LocalTransformersProvider();
  } else if (mode === "lexical") {
    cachedProvider = new LexicalOnlyProvider();
  } else {
    // "auto": pick best available for the current runtime
    if (config.geminiApiKey) {
      cachedProvider = new GeminiEmbeddingProvider(config.geminiApiKey);
    } else if (config.openaiApiKey) {
      cachedProvider = new OpenAIEmbeddingProvider(config.openaiApiKey);
    } else if (!IS_VERCEL) {
      cachedProvider = new LocalTransformersProvider();
    } else {
      cachedProvider = new LexicalOnlyProvider();
    }
  }

  return cachedProvider;
}

export function getEmbeddingProviderStatus() {
  const provider = getEmbeddingProvider();
  return { provider: provider.name, status: provider.status };
}
