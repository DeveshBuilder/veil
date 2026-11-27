import { BentoFeatures } from './components/BentoFeatures.tsx';
import { FaqSection } from './components/FaqSection.tsx';
import { Footer } from './components/Footer.tsx';
import { Hero } from './components/Hero.tsx';
import { HowItWorks } from './components/HowItWorks.tsx';
import { MetricsBar } from './components/MetricsBar.tsx';
import { Navbar } from './components/Navbar.tsx';
import { RedactionTool } from './components/RedactionTool.tsx';

export function App() {
  return (
    <div className="relative min-h-screen bg-[#050507] text-[#F8FAFC]">
      {/* Fixed ambient lighting, 48px masked grid, and 3% grain overlay */}
      <div className="ambient-glow" aria-hidden="true" />
      <div className="ambient-grid" aria-hidden="true" />
      <div className="ambient-noise" aria-hidden="true" />

      <div className="relative z-10">
        <Navbar />
        <main>
          <Hero />
          <MetricsBar />
          <BentoFeatures />
          <HowItWorks />
          <RedactionTool />
          <FaqSection />
        </main>
        <Footer />
      </div>
    </div>
  );
}

export default App;
