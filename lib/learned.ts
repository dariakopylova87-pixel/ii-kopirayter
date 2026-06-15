import fs from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "learned");
const FILE = path.join(DIR, "examples.json");

export type Example = {
  date: string;
  label?: string;
  channels?: string;
  type?: string;
  brief: string;
  letter: string;
};

export function readExamples(): Example[] {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as Example[];
  } catch {
    return [];
  }
}

export function addExample(ex: Example) {
  fs.mkdirSync(DIR, { recursive: true });
  const all = readExamples();
  all.push(ex);
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
  return all.length;
}

const MAX_INJECT = 6; // сколько последних эталонов подмешивать
const MAX_LETTER_CHARS = 4000;

/** Блок с отобранными продюсером эталонами для системного промпта. */
export function formatLearnedSection(): string {
  const all = readExamples();
  if (all.length === 0) return "";
  const recent = all.slice(-MAX_INJECT);
  const parts = recent.map((e, i) => {
    const letter =
      e.letter.length > MAX_LETTER_CHARS
        ? e.letter.slice(0, MAX_LETTER_CHARS) + "…[обрезано]"
        : e.letter;
    const head = `### Эталон ${i + 1}${e.label ? ` — ${e.label}` : ""}${
      e.channels ? ` [${e.channels}]` : ""
    }`;
    return `${head}\nБриф: ${e.brief.slice(0, 600)}\nУтверждённая рассылка:\n${letter}`;
  });
  return `## Отобранные продюсером удачные рассылки\n\nЭто эталоны нашего стиля и того, что реально утверждают и отправляют. Учись на них: перенимай структуру, тон, удачные ходы. Не копируй дословно факты из них — факты бери только из текущего брифа.\n\n${parts.join(
    "\n\n---\n\n"
  )}`;
}
