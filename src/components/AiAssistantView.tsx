import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Copy, RotateCcw } from 'lucide-react';
import {
  AI_MODEL_CATALOG,
  LUX_GEMINI_MODEL,
  type AiModelOption,
} from '../utils/aiRouting';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
}

const STARTER_PROMPTS = [
  'What can I do on Lux Unblocker right now?',
  'Debug why an async fetch drops cookies across origins',
  'Recommend modern sci-fi and action films to watch free',
  'Write a clean TypeScript debounce hook',
];

export function AiAssistantView() {
  const [models, setModels] = useState<AiModelOption[]>(AI_MODEL_CATALOG);
  const [model, setModel] = useState(LUX_GEMINI_MODEL);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ai/status')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            configured?: boolean;
            defaultModel?: string;
            models?: AiModelOption[];
          } | null,
        ) => {
          if (!active || !data) return;
          setConfigured(Boolean(data.configured));
          if (Array.isArray(data.models) && data.models.length > 0) {
            setModels(data.models);
            if (!data.models.some((m) => m.id === model)) {
              setModel(data.defaultModel || data.models[0].id);
            }
          } else if (data.defaultModel) {
            setModel(data.defaultModel);
          }
        },
      )
      .catch(() => {
        if (active) setConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, busy]);

  const sendPrompt = async (rawPrompt: string) => {
    const clean = rawPrompt.trim();
    if (!clean || busy) return;
    setErrorMsg(null);

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput('');
    setBusy(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: nextTurns.map((t) => ({ role: t.role, content: t.content })),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        reply?: string;
        model?: string;
        error?: string;
      } | null;

      if (data && typeof data.configured === 'boolean') {
        setConfigured(data.configured);
      }

      if (!res.ok || !data?.ok || !data.reply) {
        setErrorMsg(data?.error || `Request failed (HTTP ${res.status})`);
        return;
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
          model: data.model || model,
        },
      ]);
    } catch {
      setErrorMsg('Unable to reach the AI endpoint right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const handleCopy = async (turn: ChatTurn) => {
    try {
      await navigator.clipboard.writeText(turn.content);
      setCopiedId(turn.id);
      setTimeout(() => setCopiedId((cur) => (cur === turn.id ? null : cur)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      aria-label="Lux AI Workspace"
      className="lux-enter flex-1 w-full max-w-[920px] mx-auto px-5 md:px-8 py-7 flex flex-col gap-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#F4F4F6]">
            Lux AI
          </h2>
          <p className="text-xs text-[#787882] mt-1">
            Fast reasoning and code help with automatic Gemini &amp; Groq model routing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Select AI Model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="lux-btn-ghost rounded-lg px-3 py-1.5 text-xs font-medium focus:outline-none cursor-pointer"
          >
            {models.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setErrorMsg(null);
              }}
              className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {configured === false && (
        <div className="lux-card rounded-xl px-4 py-3 text-xs text-[#A1A1AA]">
          AI backend is currently initializing or temporarily unavailable.
        </div>
      )}

      {/* Workspace Card */}
      <div className="lux-card rounded-xl flex flex-col flex-1 min-h-[520px] max-h-[72vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {turns.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 py-10">
              <div className="max-w-md">
                <h3 className="text-base font-medium text-[#F4F4F6]">
                  Ask anything
                </h3>
                <p className="text-xs text-[#787882] mt-1 leading-relaxed">
                  Writing, code debugging, homework explanations, or media picks with instant server-side inference.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="lux-surface-interactive rounded-lg px-3.5 py-3 text-left text-xs text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col gap-1.5 ${
                  turn.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    turn.role === 'user'
                      ? 'bg-[var(--lux-surface-hover)] border border-white/[0.12] text-[#F4F4F6]'
                      : 'bg-black/30 border border-white/[0.06] text-[#E4E4E7]'
                  }`}
                >
                  {turn.content}
                </div>

                {turn.role === 'assistant' && (
                  <div className="flex items-center gap-3 px-1 text-[11px] text-[#787882]">
                    {turn.model && (
                      <span className="font-mono-tabular">{turn.model}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(turn)}
                      className="inline-flex items-center gap-1 hover:text-[#F4F4F6] transition-colors cursor-pointer"
                    >
                      {copiedId === turn.id ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}

          {busy && (
            <div className="flex items-start">
              <div className="rounded-xl px-4 py-3 bg-black/30 border border-white/[0.06] text-xs font-mono-tabular text-[#787882]">
                Generating...
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-white/[0.08] bg-black/25 flex flex-col gap-2"
        >
          {errorMsg && (
            <p role="alert" className="text-xs text-red-400 px-1">
              {errorMsg}
            </p>
          )}

          <div className="flex items-end gap-2">
            <label htmlFor="ai-prompt-input" className="sr-only">
              Message Lux AI
            </label>
            <textarea
              id="ai-prompt-input"
              rows={1}
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Lux AI... (Enter to send, Shift+Enter for newline)"
              className="flex-1 resize-none rounded-lg px-3.5 py-2.5 bg-black/40 border border-white/[0.08] text-sm text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none focus:border-white/25 max-h-36"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send prompt"
              className="lux-btn-primary w-10 h-10 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
