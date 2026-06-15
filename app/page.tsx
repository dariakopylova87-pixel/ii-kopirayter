"use client";

import { useState } from "react";
import Dropdown from "./Dropdown";

/* ——— справочники для выпадающих списков ——— */

const SENDERS = ["Кирилл Пшинник", "Зерокодер", "Свой вариант"];

const AUDIENCES = [
  "Новички в ИИ — для жизни и быта",
  "Специалисты не из IT",
  "Желающие заработать / сменить профессию",
  "Предприниматели и руководители",
  "Инвесторы / финансы",
  "Родители — детское направление",
  "Будет описано в информации об активности",
  "Свой вариант",
];

const CHANNELS = [
  { id: "email", label: "Email" },
  { id: "kanal", label: "Канал (Telegram + MAX)" },
  { id: "bot", label: "Бот (Telegram / VK / MAX)" },
];

const TYPES = ["Анонс", "Продажа", "Контентная"];

type Msg = { role: "user" | "assistant"; content: string };
type DocState = { loading: boolean; link: string | null; error: string | null };

export default function Home() {
  const [sender, setSender] = useState(SENDERS[0]);
  const [senderCustom, setSenderCustom] = useState("");
  const [audiences, setAudiences] = useState<string[]>([]);
  const [audienceCustom, setAudienceCustom] = useState("");
  const [channels, setChannels] = useState<string[]>(["email"]);
  const [type, setType] = useState(TYPES[0]);
  const [activity, setActivity] = useState("");
  const [count, setCount] = useState("");
  const [countDetails, setCountDetails] = useState("");
  const [extra, setExtra] = useState("");

  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [followup, setFollowup] = useState("");
  const [doc, setDoc] = useState<DocState>({
    loading: false,
    link: null,
    error: null,
  });

  const toggleChannel = (id: string) =>
    setChannels((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );

  /** Запрос к ИИ с полной историей диалога — текст приходит потоком. */
  async function runGenerate(next: Msg[]) {
    setError(null);
    setDoc({ loading: false, link: null, error: null });
    setSaved(false);
    setMessages(next);
    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });

      if (!res.ok || !res.body) {
        let msg = "Ошибка генерации.";
        try {
          const data = await res.json();
          msg = data.error || msg;
        } catch {}
        setError(msg);
        return;
      }

      // читаем поток и наполняем ответ по мере поступления
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      setMessages([...next, { role: "assistant", content: "" }]);
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages([...next, { role: "assistant", content: acc }]);
      }
    } catch {
      setError("Соединение прервалось. Попробуй ещё раз.");
    } finally {
      setLoading(false);
    }
  }

  /** Старт: собрать бриф из формы и начать новый диалог. */
  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (channels.length === 0) {
      setError("Выбери хотя бы один канал.");
      return;
    }
    if (!activity.trim()) {
      setError("Заполни поле «Информация об активности».");
      return;
    }

    const today = new Date().toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    const finalSender = sender === "Свой вариант" ? senderCustom : sender;
    const finalAudience = audiences
      .map((a) => (a === "Свой вариант" ? audienceCustom : a))
      .filter(Boolean)
      .join("; ");
    const channelLabels = channels
      .map((id) => CHANNELS.find((c) => c.id === id)?.label)
      .join(", ");

    const brief = [
      `Сегодняшняя дата: ${today}. Срочность («ЗАВТРА», «сегодня») используй только если она реально соответствует датам из брифа.`,
      "",
      "Бриф рассылки:",
      `- Отправитель: ${finalSender || "—"}`,
      `- ЦА: ${finalAudience || "не указана"}`,
      `- Каналы: ${channelLabels}`,
      `- Тип: ${type}`,
      `- Информация об активности: ${activity}`,
      count ? `- Кол-во писем: ${count}` : null,
      countDetails ? `- По письмам: ${countDetails}` : null,
      extra ? `- Дополнительно: ${extra}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    runGenerate([{ role: "user", content: brief }]);
  };

  const sendFollowup = () => {
    if (loading || !followup.trim()) return;
    const next: Msg[] = [...messages, { role: "user", content: followup.trim() }];
    setFollowup("");
    runGenerate(next);
  };

  const regenerate = () => {
    if (loading) return;
    runGenerate([
      ...messages,
      {
        role: "user",
        content:
          "Дай другой вариант — другой заход, хук и структура, не косметические правки.",
      },
    ]);
  };

  const adaptChannels = () => {
    if (loading) return;
    runGenerate([
      ...messages,
      {
        role: "user",
        content:
          "Утверждаю email. Теперь адаптируй утверждённое письмо под остальные выбранные каналы (kanal — пост для telegram/max-канала, bot — сообщение бота) по нашим форматам.",
      },
    ]);
  };

  const saveExample = async () => {
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    const brief = messages.find((m) => m.role === "user")?.content || "";
    if (!lastAssistant) return;
    const channelLabels = channels
      .map((id) => CHANNELS.find((c) => c.id === id)?.label)
      .join(", ");
    try {
      const res = await fetch("/api/save-example", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief,
          letter: lastAssistant.content,
          label: activity.slice(0, 80),
          channels: channelLabels,
          type,
        }),
      });
      if (res.ok) setSaved(true);
    } catch {}
  };

  const exportDoc = async () => {
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    if (!lastAssistant) return;
    setDoc({ loading: true, link: null, error: null });
    try {
      const res = await fetch("/api/export-doc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          markdown: lastAssistant.content,
          title: "Рассылка — " + new Date().toLocaleDateString("ru-RU"),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDoc({ loading: false, link: null, error: data.error });
      } else {
        setDoc({ loading: false, link: data.link, error: null });
        window.open(data.link, "_blank");
      }
    } catch {
      setDoc({ loading: false, link: null, error: "Не удалось выгрузить." });
    }
  };

  const lastIsAssistant =
    messages.length > 0 && messages[messages.length - 1].role === "assistant";

  return (
    <main className="flex-1 w-full px-6 py-12 sm:py-16">
      <div className="mx-auto w-full max-w-4xl">
        {/* ——— шапка ——— */}
        <header className="rise mb-9">
          <h1
            className="title-xl"
            style={{ fontSize: "clamp(2.1rem, 5vw, 3rem)" }}
          >
            ИИ-копирайтер
          </h1>
          <p
            className="mt-2.5 text-[16px] leading-snug max-w-xl"
            style={{ color: "var(--text-2)" }}
          >
            Заполни бриф — получи рассылку.
            <br />
            Сначала email, а после утверждения — адаптирую под остальные
            каналы.
          </p>
        </header>

        <form onSubmit={handleStart}>
          {/* ——— основная карточка ——— */}
          <div className="rise" style={{ animationDelay: "60ms" }}>
            <div className="section-label">Бриф рассылки</div>
            <div className="card">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-7">
                {/* Отправитель */}
                <div>
                  <label className="field-cap">
                    Отправитель<span className="req">*</span>
                  </label>
                  <Dropdown
                    options={SENDERS}
                    selected={[sender]}
                    onChange={(a) => setSender(a[0] ?? SENDERS[0])}
                  />
                  {sender === "Свой вариант" && (
                    <input
                      className="input mt-2.5"
                      placeholder="Кто отправитель"
                      value={senderCustom}
                      onChange={(e) => setSenderCustom(e.target.value)}
                    />
                  )}
                </div>

                {/* ЦА — множественный выбор */}
                <div>
                  <label className="field-cap">
                    Целевая аудитория<span className="req">*</span>
                    <span className="opt">можно несколько</span>
                  </label>
                  <Dropdown
                    options={AUDIENCES}
                    selected={audiences}
                    onChange={setAudiences}
                    multiple
                    placeholder="Выбрать сегменты"
                  />
                  {audiences.includes("Свой вариант") && (
                    <textarea
                      className="textarea mt-2.5"
                      rows={4}
                      placeholder="Опиши сегмент или несколько сегментов"
                      value={audienceCustom}
                      onChange={(e) => setAudienceCustom(e.target.value)}
                    />
                  )}
                </div>

                {/* Каналы */}
                <div>
                  <label className="field-cap">
                    Каналы<span className="req">*</span>
                    <span className="opt">можно несколько</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CHANNELS.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        className="chip"
                        data-on={channels.includes(c.id)}
                        onClick={() => toggleChannel(c.id)}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Тип */}
                <div>
                  <label className="field-cap">
                    Тип рассылки<span className="req">*</span>
                  </label>
                  <div className="seg">
                    {TYPES.map((t) => (
                      <button
                        type="button"
                        key={t}
                        className="seg-btn"
                        data-on={type === t}
                        onClick={() => setType(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Информация об активности */}
                <div className="md:col-span-2">
                  <label className="field-cap">
                    Информация об активности<span className="req">*</span>
                  </label>
                  <textarea
                    className="textarea"
                    rows={4}
                    placeholder="Ссылка на лендинг / гугл-док с программой, или опиши, о чём рассылка и куда ведём"
                    value={activity}
                    onChange={(e) => setActivity(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ——— опциональная карточка ——— */}
          <div className="rise mt-7" style={{ animationDelay: "120ms" }}>
            <div className="section-label">Необязательно</div>
            <div className="card">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-7">
                <div>
                  <label className="field-cap">Кол-во писем</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    placeholder="напр. 3"
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-cap">Конкретика по письмам</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="1 — прогрев, 2 — оффер, 3 — дедлайн"
                    value={countDetails}
                    onChange={(e) => setCountDetails(e.target.value)}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="field-cap">Дополнительно</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="Дата, спикер, бонусы, нестандартные пожелания"
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ——— кнопка старта ——— */}
          <div className="rise mt-8" style={{ animationDelay: "180ms" }}>
            <button type="submit" className="btn-primary" disabled={loading}>
              {messages.length ? "Начать заново" : "Сгенерировать рассылку"}
            </button>
          </div>
        </form>

        {/* ——— ошибка ——— */}
        {error && (
          <div className="rise mt-7">
            <div className="card" style={{ borderLeft: "3px solid #d9534f" }}>
              <p className="text-[14.5px]" style={{ color: "#b02a37" }}>
                {error}
              </p>
            </div>
          </div>
        )}

        {/* ——— диалог ——— */}
        {messages.length > 0 && (
          <div className="mt-8 flex flex-col gap-4">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="bubble-user">
                  {m.content}
                </div>
              ) : (
                <div key={i} className="card">
                  <div className="turn-label">ИИ-копирайтер</div>
                  <pre
                    className="whitespace-pre-wrap text-[14.5px] leading-relaxed"
                    style={{
                      fontFamily: "var(--font-ui)",
                      color: "var(--text)",
                    }}
                  >
                    {m.content}
                  </pre>

                  {/* действия — только под последним ответом */}
                  {i === messages.length - 1 && !loading && (
                    <>
                      <div className="actions">
                        <button
                          className="action-btn"
                          onClick={() =>
                            navigator.clipboard.writeText(m.content)
                          }
                        >
                          Копировать
                        </button>
                        <button className="action-btn" onClick={regenerate}>
                          Перегенерировать
                        </button>
                        <button
                          className="action-btn"
                          onClick={saveExample}
                          disabled={saved}
                        >
                          {saved ? "В эталонах ✓" : "В эталоны"}
                        </button>
                        {channels.length > 1 && (
                          <button
                            className="action-btn"
                            onClick={adaptChannels}
                          >
                            Адаптировать под другие каналы
                          </button>
                        )}
                        <button
                          className="action-btn primary"
                          onClick={exportDoc}
                          disabled={doc.loading}
                        >
                          {doc.loading
                            ? "Выгружаю…"
                            : "Выгрузить в Google Doc"}
                        </button>
                      </div>
                      {doc.link && (
                        <p className="mt-3 text-[14px]">
                          <a
                            href={doc.link}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: "var(--accent)" }}
                          >
                            Документ создан — открыть в Google Docs ↗
                          </a>
                        </p>
                      )}
                      {doc.error && (
                        <p
                          className="mt-3 text-[13.5px]"
                          style={{ color: "#b02a37" }}
                        >
                          {doc.error}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )
            )}

            {/* индикатор генерации — только пока текст ещё не пошёл */}
            {loading && !lastIsAssistant && (
              <div className="flex items-center gap-2.5 px-1">
                <span className="thinking-dot" />
                <span
                  className="text-[14px]"
                  style={{ color: "var(--text-3)" }}
                >
                  ИИ пишет… это может занять до минуты
                </span>
              </div>
            )}

            {/* поле ответа / правок */}
            {lastIsAssistant && !loading && (
              <div className="followup mt-1">
                <textarea
                  className="textarea"
                  rows={2}
                  placeholder="Ответь на уточнение, дай правки или попроси изменить — и отправь"
                  value={followup}
                  onChange={(e) => setFollowup(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      sendFollowup();
                    }
                  }}
                />
                <button
                  className="btn-primary"
                  style={{ whiteSpace: "nowrap" }}
                  onClick={sendFollowup}
                  disabled={!followup.trim()}
                >
                  Отправить
                </button>
              </div>
            )}
          </div>
        )}

        <footer
          className="mt-12 text-[12px] text-center"
          style={{ color: "var(--text-3)" }}
        >
          ИИ-копирайтер Зерокодера · внутренний инструмент отдела монетизации
        </footer>
      </div>
    </main>
  );
}
