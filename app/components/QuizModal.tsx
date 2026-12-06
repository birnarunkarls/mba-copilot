'use client';

import { Check, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  source: string;
}

interface QuizModalProps {
  /** `undefined` quizzes on every document, otherwise only these. */
  documentIds: string[] | undefined;
  chatModel: string;
  scope: string;
  onClose: () => void;
}

export default function QuizModal({ documentIds, chatModel, scope, onClose }: QuizModalProps) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setQuestions(null);
    setPicked({});
    setChecked(false);
    setError(null);
    try {
      const res = await fetch('/api/backend/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_ids: documentIds, chat_model: chatModel }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || data.error || 'Failed to write a quiz.');
      setQuestions(data.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to write a quiz.');
    }
  }, [documentIds, chatModel]);

  // Write one quiz when the window opens; later ones only on request, since each costs credit.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    load();
  }, [load]);

  const score = questions?.filter((q, i) => picked[i] === q.answer).length ?? 0;
  const answeredAll = questions !== null && Object.keys(picked).length === questions.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quiz"
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">Quiz me</h2>
            <p className="text-sm text-slate-500">From {scope}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100" title="Close">
            <X className="h-5 w-5 text-slate-500" />
          </button>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto p-6">
          <div ref={top} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {!questions && !error && (
            <p className="py-8 text-center text-sm text-slate-500">Writing your questions…</p>
          )}
          {checked && questions && (
            <p className="rounded-xl bg-columbia-50 px-4 py-3 text-center font-semibold text-columbia-800">
              You got {score} of {questions.length} right
            </p>
          )}
          {questions?.map((q, i) => (
            <fieldset key={i} disabled={checked}>
              <legend className="mb-3 font-medium text-slate-900">
                {i + 1}. {q.question}
              </legend>
              <div className="space-y-2">
                {q.options.map((option, j) => {
                  const isPicked = picked[i] === j;
                  const style = checked
                    ? j === q.answer
                      ? 'border-emerald-500 bg-emerald-50'
                      : isPicked
                        ? 'border-red-400 bg-red-50'
                        : 'border-slate-200'
                    : isPicked
                      ? 'border-columbia-600 bg-columbia-50'
                      : 'border-slate-200 hover:border-slate-300';
                  return (
                    <label
                      key={j}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-2.5 text-sm text-slate-700 ${style}`}
                    >
                      <input
                        type="radio"
                        name={`question-${i}`}
                        checked={isPicked}
                        onChange={() => setPicked((prev) => ({ ...prev, [i]: j }))}
                        className="mt-1 accent-columbia-600"
                      />
                      <span className="flex-1">{option}</span>
                      {checked && j === q.answer && (
                        <Check className="h-4 w-4 text-emerald-600" aria-label="Correct answer" />
                      )}
                      {checked && isPicked && j !== q.answer && (
                        <X className="h-4 w-4 text-red-500" aria-label="Your answer, incorrect" />
                      )}
                    </label>
                  );
                })}
              </div>
              {checked && (
                <p className="mt-2 text-sm text-slate-500">
                  {q.explanation}
                  {q.source && ` (Source: ${q.source})`}
                </p>
              )}
            </fieldset>
          ))}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
          {(checked || error) && (
            <button
              onClick={load}
              className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4" />
              New quiz
            </button>
          )}
          {questions && !checked && (
            <button
              onClick={() => {
                setChecked(true);
                top.current?.scrollIntoView();
              }}
              disabled={!answeredAll}
              className="rounded-lg bg-columbia-600 px-4 py-2 text-sm text-white hover:bg-columbia-700 disabled:opacity-40"
            >
              Check answers
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
