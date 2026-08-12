import { getSession } from '@/lib/jwt';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { ArrowLeft, Trash2, MailX, CheckCircle, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export const metadata = {
  title: 'MailCleaner | Historique des Actions',
  description: 'Journal des e-mails supprimés, abonnements résiliés et expéditeurs conservés.',
};

export default async function HistoryPage() {
  const session = await getSession();
  if (!session) {
    redirect('/onboarding');
  }

  // 1. Fetch connected mailbox
  const mailbox = await prisma.mailbox.findFirst({
    where: { userId: session.userId },
  });

  if (!mailbox) {
    redirect('/onboarding');
  }

  // 2. Fetch all history actions for this user
  const actions = await prisma.cleanupAction.findMany({
    where: { userId: session.userId },
    include: {
      sender: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  // Date formatter helper
  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#09090b]">
      {/* Top Navbar */}
      <header className="border-b border-zinc-800 bg-zinc-950/40 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <span className="font-semibold text-white tracking-tight">Historique des Actions</span>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-zinc-500 bg-zinc-900 border border-zinc-850 px-3 py-1.5 rounded-full font-medium">
          {mailbox.email}
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-6 py-8 space-y-6">
        
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white">Journal d'activité</h1>
          <p className="text-xs text-zinc-400">Consultez l'historique complet des nettoyages effectués sur votre boîte Gmail.</p>
        </div>

        {actions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 border border-dashed border-zinc-800 rounded-2xl text-center px-4">
            <ShieldCheck className="w-10 h-10 text-zinc-700" />
            <h3 className="text-sm font-semibold text-zinc-300">Aucune action enregistrée</h3>
            <p className="text-xs text-zinc-500 max-w-xs">
              Une fois que vous commencerez à nettoyer votre boîte ou à conserver des expéditeurs, les actions s'afficheront ici.
            </p>
            <Link
              href="/unsubscriber"
              className="mt-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold px-4 h-8 flex items-center justify-center rounded-lg transition-colors"
            >
              Nettoyer maintenant
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {actions.map((action) => {
              const senderName = action.sender?.name || action.sender?.email || 'Expéditeur Inconnu';
              
              return (
                <div
                  key={action.id}
                  className="bg-zinc-900/20 border border-zinc-850 rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    {/* Icon depending on action */}
                    {action.action === 'trash' && (
                      <div className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/25 text-red-400 flex items-center justify-center shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </div>
                    )}
                    {action.action === 'unsubscribe' && (
                      <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/25 text-purple-400 flex items-center justify-center shrink-0">
                        <MailX className="w-4 h-4" />
                      </div>
                    )}
                    {action.action === 'keep' && (
                      <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/25 text-blue-400 flex items-center justify-center shrink-0">
                        <CheckCircle className="w-4 h-4" />
                      </div>
                    )}

                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-white">{senderName}</p>
                      <p className="text-[10px] text-zinc-500">
                        {action.action === 'trash' && `Suppression de ${action.messageCount} emails`}
                        {action.action === 'unsubscribe' && 'Désabonnement de la newsletter'}
                        {action.action === 'keep' && 'Marqué comme expéditeur légitime'}
                      </p>
                    </div>
                  </div>

                  <span className="text-[10px] text-zinc-500 font-medium">
                    {formatDate(action.createdAt)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

      </main>
    </div>
  );
}
