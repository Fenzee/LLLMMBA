import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppPreferencesProvider } from '@/lib/i18n';
import { Navbar } from '@/components/Navbar';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['400', '500', '600', '700', '800'],
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'EchoLecture — Real-Time Multimodal Lecture Co-Pilot',
  description:
    'Accessible live lecture co-pilot transforming spoken explanations and PDF slides into structured smart summaries, instant visual flowcharts, and timestamped audio quizzes.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-white font-sans text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
        <AppPreferencesProvider>
          <Navbar />
          <main>{children}</main>
        </AppPreferencesProvider>
      </body>
    </html>
  );
}
