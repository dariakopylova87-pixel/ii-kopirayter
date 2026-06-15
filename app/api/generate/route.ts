import { NextRequest } from "next/server";
import { streamGenerate, type ChatMessage } from "@/lib/generate";
import { extractDriveIds, collectAttachedDocs } from "@/lib/google";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Подставляет содержимое приложенных Google-документов (и вложенных в них ссылок) в текст сообщений. */
async function enrich(messages: ChatMessage[]): Promise<ChatMessage[]> {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (m.role !== "user" || extractDriveIds(m.content).length === 0) {
      out.push(m);
      continue;
    }
    try {
      const docs = await collectAttachedDocs(m.content);
      let extra = "";
      for (const d of docs) {
        extra += `\n\n--- Содержимое приложенного документа${
          d.title ? ` «${d.title}»` : ""
        } ---\n${d.text}`;
      }
      out.push({ ...m, content: m.content + extra });
    } catch (e) {
      const err = e as { message?: string };
      const note =
        err.message === "NO_AUTH"
          ? "\n\n[Не удалось открыть приложенные Google-документы: доступ к чтению не настроен.]"
          : `\n\n[Не удалось открыть приложенные документы: ${err.message || "ошибка"}.]`;
      out.push({ ...m, content: m.content + note });
    }
  }
  return out;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const messages = body?.messages as ChatMessage[] | undefined;
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "Пустой запрос." }, { status: 400 });
  }

  const encoder = new TextEncoder();

  const rs = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const enriched = await enrich(messages);
        const stream = streamGenerate(enriched);
        stream.on("text", (delta) => {
          controller.enqueue(encoder.encode(delta));
        });
        await stream.finalMessage();
        controller.close();
      } catch (e: unknown) {
        const err = e as { status?: number; message?: string };
        const msg =
          err.status === 401
            ? "Неверный или отсутствующий API-ключ Anthropic."
            : err.status === 429
              ? "Слишком много запросов или закончился баланс API. Проверь баланс на console.anthropic.com."
              : err.message || "Ошибка генерации.";
        controller.enqueue(encoder.encode(`\n\n⚠️ ${msg}`));
        controller.close();
      }
    },
  });

  return new Response(rs, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
