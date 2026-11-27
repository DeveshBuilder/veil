import React from 'react';
import { Download, Sliders, UploadCloud } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard.tsx';

const STEPS = [
  {
    step: '01',
    title: 'Paste or drop a file',
    description:
      'Load .txt, .csv, .log, or .json up to 5 MB via drag-and-drop, file picker, or sample data.',
    icon: UploadCloud,
  },
  {
    step: '02',
    title: 'Pick entities and mode',
    description:
      'Toggle any of the 6 PII detectors and pick Full Mask, Partial Mask, or Consistent Pseudonymization.',
    icon: Sliders,
  },
  {
    step: '03',
    title: 'Review the diff and export',
    description:
      'Inspect highlighted checksum statuses side by side, copy clean text, or export files and an audit JSON.',
    icon: Download,
  },
];

export const HowItWorks: React.FC = () => {
  return (
    <section
      id="how-it-works"
      className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mb-12 text-center">
        <span className="font-mono text-xs uppercase tracking-widest text-[#8B5CF6]">
          Workflow
        </span>
        <h2 className="font-display mt-2 text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
          Sanitize sensitive exports in three steps
        </h2>
      </div>

      <div className="relative">
        {/* Connecting gradient line on desktop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-14 right-16 left-16 hidden h-px md:block"
          style={{
            background:
              'linear-gradient(90deg, rgba(34,211,238,0.45) 0%, rgba(139,92,246,0.45) 100%)',
          }}
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <SpotlightCard
                key={item.step}
                className="p-6"
                revealDelayMs={idx * 60}
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#12151E] text-[#22D3EE]">
                    <Icon size={20} aria-hidden="true" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#94A3B8]">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                  {item.description}
                </p>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
};
