import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Microscope, Sparkles, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
      navigate('/workspaces');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand & Dual-Mode Showcase */}
      <div className="lg:w-1/2 bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
            <div className="h-9 w-9 rounded-lg bg-indigo-500 flex items-center justify-center">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <span>ScholarRAG</span>
          </div>
          <h1 className="mt-10 text-3xl lg:text-4xl font-bold leading-tight">
            One grounded RAG pipeline.
            <span className="block text-indigo-300 mt-1">Two dedicated academic modes.</span>
          </h1>
          <p className="mt-4 text-slate-300 max-w-lg text-sm leading-relaxed">
            Upload PDFs once, retrieve with local embeddings and MMR re-ranking, and get strict
            page-cited answers that refuse when your documents don&apos;t cover the question.
          </p>

          <div className="mt-10 grid gap-4 max-w-lg">
            <div className="rounded-xl border border-slate-700/80 bg-slate-800/60 p-4 flex gap-3.5">
              <div className="h-10 w-10 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-white">College Knowledge Assistant</h2>
                <p className="text-xs text-slate-300 mt-1">
                  Upload syllabi and lecture notes to ask cited questions, generate topic summaries,
                  and take interactive MCQ quizzes.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/80 bg-slate-800/60 p-4 flex gap-3.5">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Microscope className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-white">Research Paper Intelligence</h2>
                <p className="text-xs text-slate-300 mt-1">
                  Analyze papers with page references, extract problem/method/dataset/results/limitations,
                  and compare 2+ papers side by side.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-8 text-xs text-slate-400">
          Powered by PyMuPDF · all-MiniLM-L6-v2 · ChromaDB MMR · Gemini
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            {isRegister ? 'Create your account' : 'Welcome back'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {isRegister
              ? 'Sign up to start building College and Research workspaces.'
              : 'Sign in to access your study and research workspaces.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {isRegister && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium py-2.5 text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isRegister ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-600">
            {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => {
                setIsRegister((v) => !v);
                setError('');
              }}
              className="font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              {isRegister ? 'Sign in' : 'Register'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
