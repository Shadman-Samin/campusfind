const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { pathToFileURL } = require('node:url');

(async () => {
  const parent = process.env.CAMPUSFIND_TEST_TMP || os.tmpdir();
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, 'campusfind-tests-'));
  const local = process.argv.includes('--local');
  const network=process.argv.includes('--network');
  const zones=process.argv.includes('--zones');
  const flags = process.argv.slice(2).filter((arg) => !['--local','--network','--zones'].includes(arg));
  try {
    const result = spawnSync(process.execPath, [
      '--expose-gc', '--import', 'tsx', '--test', '--test-concurrency=2', ...flags,
      ...(zones ? ['tests/recovery-zones.test.ts'] : network ? ['tests/network.test.ts'] : local ? ['tests/local-inference.test.ts', 'tests/matcher.test.ts'] : ['tests/domain-policy.test.ts', 'tests/media.test.ts', 'tests/migration.test.ts', 'tests/workflow.test.ts', 'tests/showcase.test.ts', 'tests/matcher.test.ts', 'tests/eval-metrics.test.ts', 'tests/rescore.test.ts', 'tests/pickup-code.test.ts', 'tests/production.test.ts', 'tests/item-edit.test.ts', 'tests/email.test.ts', 'tests/network.test.ts', 'tests/recovery-zones.test.ts', 'tests/ui-api.test.ts', 'tests/privacy-location.test.ts', 'tests/report-identity.test.ts']),
    ], { stdio: 'inherit', env: { ...process.env, CAMPUSFIND_TEST_TMP: root, NODE_ENV: 'test', DEMO_MODE: 'true', SHOWCASE_MODE: 'false', RENDER: '', VERCEL: '',
      DATABASE_URL: pathToFileURL(path.join(root, 'disposable.db')).href, DOTENV_CONFIG_PATH: path.join(root, 'missing-dotenv'),
      JWT_SECRET: randomBytes(32).toString('hex'), HANDOVER_KEY: randomBytes(32).toString('hex'), DATABASE_AUTH_TOKEN: '',
      SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '' } });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
  } finally {
    // Native handles and compiler subprocesses must exit before removing fixtures on Windows.
    await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
