// Одноразовая авторизация Google для выгрузки рассылок в Google Docs.
// Запуск: node scripts/google-auth.mjs  (из папки webapp)
// Откроется браузер → выбери рабочий аккаунт → «Разрешить». Токен сохранится локально.

import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";
import path from "node:path";
import { google } from "googleapis";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const creds = JSON.parse(
  readFileSync(path.join(ROOT, "google-credentials.json"), "utf8")
).installed;

const PORT = 53682;
const REDIRECT = `http://localhost:${PORT}`;
const SCOPES = [
  "https://www.googleapis.com/auth/drive.file", // создавать готовые доки
  "https://www.googleapis.com/auth/drive.readonly", // читать приложенные доки/файлы
];

const oauth2 = new google.auth.OAuth2(
  creds.client_id,
  creds.client_secret,
  REDIRECT
);

const authUrl = oauth2.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: SCOPES,
});

const server = createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT);
  const code = u.searchParams.get("code");
  if (!code) {
    res.end("Нет кода авторизации.");
    return;
  }
  try {
    const { tokens } = await oauth2.getToken(code);
    writeFileSync(
      path.join(ROOT, "google-token.json"),
      JSON.stringify(tokens, null, 2)
    );
    res.end(
      "Готово! Доступ к Google Docs настроен. Закрой эту вкладку и вернись в приложение."
    );
    console.log("\n✅ Токен сохранён в google-token.json. Выгрузка в Google Docs готова.");
    setTimeout(() => process.exit(0), 500);
  } catch (e) {
    res.end("Ошибка: " + e.message);
    console.error(e);
  }
});

server.listen(PORT, () => {
  console.log(
    "Открываю браузер для входа в Google…\nЕсли не открылось — перейди вручную:\n" +
      authUrl +
      "\n"
  );
  exec(`open "${authUrl}"`);
});
