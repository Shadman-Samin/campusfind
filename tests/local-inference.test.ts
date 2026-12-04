import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

test("real local ONNX inference and Sharp sanitization coexist in one process", async () => {
  const originalCwd = process.cwd();
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-local-"));
  process.chdir(root);
  process.env.DOTENV_CONFIG_PATH = path.join(root, "missing-dotenv");
  process.env.AI_PROVIDER = "local";
  process.env.STORAGE_MODE = "db";
  process.env.GEMINI_API_KEY = "";
  process.env.OPENAI_API_KEY = "";
  try {
    // Load ONNX first, reproducing the native-library ordering on real server startup.
    const { getEmbedding } = await import("../src/ai/matcher");
    const { getEmbeddingProviderStatus } = await import("../src/ai/provider");
    const vector = await getEmbedding("Dummy black leather wallet near AB4 classroom door");
    assert.ok(Array.isArray(vector), "Local inference must generate a vector, not silently fall back");
    assert.equal(vector.length, 384);
    assert.ok(vector.every(Number.isFinite));
    assert.ok(vector.some((value) => value !== 0));
    assert.ok(Math.abs(vector.reduce((sum, value) => sum + value * value, 0) - 1) < 0.001);
    assert.deepEqual(getEmbeddingProviderStatus(), { provider: "local-onnx", status: "ready" });

    const sharp = (await import("sharp")).default;
    const image = await sharp({ create: { width: 100, height: 80, channels: 3, background: "#71513e" } }).png().toBuffer();
    const { processUploadedImage } = await import("../src/services/media");
    const media = await processUploadedImage(image, true);
    assert.match(media.publicImageUrl, /^data:image\/jpeg;base64,/);
    assert.notEqual(media.publicImageUrl, media.privateImageUrl);
    const metadata = await sharp(Buffer.from(media.publicImageUrl.split(",")[1], "base64")).metadata();
    assert.equal(metadata.width, 800);
    assert.equal(metadata.height, 600);
    assert.equal(metadata.format, "jpeg");
  } finally {
    process.chdir(originalCwd);
  }
});
