'use client';

import { useEffect, useState, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Mail, ShieldCheck, Zap, AlertTriangle, ArrowRight, Loader2, Sparkles } from 'lucide-react';

function OnboardingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const errorParam = searchParams.get('error');
  const syncParam = searchParams.get('sync') === 'true';

  const [step, setStep] = useState<'welcome' | 'scanning' | 'ready'>('welcome');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Sync tracking states
  const [processed, setProcessed] = useState(0);
  const [total, setTotal] = useState(0);
  const [syncStatusText, setSyncStatusText] = useState('Initialisation de la connexion...');
  
  // Stats state
  const [stats, setStats] = useState<{
    totalEmails: number;
    totalSenders: number;
    totalSubscriptions: number;
    totalDeletableEmails: number;
    cleanPercentage: number;
  } | null>(null);

  const pollInterval = useRef<NodeJS.Timeout | null>(null);
  const syncTriggered = useRef(false);

  // Map OAuth or backend errors to user-friendly messages
  useEffect(() => {
    if (errorParam) {
      if (errorParam === 'access_denied') {
        setErrorMessage("L'accès à Google a été refusé. Veuillez accorder les permissions nécessaires pour scanner vos e-mails.");
      } else if (errorParam.includes('refresh token')) {
        setErrorMessage("Google n'a pas renvoyé de refresh token. Veuillez ré-autoriser l'application en cochant toutes les cases requises.");
      } else {
        setErrorMessage(`Une erreur est survenue lors de l'authentification : ${decodeURIComponent(errorParam)}`);
      }
      setStep('welcome');
    }
  }, [errorParam]);

  // Handle Scan & Polling logic
  useEffect(() => {
    if (syncParam && !syncTriggered.current) {
      syncTriggered.current = true;
      startScan();
    }
    
    return () => {
      if (pollInterval.current) clearInterval(pollInterval.current);
    };
  }, [syncParam]);

  const startScan = async () => {
    setStep('scanning');
    setSyncStatusText('Connexion sécurisée à votre Gmail...');
    
    try {
      // 1. Trigger the background sync process
      const triggerRes = await fetch('/api/sync', { method: 'POST' });
      if (!triggerRes.ok) {
        throw new Error('Impossible de démarrer la synchronisation.');
      }

      // 2. Start Polling the progress
      pollInterval.current = setInterval(async () => {
        try {
          const res = await fetch('/api/sync');
          if (!res.ok) return;
          
          const data = await res.json();
          const job = data.latestJob;
          
          if (!job) return;

          setProcessed(job.processedMessages);
          setTotal(job.totalMessages || 5000);

          if (job.status === 'syncing') {
            if (job.processedMessages < 500) {
              setSyncStatusText("Lecture des en-têtes d'e-mails...");
            } else if (job.processedMessages < 2000) {
              setSyncStatusText("Regroupement des messages par expéditeur...");
            } else {
              setSyncStatusText('Identification des newsletters et publicités...');
            }
          } else if (job.status === 'completed') {
            // Stop polling
            if (pollInterval.current) {
              clearInterval(pollInterval.current);
              pollInterval.current = null;
            }
            fetchStats();
          } else if (job.status === 'failed') {
            throw new Error(job.error || 'Le scan a échoué chez Google.');
          }
        } catch (pollErr: any) {
          console.error('Polling error:', pollErr);
          if (pollInterval.current) {
            clearInterval(pollInterval.current);
            pollInterval.current = null;
          }
          setErrorMessage(pollErr.message || 'Le scan a échoué. Veuillez réessayer.');
          setStep('welcome');
        }
      }, 1000);

    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur lors du démarrage du scan.');
      setStep('welcome');
    }
  };

  const fetchStats = async () => {
    try {
      const statsRes = await fetch('/api/stats');
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
        setStep('ready');
      } else {
        throw new Error('Impossible de charger les statistiques du scan.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur lors du chargement des statistiques.');
      setStep('welcome');
    }
  };

  // Progress percentage calculation
  const progressPercent = total > 0 ? Math.min(Math.round((processed / total) * 100), 100) : 0;

  return (
    <div className="w-full max-w-md bg-zinc-900/60 border border-zinc-800 backdrop-blur-md rounded-2xl p-8 hover-glow transition-all duration-300">
      
      {/* 1. WELCOME STATE */}
      {step === 'welcome' && (
        <div className="flex flex-col items-center text-center space-y-6">
          <div className="w-12 h-12 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-xl flex items-center justify-center animate-pulse-ring">
            <Zap className="w-6 h-6" />
          </div>
          
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Nettoyez votre Gmail en quelques minutes
            </h1>
            <p className="text-zinc-400 text-sm leading-relaxed">
              Le moyen le plus rapide et le plus simple de trier vos newsletters et expéditeurs récurrents.
            </p>
          </div>

          {errorMessage && (
            <div className="w-full p-4 bg-red-950/20 border border-red-900/30 text-red-400 rounded-xl flex gap-3 text-left text-xs leading-relaxed items-start">
              <AlertTriangle className="w-5 h-5 shrink-0 text-red-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="w-full space-y-3 pt-2">
            <a
              href="/api/auth/google"
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-zinc-100 text-black font-semibold text-sm h-11 px-4 rounded-xl transition-all duration-200"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Continuer avec Google
            </a>
          </div>

          <div className="w-full grid grid-cols-2 gap-4 text-xs text-zinc-500 pt-4 border-t border-zinc-800/60">
            <div className="flex items-center gap-2 justify-center">
              <ShieldCheck className="w-4 h-4 text-zinc-400" />
              Sécurité SSL 256-bit
            </div>
            <div className="flex items-center gap-2 justify-center">
              <Mail className="w-4 h-4 text-zinc-400" />
              Lecture métadonnées uniquement
            </div>
          </div>
        </div>
      )}

      {/* 2. SCANNING/PROGRESS STATE */}
      {step === 'scanning' && (
        <div className="flex flex-col items-center text-center space-y-6">
          <div className="w-12 h-12 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-xl flex items-center justify-center animate-spin">
            <Loader2 className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-white">Analyse de votre boîte</h1>
            <p className="text-zinc-400 text-xs min-h-[16px]">{syncStatusText}</p>
          </div>

          <div className="w-full space-y-2">
            {/* Progress Bar */}
            <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 transition-all duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-zinc-500">
              <span>{processed.toLocaleString()} / {total.toLocaleString()} emails</span>
              <span className="font-semibold text-purple-400">{progressPercent}%</span>
            </div>
          </div>

          <p className="text-xs text-zinc-500 leading-relaxed italic bg-zinc-800/30 px-3 py-2 rounded-lg border border-zinc-850">
            Cela prend généralement moins de 30 secondes. Ne fermez pas cette fenêtre.
          </p>
        </div>
      )}

      {/* 3. READY STATE */}
      {step === 'ready' && stats && (
        <div className="flex flex-col items-center text-center space-y-6">
          <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl flex items-center justify-center animate-pulse-ring">
            <Sparkles className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">Votre Gmail est prêt</h1>
            <p className="text-zinc-400 text-sm">Nous avons fini de classifier votre boîte mail.</p>
          </div>

          <div className="w-full grid grid-cols-2 gap-3 pt-2">
            <div className="bg-zinc-800/40 border border-zinc-800 rounded-xl p-4 flex flex-col items-center">
              <span className="text-2xl font-bold text-purple-400">{stats.totalSubscriptions}</span>
              <span className="text-[11px] text-zinc-500 font-medium uppercase mt-1">Abonnements</span>
            </div>
            <div className="bg-zinc-800/40 border border-zinc-800 rounded-xl p-4 flex flex-col items-center">
              <span className="text-2xl font-bold text-emerald-400">{stats.totalDeletableEmails.toLocaleString()}</span>
              <span className="text-[11px] text-zinc-500 font-medium uppercase mt-1">Emails à nettoyer</span>
            </div>
          </div>

          <div className="w-full bg-purple-950/10 border border-purple-900/20 rounded-xl p-4 text-left space-y-1">
            <div className="flex justify-between text-xs text-purple-300 font-semibold">
              <span>Potentiel de nettoyage</span>
              <span>{stats.cleanPercentage}%</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Vos newsletters et e-mails promotionnels représentent environ {stats.cleanPercentage}% de votre espace total analysé.
            </p>
          </div>

          <button
            onClick={() => router.push('/dashboard')}
            className="w-full flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold text-sm h-11 px-4 rounded-xl transition-all duration-200"
          >
            Commencer le nettoyage
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

    </div>
  );
}

export default function OnboardingClient() {
  return (
    <Suspense fallback={
      <div className="w-full max-w-md bg-zinc-900/60 border border-zinc-800 backdrop-blur-md rounded-2xl p-8 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
      </div>
    }>
      <OnboardingContent />
    </Suspense>
  );
}
