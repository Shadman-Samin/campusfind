import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { HTTPException } from "hono/http-exception";
import sharp from "sharp";
import type { ProcessedMedia } from "../src/services/media";

describe("uploaded media", { concurrency: false }, () => {
  const originalCwd = process.cwd();
  const originalDotenvPath = process.env.DOTENV_CONFIG_PATH;
  let root: string;
  let media: typeof import("../src/services/media");
  let config: typeof import("../src/config").config;
  let originalStorageMode: string;
  let input: Buffer;
  let expectedPrivate: Buffer;
  let expectedMasked: Buffer;
  let invalid: Record<"empty" | "corrupt" | "truncated", Buffer>;

  before(async () => {
    const parent = process.env.CAMPUSFIND_TEST_TMP || os.tmpdir();
    assert.ok(fs.statSync(parent).isDirectory());
    root = fs.mkdtempSync(path.join(parent, "campusfind-media-"));
    process.chdir(root);
    process.env.DOTENV_CONFIG_PATH = path.join(root, "missing-dotenv-config");
    media = await import("../src/services/media");
    ({ config } = await import("../src/config"));
    originalStorageMode = config.storageMode;

    const width = 160;
    const height = 240;
    const pixels = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 3;
        pixels[offset] = (Math.floor(x / 16) + Math.floor(y / 16)) % 2 ? 25 : 225;
        pixels[offset + 1] = (x * 3) % 256;
        pixels[offset + 2] = (y * 5) % 256;
      }
    }
    input = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .withMetadata({ orientation: 6 })
      .png()
      .toBuffer();
    expectedPrivate = await sharp(input)
      .rotate()
      .resize(800, 600, { fit: "cover" })
      .jpeg({ quality: 82 })
      .toBuffer();
    expectedMasked = await sharp(expectedPrivate)
      .blur(20)
      .modulate({ brightness: 0.92 })
      .jpeg({ quality: 72 })
      .toBuffer();
    invalid = {
      empty: Buffer.alloc(0),
      corrupt: Buffer.from("not an image"),
      truncated: input.subarray(0, Math.floor(input.length / 2)),
    };
  });

  beforeEach(() => {
    config.storageMode = "disk";
    fs.rmSync(path.join(root, "uploads"), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  after(() => {
    if (config) config.storageMode = originalStorageMode;
    if (originalDotenvPath === undefined) delete process.env.DOTENV_CONFIG_PATH;
    else process.env.DOTENV_CONFIG_PATH = originalDotenvPath;
    process.chdir(originalCwd);
    // The parent runner owns final fixture removal after worker exit.
  });

  function files() {
    return ["public", "private"].flatMap((folder) => {
      const directory = path.join(root, "uploads", folder);
      return fs.existsSync(directory)
        ? fs.readdirSync(directory).map((filename) => `${folder}/${filename}`)
        : [];
    }).sort();
  }

  function uploadPath(url: string) {
    assert.ok(url.startsWith("/api/uploads/"));
    return path.join(root, url.slice("/api/".length));
  }

  function imageBytes(url: string) {
    const prefix = "data:image/jpeg;base64,";
    return url.startsWith(prefix)
      ? Buffer.from(url.slice(prefix.length), "base64")
      : fs.readFileSync(uploadPath(url));
  }

  function processingError(error: unknown) {
    assert.ok(error instanceof HTTPException);
    assert.equal(error.status, 400);
    assert.match(error.message, /image/i);
    assert.match(error.message, /process|valid/i);
    assert.doesNotMatch(error.message, /synthetic-mask-detail|libvips|Input buffer|unsupported image/i);
    assert.equal(JSON.parse(JSON.stringify({ error: error.message })).error, error.message);
    return true;
  }

  for (const mode of ["disk", "db"] as const) {
    for (const sensitive of [false, true]) {
      for (const kind of ["empty", "corrupt", "truncated"] as const) {
        test(`rejects ${kind} bytes before publication (${mode}, sensitive=${sensitive})`, async () => {
          config.storageMode = mode;
          await assert.rejects(media.processUploadedImage(invalid[kind], sensitive), processingError);
          assert.deepEqual(files(), []);
          assert.equal(fs.existsSync(path.join(root, "uploads")), false);
        });
      }

      test(`preserves the real JPEG pipeline (${mode}, sensitive=${sensitive})`, async () => {
        config.storageMode = mode;
        const result = await media.processUploadedImage(input, sensitive);
        if (mode === "db") {
          assert.match(result.publicImageUrl, /^data:image\/jpeg;base64,/);
          assert.match(result.privateImageUrl, /^data:image\/jpeg;base64,/);
          assert.deepEqual(files(), []);
        } else {
          const match = /^\/api\/uploads\/private\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})_orig\.jpg$/.exec(result.privateImageUrl);
          assert.ok(match);
          assert.equal(result.publicImageUrl, `/api/uploads/public/${match[1]}${sensitive ? "_masked" : ""}.jpg`);
          assert.equal(files().length, 2);
        }

        const privateBytes = imageBytes(result.privateImageUrl);
        const publicBytes = imageBytes(result.publicImageUrl);
        assert.deepEqual(privateBytes, expectedPrivate);
        assert.deepEqual(publicBytes, sensitive ? expectedMasked : expectedPrivate);
        for (const bytes of [privateBytes, publicBytes]) {
          const metadata = await sharp(bytes).metadata();
          assert.equal(metadata.format, "jpeg");
          assert.equal(metadata.width, 800);
          assert.equal(metadata.height, 600);
          assert.equal(metadata.orientation, undefined);
        }
        const privateRed = (await sharp(privateBytes).stats()).channels[0];
        assert.ok(privateRed.stdev > 60, "the private image must contain meaningful nonuniform pixels");
        if (sensitive) {
          const publicRed = (await sharp(publicBytes).stats()).channels[0];
          assert.ok(publicRed.stdev > 5, "the masked image must not be a uniform placeholder");
          assert.ok(publicRed.stdev < privateRed.stdev * 0.85, "masking must reduce pixel contrast");
          assert.ok(publicRed.mean < privateRed.mean, "masking must darken the image");
          assert.notDeepEqual(publicBytes, privateBytes);
        } else {
          assert.deepEqual(publicBytes, privateBytes);
        }
      });
    }

    test(`rejects mask failure after real private conversion (${mode})`, async (t) => {
      config.storageMode = mode;
      const maskFailure = new Error("synthetic-mask-detail: do not expose this native failure");
      const realToBuffer = sharp.prototype.toBuffer;
      let conversions = 0;
      let converted: Buffer | undefined;
      const mock = t.mock.method(sharp.prototype, "toBuffer", async function (this: sharp.Sharp, ...args: unknown[]) {
        conversions++;
        if (conversions === 2) throw maskFailure;
        const output = await Reflect.apply(realToBuffer, this, args);
        if (conversions === 1) {
          assert.ok(Buffer.isBuffer(output));
          converted = output;
        }
        return output;
      });
      try {
        await assert.rejects(media.processUploadedImage(input, true), (error) => {
          processingError(error);
          assert.equal((error as HTTPException).cause, maskFailure);
          return true;
        });
      } finally {
        mock.mock.restore();
      }
      assert.equal(conversions, 2);
      assert.deepEqual(converted, expectedPrivate);
      assert.deepEqual(files(), []);
      assert.equal(fs.existsSync(path.join(root, "uploads")), false);
    });
  }

  for (const failedFolder of ["public", "private"] as const) {
    test(`rolls back generated files after a partial ${failedFolder} write`, async (t) => {
      for (const folder of ["public", "private"]) {
        fs.mkdirSync(path.join(root, "uploads", folder), { recursive: true });
        fs.writeFileSync(path.join(root, "uploads", folder, "keep.txt"), "unrelated file");
      }
      const before = files();
      const writeFailure = Object.assign(new Error("test partial write failure"), { code: "ENOSPC" });
      const realWrite = fs.writeFileSync;
      const failedDirectory = path.join(root, "uploads", failedFolder);
      let partialBytes: Buffer | undefined;
      const mock = t.mock.method(fs, "writeFileSync", (...args: Parameters<typeof fs.writeFileSync>) => {
        if (path.dirname(String(args[0])) === failedDirectory) {
          assert.ok(Buffer.isBuffer(args[1]));
          realWrite(args[0], args[1].subarray(0, 32), args[2]);
          partialBytes = fs.readFileSync(args[0]);
          throw writeFailure;
        }
        return realWrite(...args);
      });
      try {
        await assert.rejects(media.processUploadedImage(input, true), (error) => {
          assert.equal(error, writeFailure);
          return true;
        });
      } finally {
        mock.mock.restore();
      }
      assert.deepEqual(partialBytes, (failedFolder === "public" ? expectedMasked : expectedPrivate).subarray(0, 32));
      assert.deepEqual(files(), before);
      for (const folder of ["public", "private"]) {
        assert.equal(fs.readFileSync(path.join(root, "uploads", folder, "keep.txt"), "utf8"), "unrelated file");
      }
    });
  }

  test("cleanup deletes only the generated pair and is idempotent", async () => {
    assert.equal(typeof media.cleanupUploadedImage, "function");
    for (const sensitive of [false, true]) {
      const keep = await media.processUploadedImage(input, !sensitive);
      const before = files();
      const result = await media.processUploadedImage(input, sensitive);
      assert.equal(media.cleanupUploadedImage(result), undefined);
      assert.deepEqual(files(), before);
      assert.equal(media.cleanupUploadedImage(result), undefined);
      assert.deepEqual(files(), before);
      assert.deepEqual(imageBytes(keep.privateImageUrl), expectedPrivate);
    }
  });

  test("cleanup of real data URIs is a no-op", async () => {
    assert.equal(typeof media.cleanupUploadedImage, "function");
    const keep = await media.processUploadedImage(input, false);
    const before = files();
    config.storageMode = "db";
    for (const sensitive of [false, true]) {
      const result = await media.processUploadedImage(input, sensitive);
      assert.equal(media.cleanupUploadedImage(result), undefined);
      assert.equal(media.cleanupUploadedImage(result), undefined);
      assert.deepEqual(files(), before);
      assert.deepEqual(imageBytes(result.publicImageUrl), sensitive ? expectedMasked : expectedPrivate);
    }
    assert.deepEqual(imageBytes(keep.privateImageUrl), expectedPrivate);
  });

  test("cleanup ignores unrelated, external, malformed and traversal URLs", async () => {
    assert.equal(typeof media.cleanupUploadedImage, "function");
    const result = await media.processUploadedImage(input, false);
    const id = path.basename(result.privateImageUrl).replace("_orig.jpg", "");
    for (const file of ["keep.jpg", "uploads/public/keep.jpg", "uploads/private/keep.jpg", `uploads/public/${id}_orig.jpg`, `uploads/private/${id}_masked.jpg`]) {
      fs.writeFileSync(path.join(root, file), "unrelated file");
    }
    const before = files();
    const invalidUrls: ProcessedMedia[] = [
      { publicImageUrl: "/api/uploads/public/keep.jpg", privateImageUrl: "/api/uploads/private/keep.jpg" },
      { publicImageUrl: `/api/uploads/public/${id}_orig.jpg`, privateImageUrl: `/api/uploads/private/${id}_masked.jpg` },
      { publicImageUrl: result.privateImageUrl, privateImageUrl: result.publicImageUrl },
      { publicImageUrl: `https://example.com${result.publicImageUrl}`, privateImageUrl: `https://example.com${result.privateImageUrl}` },
      { publicImageUrl: `${result.publicImageUrl}?download=1`, privateImageUrl: `${result.privateImageUrl}#download` },
      { publicImageUrl: `${result.publicImageUrl}\n`, privateImageUrl: `${result.privateImageUrl}\n` },
      { publicImageUrl: `/api/uploads/public/../private/${id}_orig.jpg`, privateImageUrl: `/api/uploads/private/../public/${id}.jpg` },
      { publicImageUrl: "/api/uploads/public/../../keep.jpg", privateImageUrl: "/api/uploads/private/..\\..\\keep.jpg" },
      { publicImageUrl: `/api/uploads/public/%2e%2e%2fprivate%2f${id}_orig.jpg`, privateImageUrl: result.privateImageUrl.replace(".jpg", "%2ejpg") },
      { publicImageUrl: uploadPath(result.publicImageUrl), privateImageUrl: uploadPath(result.privateImageUrl) },
    ];
    for (const urls of invalidUrls) {
      assert.equal(media.cleanupUploadedImage(urls), undefined);
      assert.deepEqual(files(), before);
      assert.equal(fs.readFileSync(path.join(root, "keep.jpg"), "utf8"), "unrelated file");
    }
    assert.deepEqual(imageBytes(result.privateImageUrl), expectedPrivate);
  });

  test("cleanup failure preserves the caller's original error and still attempts the other file", async (t) => {
    assert.equal(typeof media.cleanupUploadedImage, "function");
    const result = await media.processUploadedImage(input, true);
    const publicFile = uploadPath(result.publicImageUrl);
    const originalFailure = new Error("caller pre-commit failure");
    const realUnlink = fs.unlinkSync;
    const mock = t.mock.method(fs, "unlinkSync", (file: fs.PathLike) => {
      if (String(file) === publicFile) throw new Error("test unlink failure");
      return realUnlink(file);
    });
    try {
      assert.throws(() => {
        try {
          throw originalFailure;
        } catch (error) {
          media.cleanupUploadedImage(result);
          throw error;
        }
      }, (error) => {
        assert.equal(error, originalFailure);
        return true;
      });
      assert.equal(fs.existsSync(publicFile), true);
      assert.equal(fs.existsSync(uploadPath(result.privateImageUrl)), false);
    } finally {
      mock.mock.restore();
    }
    assert.equal(media.cleanupUploadedImage(result), undefined);
    assert.deepEqual(files(), []);
  });
});
