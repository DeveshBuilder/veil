import React from 'react';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { VeilLogo } from './VeilLogo.tsx';

export const Footer: React.FC = () => {
  return (
    <footer className="relative mt-8 border-t border-white/8">
      {/* Final CTA Band */}
      <div className="relative mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-6 h-48 rounded-full opacity-55 blur-3xl"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(34,211,238,0.18), rgba(139,92,246,0.16), transparent 70%)',
          }}
        />

        <div className="glass-surface-elevated relative flex flex-col items-center justify-between gap-6 p-8 text-center md:flex-row md:p-10 md:text-left">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
              Redact it before it leaks.
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#94A3B8] sm:text-base">
              Clean support dumps, KYC exports, and server logs right inside
              your browser before pasting into AI tools or issue trackers.
            </p>
          </div>
          <a
            href="#app"
            className="btn-primary shrink-0 px-6 py-3 text-sm sm:text-base"
          >
            <span>Open Redaction Studio</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Minimalist Footer */}
      <div className="mx-auto max-w-[1200px] border-t border-white/8 px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <VeilLogo size={26} />
            <p className="mt-3 max-w-xs text-sm text-[#94A3B8]">
              Client-side PII detection and redaction validated with real
              checksums. Zero uploads. Zero trust required.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 font-mono text-xs text-[#94A3B8]">
              <ShieldCheck size={13} className="text-[#10B981]" aria-hidden="true" />
              <span>Built privacy-first · Pure browser runtime</span>
            </div>
          </div>

          <div>
            <h3 className="font-mono text-xs uppercase tracking-wider text-[#F8FAFC]">
              Product
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#94A3B8]">
              <li>
                <a href="#features" className="hover:text-[#F8FAFC]">
                  Features
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-[#F8FAFC]">
                  How it works
                </a>
              </li>
              <li>
                <a href="#app" className="hover:text-[#F8FAFC]">
                  Redactor
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-[#F8FAFC]">
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-xs uppercase tracking-wider text-[#F8FAFC]">
              Resources
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#94A3B8]">
              <li>
                <a href="#faq" className="hover:text-[#F8FAFC]">
                  FAQ
                </a>
              </li>
              <li>
                <a href="#app-audit" className="hover:text-[#F8FAFC]">
                  Checksum Verification
                </a>
              </li>
              <li>
                <a href="#app-self-test" className="hover:text-[#F8FAFC]">
                  Self-Test Runner
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-xs uppercase tracking-wider text-[#F8FAFC]">
              Legal
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#94A3B8]">
              <li>Zero-Data Processing Policy</li>
              <li>Client-Side Security Guarantee</li>
              <li>MIT-Friendly Open Architecture</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/8 pt-6 text-xs text-[#94A3B8] sm:flex-row">
          <p>© {new Date().getFullYear()} Veil. All processing remains on your device.</p>
          <p className="font-mono">
            Verify zero data egress: DevTools → Network
          </p>
        </div>
      </div>
    </footer>
  );
};
