import { getSession } from '@/lib/jwt';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { Mail, Users, Inbox, Trash2, ArrowRight, ShieldCheck, LogOut, History, Settings, RefreshCw } from 'lucide-react';
import Link from 'next/link';

export const metadata = {
  title: 'MailCleaner | Tableau de Bord',
  description: 'Visualisez les statistiques de nettoyage de votre boîte Gmail.',
};

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect('/onboarding');
  }

  // 1. Fetch user connected mailbox
  const mailbox = await prisma.mailbox.findFirst({
    where: { userId: session.userId },
  });

  if (!mailbox) {
    redirect('/onboarding');
  }

  // 2. Compute metrics
  const totalEmails = await prisma.messageIndex.count({
    where: { mailboxId: mailbox.id },
  });

  const totalSenders = await prisma.sender.count({
    where: { mailboxId: mailbox.id },
  });

  const totalSubscriptions = await prisma.sender.count({
    where: {
      mailboxId: mailbox.id,
      newsletterScore: { gt: 60 },
    },
  });

  const deletableSenders = await prisma.sender.findMany({
    where: {
      mailboxId: mailbox.id,
      newsletterScore: { gt: 60 },
      status: 'active',
    },
    select: {
      messageCount: true,
    },
  });

  const totalDeletableEmails = deletableSenders.reduce((sum, s) => sum + s.messageCount, 0);
  const cleanPercentage = totalEmails > 0 ? Math.round((totalDeletableEmails / totalEmails) * 100) : 0;

  const formattedLastSync = mailbox.lastSyncAt
    ? new Intl.DateTimeFormat('fr-FR', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(mailbox.lastSyncAt))
    : 'Jamais';

  return (
    <div className="flex-1 flex flex-col bg-[#09090b]">
      {/* Top Navbar */}
      <header className="border-b border-zinc-800 bg-zinc-950/40 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center font-bold text-white text-sm">
            MC
          </div>
          <span className="font-semibold text-white tracking-tight">MailCleaner</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex flex-col text-right hidden sm:flex">
            <span className="text-xs text-white font-medium">{session.name || session.email}</span>
            <span className="text-[10px] text-zinc-500">{mailbox.email}</span>
          </div>
          <a
            href="/api/auth/logout"
            className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-red-400 transition-colors"
            title="Déconnexion"
          >
            <LogOut className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Main dashboard body */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 space-y-8">
        
        {/* Banner Welcome */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 relative overflow-hidden">
          <div className="space-y-1 z-10">
            <h1 className="text-xl font-bold text-white">Bonjour {session.name?.split(' ')[0] || 'Toshiro'} 👋</h1>
            <p className="text-xs text-zinc-400">
              Votre Gmail est connecté et sécurisé. Dernière analyse : <span className="text-zinc-300 font-medium">{formattedLastSync}</span>
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 z-10">
            <Link
              href="/onboarding?sync=true"
              className="flex items-center gap-2 bg-purple-600 hover:bg-purple-505 text-white text-xs font-semibold px-4 h-9 rounded-xl transition-all shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Analyser ma boîte
            </Link>
            
            <div className="flex items-center gap-2 text-xs bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-3 py-1.5 rounded-full font-medium shrink-0">
              <ShieldCheck className="w-4 h-4" />
              Accès sécurisé (Lectures Métadonnées)
            </div>
          </div>

          <div className="absolute top-[-100%] right-[-10%] w-[300px] h-[300px] bg-purple-950/20 rounded-full blur-[100px] pointer-events-none" />
        </div>

        {/* Progression Clean percentage panel */}
        <div className="bg-zinc-900/20 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="flex justify-between items-end">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">État de la boîte</span>
              <h2 className="text-lg font-bold text-white">Votre boîte peut être nettoyée de {cleanPercentage}%</h2>
            </div>
            <span className="text-3xl font-extrabold text-white">{cleanPercentage}%</span>
          </div>

          {/* Progress track */}
          <div className="w-full h-3 bg-zinc-850 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full"
              style={{ width: `${cleanPercentage}%` }}
            />
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            Les newsletters et e-mails marketing encombrants représentent environ <span className="text-white font-medium">{totalDeletableEmails.toLocaleString()}</span> e-mails. Vous pouvez les supprimer en masse ou vous désabonner pour désencombrer votre espace.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          
          {/* Card 1 */}
          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 hover-glow">
            <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center mb-4">
              <Inbox className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Emails analysés</span>
              <p className="text-2xl font-bold text-white">{totalEmails.toLocaleString()}</p>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 hover-glow">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mb-4">
              <Users className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Expéditeurs</span>
              <p className="text-2xl font-bold text-white">{totalSenders.toLocaleString()}</p>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 hover-glow">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4">
              <Mail className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Abonnements</span>
              <p className="text-2xl font-bold text-white">{totalSubscriptions.toLocaleString()}</p>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-zinc-900/30 border border-zinc-850 rounded-xl p-5 hover-glow">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
              <Trash2 className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider">Supprimables</span>
              <p className="text-2xl font-bold text-white">{totalDeletableEmails.toLocaleString()}</p>
            </div>
          </div>

        </div>

        {/* Shortcuts / Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          <Link
            href="/unsubscriber"
            className="flex items-center justify-between p-6 bg-gradient-to-r from-purple-900/20 to-indigo-900/20 border border-purple-800/25 hover:border-purple-700/50 rounded-xl transition-all group"
          >
            <div className="space-y-2">
              <h3 className="font-bold text-white flex items-center gap-2">
                Nettoyer & Se désabonner
                <ArrowRight className="w-4 h-4 text-purple-400 group-hover:translate-x-1 transition-transform" />
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm">
                Accédez à la liste complète de vos abonnements Gmail pour les conserver, vous désabonner ou supprimer leurs e-mails.
              </p>
            </div>
          </Link>

          <Link
            href="/history"
            className="flex items-center justify-between p-6 bg-zinc-900/30 border border-zinc-850 hover:border-zinc-800 rounded-xl transition-all group"
          >
            <div className="space-y-2">
              <h3 className="font-bold text-white flex items-center gap-2">
                Historique des actions
                <History className="w-4 h-4 text-zinc-500 group-hover:rotate-6 transition-transform" />
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm">
                Consultez le journal de toutes vos actions passées : newsletters archivées, expéditeurs conservés et emails supprimés.
              </p>
            </div>
          </Link>

        </div>

      </main>
    </div>
  );
}
