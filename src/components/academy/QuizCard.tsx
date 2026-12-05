import React, { useState } from 'react';
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';

export interface QuizOption {
  label: string;
  correct?: boolean;
}

interface QuizCardProps {
  prompt: string;
  options: QuizOption[];
  explanation: string;
  onSolved: () => void;
}

/** Single-question checkpoint. Reveals the rationale after the first answer. */
export const QuizCard: React.FC<QuizCardProps> = ({ prompt, options, explanation, onSolved }) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);

  const choose = (index: number) => {
    setSelected(index);
    if (!solved && options[index].correct) {
      setSolved(true);
      onSolved();
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#050505] p-3.5">
      <div className="flex items-start gap-2">
        <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <div className="min-w-0">
          <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
            Checkpoint
          </div>
          <p className="mt-1 text-[12.5px] font-semibold leading-snug text-zinc-100 font-sans">{prompt}</p>
        </div>
      </div>

      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {options.map((option, index) => {
          const isSelected = selected === index;
          const isCorrect = Boolean(option.correct);
          const showCorrect = selected !== null && isCorrect;
          const showWrong = isSelected && !isCorrect;
          return (
            <button
              key={option.label}
              type="button"
              onClick={() => choose(index)}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-mono transition-colors ${
                showCorrect
                  ? 'border-emerald-700/80 bg-emerald-950/30 text-emerald-200'
                  : showWrong
                  ? 'border-rose-800/80 bg-rose-950/30 text-rose-200'
                  : isSelected
                  ? 'border-cyan-700 bg-cyan-950/30 text-cyan-200'
                  : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
              }`}
            >
              {showCorrect ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : showWrong ? (
                <XCircle className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-current opacity-50" />
              )}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      {selected !== null && (
        <div
          className={`mt-3 rounded-lg border px-3 py-2 text-[11px] leading-relaxed font-sans ${
            solved
              ? 'border-emerald-900/70 bg-emerald-950/20 text-emerald-100/90'
              : 'border-amber-900/70 bg-amber-950/20 text-amber-100/90'
          }`}
        >
          <span className="mr-1.5 font-mono text-[9px] font-bold uppercase tracking-wider">
            {solved ? 'Correct' : 'Not quite'}
          </span>
          {explanation}
        </div>
      )}
    </div>
  );
};