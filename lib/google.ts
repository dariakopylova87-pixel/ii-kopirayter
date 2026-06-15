import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { google } from "googleapis";

const ROOT = process.cwd();
const CRED = path.join(ROOT, "google-credentials.json");
const TOK = path.join(ROOT, "google-token.json");

/** OAuth-клиент из сохранённого токена. null — если доступ ещё не настроен. */
export function getOAuth() {
  if (!existsSync(TOK) || !existsSync(CRED)) return null;
  const creds = JSON.parse(readFileSync(CRED, "utf8")).installed;
  const token = JSON.parse(readFileSync(TOK, "utf8"));
  const o = new google.auth.OAuth2(
    creds.client_id,
    creds.client_secret,
    "http://localhost:53682"
  );
  o.setCredentials(token);
  return o;
}

/** Вытащить id Google-документов/таблиц/файлов из текста. */
export function extractDriveIds(text: string): string[] {
  const ids = new Set<string>();
  const patterns = [
    /https?:\/\/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/g,
    /https?:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/g,
    /https?:\/\/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/g,
    /https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/g,
    /https?:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/g,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) ids.add(m[1]);
  }
  return [...ids];
}

const MAX_CHARS = 20000;
const cache = new Map<string, { title: string; text: string }>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Auth = any;

/** Прочитать один Google-док/таблицу/файл как текст. */
export async function fetchDocText(
  fileId: string,
  auth: Auth
): Promise<{ title: string; text: string }> {
  const cached = cache.get(fileId);
  if (cached) return cached;

  const drive = google.drive({ version: "v3", auth });
  const meta = await drive.files.get({
    fileId,
    fields: "name, mimeType",
    supportsAllDrives: true,
  });
  const mime = meta.data.mimeType || "";
  const title = meta.data.name || "";
  let text = "";

  if (mime === "application/vnd.google-apps.document") {
    try {
      const r = await drive.files.export(
        { fileId, mimeType: "text/markdown" },
        { responseType: "text" }
      );
      text = r.data as unknown as string;
    } catch {
      const r = await drive.files.export(
        { fileId, mimeType: "text/plain" },
        { responseType: "text" }
      );
      text = r.data as unknown as string;
    }
  } else if (mime === "application/vnd.google-apps.spreadsheet") {
    // читаем ВСЕ вкладки таблицы
    const sheets = google.sheets({ version: "v4", auth });
    const ss = await sheets.spreadsheets.get({
      spreadsheetId: fileId,
      fields: "sheets.properties.title",
    });
    const titles = (ss.data.sheets || [])
      .map((s) => s.properties?.title)
      .filter(Boolean) as string[];
    const parts: string[] = [];
    for (const t of titles) {
      const r = await sheets.spreadsheets.values.get({
        spreadsheetId: fileId,
        range: `'${t}'`,
      });
      const rows = (r.data.values || []) as string[][];
      parts.push(
        `### Лист: ${t}\n` + rows.map((row) => row.join(" | ")).join("\n")
      );
    }
    text = parts.join("\n\n");
  } else {
    const r = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "text" }
    );
    text = r.data as unknown as string;
  }

  if (text.length > MAX_CHARS) {
    text = text.slice(0, MAX_CHARS) + "\n…[документ обрезан]";
  }
  const result = { title, text };
  cache.set(fileId, result);
  return result;
}

/**
 * Собрать содержимое приложенных документов, ИДЯ ПО ССЫЛКАМ внутри них
 * (документ → таблица внутри него → …) на заданную глубину.
 */
export async function collectAttachedDocs(
  rootText: string,
  maxDepth = 3,
  maxDocs = 12
): Promise<{ title: string; text: string }[]> {
  const rootIds = extractDriveIds(rootText);
  if (rootIds.length === 0) return [];

  const auth = getOAuth();
  if (!auth) throw new Error("NO_AUTH");

  const results: { title: string; text: string }[] = [];
  const visited = new Set<string>();
  let frontier = rootIds;
  let depth = 0;

  while (frontier.length && depth < maxDepth && results.length < maxDocs) {
    const next: string[] = [];
    for (const id of frontier) {
      if (visited.has(id) || results.length >= maxDocs) continue;
      visited.add(id);
      try {
        const doc = await fetchDocText(id, auth);
        results.push(doc);
        // ищем вложенные ссылки внутри только что прочитанного документа
        for (const nid of extractDriveIds(doc.text)) {
          if (!visited.has(nid)) next.push(nid);
        }
      } catch (e) {
        const err = e as { message?: string };
        results.push({
          title: "",
          text: `[Не удалось открыть документ ${id}: ${err.message || "ошибка"}]`,
        });
      }
    }
    frontier = next;
    depth++;
  }
  return results;
}
