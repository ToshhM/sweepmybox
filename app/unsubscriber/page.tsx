'use strict';

import UnsubscriberClient from './UnsubscriberClient';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'MailCleaner | Vos Abonnements',
  description: 'Gérez vos abonnements, désabonnez-vous ou supprimez vos emails Gmail.',
};

export default function UnsubscriberPage() {
  return (
    <main className="flex-1 flex flex-col bg-[#09090b] min-h-screen">
      <UnsubscriberClient />
    </main>
  );
}
