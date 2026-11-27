import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard.tsx';

const FAQ_ITEMS = [
  {
    q: 'Is my data uploaded?',
    a: 'No. Every regex match, Luhn and Verhoeff checksum, redaction pass, and file export runs inside your browser tab and a local Web Worker. Open DevTools → Network, load the sample dataset, and confirm zero outbound requests occur.',
  },
  {
    q: 'How accurate is detection?',
    a: 'Veil eliminates common regex false positives by pairing boundary lookarounds with deterministic validation: Luhn mod-10 for 13–19 digit cards, Verhoeff dihedral checksums plus UIDAI prefix rules for Aadhaar, 4th-character entity validation for PAN, and strict 0–255 octet bounds for IPv4.',
  },
  {
    q: 'What is the Verhoeff algorithm?',
    a: 'The Verhoeff algorithm is a dihedral-group (D5) check-digit scheme adopted by UIDAI for Indian Aadhaar numbers. Unlike simple modulo-10 sums, it catches all single-digit transcription errors and all adjacent digit transpositions.',
  },
  {
    q: 'Can I reverse pseudonymized data?',
    a: 'Yes, within your current session. In Pseudonymize mode, Veil keeps an in-memory Key Map (for example EMAIL_01 → john@example.com) that you can inspect and export as JSON or CSV with a warning. Nothing is persisted to localStorage or cookies.',
  },
  {
    q: 'Which file types are supported?',
    a: 'You can paste plain text or drop .txt, .csv, .log, and .json files up to 5 MB. Redactions are applied in-place on detected spans so CSV commas, quotes, and newlines stay intact.',
  },
];

export const FaqSection: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="mx-auto max-w-[900px] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mb-10 text-center">
        <span className="font-mono text-xs uppercase tracking-widest text-[#8B5CF6]">
          FAQ
        </span>
        <h2 className="font-display mt-2 text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
          Common security &amp; architecture questions
        </h2>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, index) => {
          const isOpen = openIndex === index;
          const panelId = `faq-panel-${index}`;
          const btnId = `faq-btn-${index}`;

          return (
            <SpotlightCard key={item.q} revealDelayMs={index * 50}>
              <h3>
                <button
                  id={btnId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-medium text-[#F8FAFC] sm:px-6"
                >
                  <span className="font-display">{item.q}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`shrink-0 text-[#94A3B8] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#22D3EE]' : ''
                    }`}
                  />
                </button>
              </h3>
              <div
                id={panelId}
                role="region"
                aria-labelledby={btnId}
                aria-hidden={!isOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="border-t border-white/8 px-5 py-4 text-sm leading-relaxed text-[#94A3B8] sm:px-6">
                    {item.a}
                  </div>
                </div>
              </div>
            </SpotlightCard>
          );
        })}
      </div>
    </section>
  );
};
