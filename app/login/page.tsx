"use client";

import { useState } from "react";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.href = "/";
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Неверный пароль.");
      }
    } catch {
      setError("Не удалось войти. Попробуй ещё раз.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex-1 w-full flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <h1
          className="title-xl mb-2"
          style={{ fontSize: "clamp(1.8rem, 5vw, 2.4rem)" }}
        >
          ИИ-копирайтер
        </h1>
        <p className="text-[15px] mb-7" style={{ color: "var(--text-2)" }}>
          Внутренний инструмент отдела. Введи пароль команды.
        </p>
        <form onSubmit={submit} className="card">
          <label className="field-cap">Пароль</label>
          <input
            className="input"
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Пароль команды"
          />
          {error && (
            <p className="mt-3 text-[14px]" style={{ color: "#b02a37" }}>
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn-primary mt-5 w-full"
            disabled={loading || !password}
          >
            {loading ? "Вхожу…" : "Войти"}
          </button>
        </form>
      </div>
    </main>
  );
}
