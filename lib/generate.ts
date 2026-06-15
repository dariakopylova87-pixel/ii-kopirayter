import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { formatLearnedSection } from "./learned";

/** Папка со «знаниями» — системный промпт + база. */
const KNOWLEDGE_DIR = path.join(process.cwd(), "knowledge");

function read(name: string): string {
  return fs.readFileSync(path.join(KNOWLEDGE_DIR, name), "utf8");
}

/** Собираем единый системный промпт: «мозг» + база знаний. Кэшируем в памяти процесса. */
let cachedSystem: string | null = null;
function buildSystem(): string {
  if (cachedSystem) return cachedSystem;
  const promt = read("sistemnyy-promt.txt");
  const pravila = read("pravila-kratko.md");
  const produkty = read("produkty-i-ca-zerocoder.md");
  const golosKlienta = read("golos-klienta.md");
  const obraztsy = read("obraztsy-rassylok.md");

  cachedSystem = `${promt}

=== БАЗА ЗНАНИЙ ===

## Правила копирайтинга (аналитика того, что лучше всего открывают на нашей базе)

${pravila}

## Продукты и целевые аудитории Зерокодера

${produkty}

## Голос клиента (реальные боли и формулировки из звонков базы)

${golosKlienta}

## Образцы наших удачных рассылок (эталоны стиля)

${obraztsy}
`;
  return cachedSystem;
}

const client = new Anthropic(); // ключ из ANTHROPIC_API_KEY
export const MODEL = "claude-opus-4-8";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Потоковая генерация — возвращает SDK-стрим (текст приходит по частям). */
export function streamGenerate(messages: ChatMessage[]) {
  const staticSystem = buildSystem(); // большой статичный блок (кэшируется)
  const learned = formatLearnedSection(); // отобранные эталоны (читаются свежими)

  const system: Anthropic.TextBlockParam[] = [
    {
      type: "text",
      text: staticSystem,
      cache_control: { type: "ephemeral" },
    },
  ];
  if (learned) {
    system.push({ type: "text", text: learned });
  }

  return client.messages.stream({
    model: MODEL,
    max_tokens: 12000,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium" }, // средняя глубина — баланс скорости и качества
    system,
    messages,
  });
}
