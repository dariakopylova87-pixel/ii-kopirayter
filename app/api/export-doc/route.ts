import { NextRequest } from "next/server";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { google } from "googleapis";

export const runtime = "nodejs";

const ROOT = process.cwd();
const FOLDER_ID =
  process.env.GOOGLE_DRIVE_FOLDER_ID || "12eG8Zea_vd5o8pkbFhoJp-fgCDBtMli0";

export async function POST(req: NextRequest) {
  try {
    const { markdown, title } = await req.json();
    if (!markdown || typeof markdown !== "string") {
      return Response.json({ error: "Нечего выгружать." }, { status: 400 });
    }

    const credPath = path.join(ROOT, "google-credentials.json");
    const tokPath = path.join(ROOT, "google-token.json");

    if (!existsSync(tokPath)) {
      return Response.json(
        {
          error:
            "Выгрузка в Google Docs не настроена. Запусти один раз в терминале: cd ~/course/ai-copywriter/webapp && node scripts/google-auth.mjs",
        },
        { status: 400 }
      );
    }

    const creds = JSON.parse(readFileSync(credPath, "utf8")).installed;
    const token = JSON.parse(readFileSync(tokPath, "utf8"));

    const oauth2 = new google.auth.OAuth2(
      creds.client_id,
      creds.client_secret,
      "http://localhost:53682"
    );
    oauth2.setCredentials(token);

    const drive = google.drive({ version: "v3", auth: oauth2 });
    const res = await drive.files.create({
      requestBody: {
        name: title || "Рассылка — ИИ-копирайтер",
        mimeType: "application/vnd.google-apps.document",
        parents: FOLDER_ID ? [FOLDER_ID] : undefined,
      },
      media: { mimeType: "text/markdown", body: Readable.from([markdown]) },
      fields: "id, webViewLink",
    });

    return Response.json({ link: res.data.webViewLink });
  } catch (e: unknown) {
    console.error("export-doc error:", e);
    const err = e as { message?: string };
    return Response.json(
      { error: err.message || "Ошибка выгрузки в Google Docs." },
      { status: 500 }
    );
  }
}
