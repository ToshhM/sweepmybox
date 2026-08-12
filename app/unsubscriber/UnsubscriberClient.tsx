'use client';

import { useEffect, useState } from 'react';
import { Search, Shield, ArrowLeft, Loader2, CheckCircle2, AlertTriangle, ShieldCheck, Mail } from 'lucide-react';
import Link from 'next/link';

interface Sender {
  id: string;
  email: string;
  name: string | null;
  domain: string;
  messageCount: number;
  lastMessageAt: string;
  newsletterScore: number;
  hasUnsubscribe: boolean;
  unsubscribeType: string | null;
  unsubscribeUrl: string | null;
  status: 'active' | 'keep' | 'unsubscribed' | 'cleaned';
}

export default function UnsubscriberClient() {
  const [senders, setSenders] = useState<Sender[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'newsletters' | 'keep' | 'unsubscribed' | 'cleaned'>('newsletters');

  // Action states
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  
  // Trash Confirmation Modal State
  const [confirmTrashSender, setConfirmTrashSender] = useState<Sender | null>(null);
  const [trashInProgress, setTrashInProgress] = useState(false);

  // Success notifications
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  useEffect(() => {
    fetchSenders();
  }, []);

  const fetchSenders = async () => {
    try {
      const res = await fetch('/api/senders');
      if (res.ok) {
        const data = await res.json();
        setSenders(data.senders || []);
      }
    } catch (err) {
      console.error('Failed to fetch senders:', err);
    } finally {
      setLoading(false);
    }
  };

  const showNotification = (message: string, type: 'success' | 'info' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  // Triggers keeper action (optimistic UI update first, then background POST)
  const handleKeep = async (senderId: string) => {
    setActionLoadingId(senderId);
    
    // Save previous state in case of request failure
    const prevSenders = [...senders];

    // Optimistic Update
    setSenders(senders.map(s => s.id === senderId ? { ...s, status: 'keep' as const } : s));

    try {
      const res = await fetch('/api/senders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, action: 'keep' }),
      });

      if (!res.ok) throw new Error();
      showNotification('Expéditeur conservé avec succès.');
    } catch {
      // Revert state if error
      setSenders(prevSenders);
      showNotification("Impossible d'effectuer l'action. Veuillez réessayer.", 'info');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Triggers unsubscribe action (optimistic UI update first, then POST)
  const handleUnsubscribe = async (senderId: string) => {
    setActionLoadingId(senderId);
    const prevSenders = [...senders];

    // Optimistic Update
    setSenders(senders.map(s => s.id === senderId ? { ...s, status: 'unsubscribed' as const } : s));

    try {
      const res = await fetch('/api/senders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, action: 'unsubscribe' }),
      });

      if (!res.ok) throw new Error();
      showNotification('Désabonnement pris en compte.');
    } catch {
      setSenders(prevSenders);
      showNotification("Erreur lors de la désinscription. Veuillez réessayer.", 'info');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Triggers bulk deletion action (with loader modal, then updates sender list)
  const handleTrashConfirm = async () => {
    if (!confirmTrashSender) return;
    const target = confirmTrashSender;
    setTrashInProgress(true);

    try {
      const res = await fetch('/api/senders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: target.id, action: 'trash' }),
      });

      if (!res.ok) throw new Error();
      
      const data = await res.json();
      
      // Update locally
      setSenders(senders.map(s => s.id === target.id ? { ...s, status: 'cleaned' as const, messageCount: 0 } : s));
      showNotification(`${data.count || target.messageCount} emails Nike déplacés vers la corbeille.`);
      setConfirmTrashSender(null);
    } catch {
      showNotification("Impossible de supprimer les e-mails. Veuillez réessayer.", 'info');
    } finally {
      setTrashInProgress(false);
    }
  };

  // Helper colors for the avatar generator
  const getAvatarColor = (domain: string) => {
    const colors = [
      'bg-red-500/10 text-red-400 border-red-500/15',
      'bg-orange-500/10 text-orange-400 border-orange-500/15',
      'bg-amber-500/10 text-amber-400 border-amber-500/15',
      'bg-emerald-500/10 text-emerald-400 border-emerald-500/15',
      'bg-teal-500/10 text-teal-400 border-teal-500/15',
      'bg-blue-500/10 text-blue-400 border-blue-500/15',
      'bg-indigo-500/10 text-indigo-400 border-indigo-500/15',
      'bg-violet-500/10 text-violet-400 border-violet-500/15',
      'bg-purple-500/10 text-purple-400 border-purple-500/15',
      'bg-pink-500/10 text-pink-400 border-pink-500/15',
    ];
    let hash = 0;
    for (let i = 0; i < domain.length; i++) {
      hash = domain.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % colors.length;
    return colors[index];
  };

  // Helper date formatter
  const formatRelativeDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 0) return "Aujourd'hui";
      if (diffDays === 1) return 'Hier';
      if (diffDays < 7) return `Il y a ${diffDays} jours`;
      return date.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  // Client side filters
  const filteredSenders = senders.filter((s) => {
    // 1. Search Query
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      (s.name && s.name.toLowerCase().includes(query)) ||
      s.email.toLowerCase().includes(query);

    if (!matchesSearch) return false;

    // 2. Tab Filter
    if (activeTab === 'all') return true;
    if (activeTab === 'newsletters') return s.newsletterScore > 60 && s.status === 'active';
    if (activeTab === 'keep') return s.status === 'keep';
    if (activeTab === 'unsubscribed') return s.status === 'unsubscribed';
    if (activeTab === 'cleaned') return s.status === 'cleaned';

    return true;
  });

  return (
    <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto px-6 py-8 relative">
      
      {/* Top Notification Toast */}
      {notification && (
        <div className="fixed bottom-5 right-5 bg-zinc-900 border border-zinc-800 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-medium z-50 animate-bounce">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-800">
        <div className="space-y-1">
          <Link href="/dashboard" className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-white transition-colors mb-2">
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-white">Vos abonnements</h1>
          <p className="text-xs text-zinc-400">Choisissez ce que vous voulez garder, désabonner ou supprimer.</p>
        </div>

        {/* Search */}
        <div className="relative w-full md:max-w-xs">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Rechercher un expéditeur..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 h-10 bg-zinc-900/50 border border-zinc-805 hover:border-zinc-800 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 rounded-xl text-sm text-white placeholder-zinc-500 transition-all outline-none"
          />
        </div>
      </div>

      {/* Navigation tabs */}
      <div className="flex items-center gap-1 border-b border-zinc-850/60 overflow-x-auto py-3">
        {[
          { key: 'newsletters', label: 'Newsletters' },
          { key: 'all', label: 'Tous' },
          { key: 'keep', label: 'À conserver' },
          { key: 'unsubscribed', label: 'Désabonnés' },
          { key: 'cleaned', label: 'Nettoyés' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === tab.key
                ? 'bg-purple-600/10 border border-purple-500/20 text-purple-400'
                : 'text-zinc-500 hover:text-white hover:bg-zinc-900/50 border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content listing */}
      <div className="flex-1 py-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500">
            <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            <span className="text-xs">Chargement de vos expéditeurs...</span>
          </div>
        ) : filteredSenders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 border border-dashed border-zinc-800 rounded-2xl text-center px-4">
            <Shield className="w-10 h-10 text-zinc-700" />
            <h3 className="text-sm font-semibold text-zinc-300 mt-2">Aucun expéditeur trouvé</h3>
            <p className="text-xs text-zinc-500 max-w-xs">
              Aucun message correspondant à ce filtre n'a été indexé ou trouvé.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSenders.map((sender) => {
              const avatarBgClass = getAvatarColor(sender.domain);
              const initials = (sender.name || sender.domain).charAt(0).toUpperCase();

              return (
                <div
                  key={sender.id}
                  className="bg-zinc-900/10 border border-zinc-900/40 hover:border-zinc-800/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all hover-glow"
                >
                  {/* Left Side: Avatar + Details */}
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl border border-zinc-800/40 flex items-center justify-center font-bold text-sm shrink-0 ${avatarBgClass}`}>
                      {initials}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white leading-none">
                          {sender.name || sender.domain}
                        </span>
                        {sender.newsletterScore > 60 && (
                          <span className="text-[10px] bg-purple-500/10 border border-purple-500/20 text-purple-400 font-semibold px-2 py-0.5 rounded-full">
                            Newsletter
                          </span>
                        )}
                        {sender.status === 'keep' && (
                          <span className="text-[10px] bg-blue-500/10 border border-blue-500/20 text-blue-400 font-semibold px-2 py-0.5 rounded-full">
                            Conservé
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-zinc-500 flex-wrap">
                        <span>{sender.email}</span>
                        <span>•</span>
                        <span className="font-medium text-zinc-400">{sender.messageCount} messages</span>
                        <span>•</span>
                        <span>Dernier : {formatRelativeDate(sender.lastMessageAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Side: Action Row */}
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {/* Action Keep */}
                    {sender.status === 'active' && (
                      <button
                        onClick={() => handleKeep(sender.id)}
                        disabled={actionLoadingId !== null}
                        className="px-3 h-8 bg-zinc-900/80 border border-zinc-700/80 hover:border-zinc-600 hover:bg-zinc-800 text-zinc-200 rounded-lg text-xs font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.06)] active:translate-y-[1px] active:shadow-none transition-all duration-100 disabled:opacity-50"
                      >
                        Garder
                      </button>
                    )}

                    {/* Action Unsubscribe */}
                    {sender.status === 'active' && sender.hasUnsubscribe && (
                      <button
                        onClick={() => handleUnsubscribe(sender.id)}
                        disabled={actionLoadingId !== null}
                        className="px-3 h-8 bg-purple-950/30 border border-purple-800/80 hover:border-purple-650 hover:bg-purple-900/30 text-purple-300 rounded-lg text-xs font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.06)] active:translate-y-[1px] active:shadow-none transition-all duration-100 disabled:opacity-50"
                      >
                        Se désabonner
                      </button>
                    )}

                    {/* Action Trash/Clean */}
                    {sender.status !== 'cleaned' && sender.messageCount > 0 && (
                      <button
                        onClick={() => setConfirmTrashSender(sender)}
                        disabled={actionLoadingId !== null}
                        className="px-3 h-8 bg-red-950/20 border border-red-800/80 hover:border-red-650 hover:bg-red-900/30 text-red-300 rounded-lg text-xs font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.06)] active:translate-y-[1px] active:shadow-none transition-all duration-100 disabled:opacity-50"
                      >
                        Supprimer {sender.messageCount} emails
                      </button>
                    )}

                    {/* Unsubscribed tag if marked */}
                    {sender.status === 'unsubscribed' && (
                      <span className="text-xs text-zinc-500 font-semibold px-2 py-1 italic">
                        Désabonné
                      </span>
                    )}

                    {/* Cleaned tag if marked */}
                    {sender.status === 'cleaned' && (
                      <span className="text-xs text-zinc-500 font-semibold px-2 py-1 italic">
                        Nettoyé
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mass Trash Confirmation Dialog */}
      {confirmTrashSender && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-850 max-w-sm w-full rounded-2xl p-6 shadow-2xl space-y-4">
            
            <div className="flex items-center gap-3 text-red-500">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white">Confirmer la suppression</h3>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Vous êtes sur le point de déplacer{' '}
              <span className="text-white font-bold">{confirmTrashSender.messageCount} emails</span> de{' '}
              <span className="text-white font-bold">{confirmTrashSender.name || confirmTrashSender.domain}</span>{' '}
              vers la corbeille de votre compte Gmail.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setConfirmTrashSender(null)}
                disabled={trashInProgress}
                className="flex-1 h-9 border border-zinc-800 hover:bg-zinc-900 text-zinc-400 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
              >
                Annuler
              </button>
              
              <button
                onClick={handleTrashConfirm}
                disabled={trashInProgress}
                className="flex-1 h-9 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {trashInProgress ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Suppression...
                  </>
                ) : (
                  'Confirmer'
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
