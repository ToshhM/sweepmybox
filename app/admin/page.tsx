import { getSession } from '@/lib/jwt';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { Users, Mail, RefreshCw, BarChart2, ShieldAlert, ShieldCheck, ArrowLeft, CheckSquare } from 'lucide-react';
import Link from 'next/link';

export const metadata = {
  title: 'MailCleaner | Admin Panel',
  description: 'Panneau d\'administration pour visualiser les statistiques de la plateforme.',
};

export default async function AdminPage() {
  const session = await getSession();
  if (!session) {
    redirect('/onboarding');
  }

  // Fetch full user record to check role
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
  });

  if (!user || user.role !== 'admin') {
    // If not admin, show a clean access denied screen or redirect
    return (
      <main className="flex-1 flex flex-col justify-center items-center px-4 bg-[#09090b]">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center space-y-4">
          <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-white">Accès Administrateur Restreint</h1>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Votre compte ({session.email}) ne possède pas les permissions requises pour accéder à cette interface.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="w-full h-9 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retourner au Tableau de Bord
          </Link>
        </div>
      </main>
    );
  }

  // User is admin, fetch platform metrics
  const totalUsers = await prisma.user.count();
  const totalMailboxes = await prisma.mailbox.count();
  const totalSyncJobs = await prisma.syncJob.count();
  const totalActions = await prisma.cleanupAction.count();
  const totalUnsubscribes = await prisma.subscription.count({
    where: { status: 'unsubscribed' },
  });

  return (
    <div className="flex-1 flex flex-col bg-[#09090b]">
      {/* Admin header */}
      <header className="border-b border-zinc-800 bg-zinc-950/40 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <span className="font-semibold text-white tracking-tight">Console Administration</span>
        </div>

        <div className="text-[10px] text-purple-400 bg-purple-500/10 border border-purple-500/25 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
          Admin Mode
        </div>
      </header>

      {/* Admin stats */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-8 space-y-6">
        
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-purple-400" />
            Statistiques de la plateforme
          </h1>
          <p className="text-xs text-zinc-400">
            Aperçu global de l'activité des utilisateurs et des opérations exécutées.
          </p>
        </div>

        {/* Analytics cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          
          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Utilisateurs</span>
              <p className="text-xl font-bold text-white">{totalUsers}</p>
            </div>
          </div>

          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Gmail Connectés</span>
              <p className="text-xl font-bold text-white">{totalMailboxes}</p>
            </div>
          </div>

          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Scans Exécutés</span>
              <p className="text-xl font-bold text-white">{totalSyncJobs}</p>
            </div>
          </div>

          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Actions Effectuées</span>
              <p className="text-xl font-bold text-white">{totalActions}</p>
            </div>
          </div>

          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-pink-500/10 border border-pink-500/20 text-pink-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Désabonnements</span>
              <p className="text-xl font-bold text-white">{totalUnsubscribes}</p>
            </div>
          </div>

        </div>

      </main>
    </div>
  );
}
