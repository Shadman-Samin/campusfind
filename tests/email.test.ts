import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import nodemailer from "nodemailer";

Object.assign(process.env, {
  NODE_ENV: "test", DOTENV_CONFIG_PATH: "missing-email-dotenv",
  APP_URL: "https://campus.example.test",
  SMTP_HOST: "smtp.example.test", SMTP_PORT: "587", SMTP_USER: "fixture",
  SMTP_PASS: "fixture-pass", SMTP_FROM: "CampusFind <alerts@example.test>",
});

const sent: Array<Record<string, unknown>> = [];
const transport: { sendMail: (message: Record<string, unknown>) => Promise<unknown> } = {
  sendMail: async (message) => { sent.push(message); },
};
mock.method(nodemailer, "createTransport", () => transport);

const { config } = await import("../src/config");
const { isMailEnabled, sendAlertEmail } = await import("../src/services/email");
after(() => mock.restoreAll());

test("enabled mail sends through the configured SMTP transport", async () => {
  assert.equal(isMailEnabled(), true);
  sent.length = 0;
  assert.equal(await sendAlertEmail("student@example.test", "Subject", "Body"), true);
  assert.deepEqual(sent, [{ from: config.smtp.from, to: "student@example.test", subject: "Subject", text: "Body" }]);
});

test("mail is disabled without a password and does not touch the transport", async () => {
  const pass = config.smtp.pass;
  config.smtp.pass = "";
  sent.length = 0;
  try {
    assert.equal(isMailEnabled(), false);
    assert.equal(await sendAlertEmail("student@example.test", "Subject", "Body"), false);
    assert.equal(sent.length, 0);
  } finally {
    config.smtp.pass = pass;
  }
});

test("delivery failures return false and log only the transport code", async (t) => {
  const logs: string[] = [];
  t.mock.method(console, "error", (...values: unknown[]) => { logs.push(values.map(String).join(" ")); });
  const original = transport.sendMail;
  transport.sendMail = async () => { throw Object.assign(new Error("private-transport-detail"), { code: "ETIMEDOUT" }); };
  try {
    assert.equal(await sendAlertEmail("private-recipient@example.test", "private-subject", "private-body"), false);
    assert.equal(logs.length, 1);
    assert.match(logs[0], /ETIMEDOUT/);
    assert.ok(!logs[0].includes("private-"));
  } finally {
    transport.sendMail = original;
  }
});
