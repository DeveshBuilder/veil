import { lazy, Suspense } from 'react';
import { BackToTop } from './components/BackToTop.tsx';
import { BentoFeatures } from './components/BentoFeatures.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FaqSection } from './components/FaqSection.tsx';
import { Footer } from './components/Footer.tsx';
import { Hero } from './components/Hero.tsx';
import { HowItWorks } from './components/HowItWorks.tsx';
import { MetricsBar } from './components/MetricsBar.tsx';
import { Navbar } from './components/Navbar.tsx';

const RedactionTool = lazy(() =>
  import('./components/RedactionTool.tsx').then((m) => ({
    default: m.RedactionTool,
  }))
);

function RedactionToolSkeleton() {
  return (
    <section
      id="app"
      aria-label="Loading Veil Redaction Studio"
      className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="glass-surface-elevated p-6 sm:p-8">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-6 w-48 animate-pulse rounded-lg bg-white/10" />
          <div className="h-6 w-36 animate-pulse rounded-full bg-[#10B981]/15" />
        </div>
        <div className="h-[360px] w-full animate-pulse rounded-xl border border-white/8 bg-[#050507]/70" />
      </div>
    </section>
  );
}

export function App() {
  return (
    <div className="relative min-h-screen bg-[#050507] text-[#F8FAFC]">
      <a
        href="#app"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-full focus:bg-[#22D3EE] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#050507]"
      >
        Skip to redaction studio
      </a>

      {/* Fixed ambient lighting, 48px masked grid, and 3% grain overlay */}
      <div className="ambient-glow" aria-hidden="true" />
      <div className="ambient-grid" aria-hidden="true" />
      <div className="ambient-noise" aria-hidden="true" />

      <div className="relative z-10">
        <Navbar />
        <main role="main">
          <Hero />
          <MetricsBar />
          <div
            aria-hidden="true"
            className="mx-auto h-px max-w-[1200px] bg-gradient-to-r from-transparent via-white/10 to-transparent"
          />
          <BentoFeatures />
          <HowItWorks />
          <div
            aria-hidden="true"
            className="mx-auto h-px max-w-[1200px] bg-gradient-to-r from-transparent via-[#22D3EE]/25 to-transparent"
          />
          <ErrorBoundary>
            <Suspense fallback={<RedactionToolSkeleton />}>
              <RedactionTool />
            </Suspense>
          </ErrorBoundary>
          <FaqSection />
        </main>
        <Footer />
        <BackToTop />
      </div>
    </div>
  );
}

export default App;
