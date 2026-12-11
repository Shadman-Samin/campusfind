const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const workspace = path.resolve(__dirname, "..");
const local = process.argv.includes("--local");
const beacon = process.argv.includes("--beacon");
const logDir =
  process.env.CAMPUSFIND_TEST_TMP ||
  (fs.existsSync("E:/Temp_User/opencode") ? "E:/Temp_User/opencode" : os.tmpdir());
fs.mkdirSync(logDir, { recursive: true });
const logFile = path.join(logDir, `campusfind-browser-runner-${Date.now()}.log`);

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(url, server, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Test server exited early (code ${server.exitCode}). See ${logFile}`);
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return await response.json();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Test server did not become healthy within ${timeoutMs}ms. See ${logFile}`);
}

function runChild(command, args, env, onChild) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: workspace, env, stdio: "inherit" });
    if (onChild) onChild(child);
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
}

(async () => {
  const port = Number(process.env.CAMPUSFIND_TEST_PORT) || (await freePort());
  const baseURL = `http://127.0.0.1:${port}`;
  const defaultNodeModules = "E:/Temp_User/opencode/node_modules";
  const nodePath =
    process.env.NODE_PATH ||
    (fs.existsSync(path.join(defaultNodeModules, "playwright")) ? defaultNodeModules : "");
  const env = {
    ...process.env,
    CAMPUSFIND_TEST_TMP: logDir,
    CAMPUSFIND_TEST_PORT: String(port),
    CAMPUSFIND_BROWSER_AI: local ? "local" : "lexical",
    // Beacon shares the campus shell; its gate boots the real disposable demo.
    CAMPUSFIND_BROWSER_SUITE: beacon ? "beacon" : "unified",
    ...(nodePath ? { NODE_PATH: nodePath } : {}),
  };

  let server;
  let browser;
  let log;
  let closed;
  const fixtures = fs.mkdtempSync(path.join(logDir, "campusfind-browser-data-"));
  const timeoutMs = Number(process.env.CAMPUSFIND_BROWSER_TIMEOUT_MS || 20 * 60 * 1000);
  const watchdog = setTimeout(() => {
    console.error(`Browser verification timed out after ${timeoutMs}ms`);
    try { browser?.kill(); } catch {}
    try { server?.kill(); } catch {}
  }, timeoutMs);

  try {
    log = fs.createWriteStream(logFile, { flags: "a" });
    server = spawn(
      process.execPath,
      ["--expose-gc", "--import", "tsx", beacon ? "src/demo.ts" : "tests/serve-browser.ts"],
      { cwd: workspace, env: { ...env, CAMPUSFIND_TEST_TMP: fixtures,
        ...(beacon ? { CAMPUSFIND_DEMO_PORT: String(port), AI_PROVIDER: local ? "local" : "lexical",
          NODE_ENV: "development", ENV: "", VERCEL_ENV: "", VERCEL: "", RENDER: "" } : {})
      }, stdio: ["ignore", "pipe", "pipe"] }
    );
    closed = new Promise((resolve) => server.once("close", resolve));
    server.stdout.pipe(log, { end: false });
    server.stderr.pipe(log, { end: false });
    server.stdout.on("data", (chunk) => process.stdout.write(`[server] ${chunk}`));
    server.stderr.on("data", (chunk) => process.stdout.write(`[server:err] ${chunk}`));

    const health = await waitForHealth(baseURL, server);
    if (health.aiProvider !== (local ? "local-onnx" : "lexical-crosslingual")) throw new Error("Unexpected browser test provider");
    if (local && health.aiStatus !== "ready") throw new Error("Local inference silently fell back during showcase preparation");
    if (local && !beacon) {
      const response = await fetch(`${baseURL}/__test__/snapshot`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Cannot verify showcase embeddings");
      const snapshot = await response.json();
      if (snapshot.reports !== 120 || snapshot.embeddedReports !== snapshot.reports
        || JSON.stringify(snapshot.dimensions) !== "[384]" || !snapshot.finite || !snapshot.nonZero) {
        throw new Error("Every prepared showcase report must persist a finite, nonzero 384-dimensional embedding");
      }
      console.log(`Verified local showcase embeddings: ${snapshot.embeddedReports} reports, 384 dimensions`);
    }
    console.log(`Test server ready at ${baseURL}: ${JSON.stringify(health)}`);

    const result = await runChild(
      process.execPath,
      [process.argv.includes("--network") ? "tests/network-browser.cjs" : "tests/unified-browser.cjs"],
      { ...env, CAMPUSFIND_TEST_URL: baseURL, CAMPUSFIND_BASELINE: process.argv.includes('--baseline') ? 'true' : '' },
      (child) => { browser = child; }
    );
    if (result.code !== 0) {
      throw new Error(`Browser flow failed (code ${result.code}, signal ${result.signal}). See ${logFile}`);
    }
    console.log(`Browser flow passed. Server log: ${logFile}`);
  } finally {
    clearTimeout(watchdog);
    if (server && server.exitCode === null && server.signalCode === null) {
      const stop = setTimeout(() => server.kill("SIGKILL"), 6000);
      try {
        if (beacon) server.kill("SIGTERM");
        else await fetch(`${baseURL}/__test__/shutdown`, { method: "POST", signal: AbortSignal.timeout(4000) }).catch(() => {});
        await closed;
      } finally { clearTimeout(stop); }
    }
    log?.end();
    // The parent owns exactly this directory, even if a native handle prevented child cleanup.
    await fs.promises.rm(fixtures, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
