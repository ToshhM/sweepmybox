'use strict';

import OnboardingClient from './OnboardingClient';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'MailCleaner | Onboarding',
  description: 'Connecter et analyser votre boîte Gmail en quelques secondes.',
};

export default function OnboardingPage() {
  return (
    <main className="flex-1 flex flex-col justify-center items-center px-4 relative overflow-hidden bg-[#09090b]">
      {/* Background Decorative Glow */}
      <div className="absolute top-[-20%] left-[50%] -translate-x-1/2 w-[600px] h-[600px] bg-purple-900/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[10%] w-[300px] h-[300px] bg-purple-950/15 rounded-full blur-[80px] pointer-events-none" />

      <OnboardingClient />
    </main>
  );
}
