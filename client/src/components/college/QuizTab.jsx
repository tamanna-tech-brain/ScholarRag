import { useState } from 'react';
import { HelpCircle, Loader2, AlertCircle, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { api } from '../../api/client';
import CitationList from '../common/CitationList';

export default function QuizTab({ workspaceId, hasIndexedDocs, selectedDocIds }) {
  const [topic, setTopic] = useState('');
  const [numQuestions, setNumQuestions] = useState(5);
  const [difficulty, setDifficulty] = useState('medium');

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({}); // { qIdx: selectedOptionIdx }
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGenerate(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSubmitted(false);
    setAnswers({});
    try {
      const res = await api.generateQuiz(workspaceId, {
        topic: topic.trim() || undefined,
        numQuestions: Number(numQuestions),
        difficulty,
        docIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
      });
      setQuiz(res);
    } catch (err) {
      setError(err.message || 'Quiz generation failed.');
    } finally {
      setLoading(false);
    }
  }

  const totalQuestions = quiz?.questions?.length || 0;
  const correctCount =
    submitted && quiz
      ? quiz.questions.filter((q, idx) => answers[idx] === q.correct_index).length
      : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 h-full overflow-y-auto">
      <div className="pb-4 border-b border-slate-200">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-indigo-600" />
          Interactive Practice Quiz
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Generates MCQ questions grounded in your notes with scoring and page-cited explanations.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={!hasIndexedDocs || loading}
          placeholder="Optional topic focus..."
          className="sm:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
        />
        <select
          value={numQuestions}
          onChange={(e) => setNumQuestions(e.target.value)}
          className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value={3}>3 Qs</option>
          <option value={5}>5 Qs</option>
          <option value={8}>8 Qs</option>
        </select>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <button
          type="submit"
          disabled={!hasIndexedDocs || loading}
          className="sm:col-span-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 py-2 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          Generate Quiz
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {quiz && quiz.refused && (
        <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
          I couldn&apos;t find enough material on that topic in your documents.
        </div>
      )}

      {quiz && !quiz.refused && quiz.questions?.length > 0 && (
        <div className="mt-6 space-y-5">
          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">{quiz.topic}</h4>
              <p className="text-xs text-slate-500">
                {Object.keys(answers).length} of {totalQuestions} answered
              </p>
            </div>

            {submitted && (
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-full">
                  Score: {correctCount} / {totalQuestions} (
                  {Math.round((correctCount / totalQuestions) * 100)}%)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setAnswers({});
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
            )}
          </div>

          {quiz.questions.map((q, qIdx) => {
            const chosen = answers[qIdx];
            return (
              <div key={qIdx} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="font-semibold text-sm text-slate-900">
                  {qIdx + 1}. {q.question}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {q.options.map((opt, oIdx) => {
                    const isSelected = chosen === oIdx;
                    const isCorrect = oIdx === q.correct_index;

                    let style = 'border-slate-200 hover:border-indigo-300 bg-white text-slate-800';
                    if (submitted) {
                      if (isCorrect) {
                        style = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium';
                      } else if (isSelected && !isCorrect) {
                        style = 'border-rose-400 bg-rose-50 text-rose-900';
                      } else {
                        style = 'border-slate-200 bg-slate-50/50 text-slate-500';
                      }
                    } else if (isSelected) {
                      style = 'border-indigo-600 bg-indigo-50 text-indigo-900 font-medium';
                    }

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        className={`text-left px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between transition cursor-pointer ${style}`}
                      >
                        <span>
                          <strong className="mr-2">{String.fromCharCode(65 + oIdx)}.</strong>
                          {opt}
                        </span>
                        {submitted && isCorrect && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                        {submitted && isSelected && !isCorrect && (
                          <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {submitted && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Explanation: </span>
                    {q.explanation}
                    {q.citation && <CitationList citations={[q.citation]} label="Reference" />}
                  </div>
                )}
              </div>
            );
          })}

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={Object.keys(answers).length < totalQuestions}
                onClick={() => setSubmitted(true)}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-medium cursor-pointer"
              >
                Submit &amp; Score Quiz
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
