import { NextRequest } from "next/server";
import { addExample } from "@/lib/learned";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { brief, letter, label, channels, type } = body || {};
    if (!letter || typeof letter !== "string") {
      return Response.json({ error: "Нечего сохранять." }, { status: 400 });
    }
    const count = addExample({
      date: new Date().toISOString(),
      label: typeof label === "string" ? label.slice(0, 120) : undefined,
      channels: typeof channels === "string" ? channels : undefined,
      type: typeof type === "string" ? type : undefined,
      brief: typeof brief === "string" ? brief.slice(0, 2000) : "",
      letter,
    });
    return Response.json({ ok: true, count });
  } catch (e: unknown) {
    const err = e as { message?: string };
    return Response.json(
      { error: err.message || "Не удалось сохранить." },
      { status: 500 }
    );
  }
}
