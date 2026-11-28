import nodemailer, { type Transporter } from "nodemailer";
import { config } from "../config";

let transporter: Transporter | null = null;

export function isMailEnabled() {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
}

function getTransporter() {
  if (!isMailEnabled()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    });
  }
  return transporter;
}

export async function sendAlertEmail(to: string, subject: string, text: string) {
  const mailer = getTransporter();
  if (!mailer) return false;
  try {
    await mailer.sendMail({
      from: config.smtp.from,
      to,
      subject,
      text,
    });
    return true;
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    console.error("[Email Alert] Delivery failed.", typeof code === "string" ? code : "UNKNOWN");
    return false;
  }
}
