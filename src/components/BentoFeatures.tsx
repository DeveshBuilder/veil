import React from 'react';
import {
  Check,
  Columns2,
  FileJson,
  Globe2,
  KeyRound,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { SpotlightCard } from './SpotlightCard.tsx';

export const BentoFeatures: React.FC = () => {
  return (
    <section
      id="features"
      className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mb-12 max-w-2xl">
        <span className="font-mono text-xs uppercase tracking-widest text-[#22D3EE]">
          Capabilities
        </span>
        <h2 className="font-display mt-2 text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
          Precision detection without false-positive noise.
        </h2>
        <p className="mt-3 text-base text-[#94A3B8]">
          Regexes alone break on order numbers, release tags, and malformed IPs.
          Veil pairs boundary-aware patterns with mathematical checksums.
        </p>
      </div>

      {/* Asymmetric 12-column Bento Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* 1. Checksum-validated detection (large) */}
        <SpotlightCard className="p-6 md:col-span-7" revealDelayMs={0}>
          <div className="flex items-center gap-2.5 text-[#22D3EE]">
            <ShieldCheck size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Checksum-validated detection
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Luhn card checks, Verhoeff Aadhaar verification, PAN entity-type
            rules, and strict 0–255 IPv4 octets filter out bogus numeric lookalikes
            before redaction.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 font-mono text-xs">
              <div className="flex items-center justify-between text-[#F8FAFC]">
                <span>4111 1111 1111 1111</span>
                <span className="inline-flex items-center gap-1 text-[#10B981]">
                  <Check size={13} aria-hidden="true" /> Luhn valid
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B0D12]/80 px-3.5 py-2.5 font-mono text-xs">
              <div className="flex items-center justify-between text-[#94A3B8]">
                <span>1234 5678 9012 3456</span>
                <span className="inline-flex items-center gap-1 text-[#F472B6]">
                  <X size={13} aria-hidden="true" /> rejected
                </span>
              </div>
            </div>
          </div>
        </SpotlightCard>

        {/* 2. Zero-trust by design */}
        <SpotlightCard className="p-6 md:col-span-5" revealDelayMs={60}>
          <div className="flex items-center gap-2.5 text-[#8B5CF6]">
            <Lock size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Zero-trust by design
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            No backend, no telemetry on user text, and no browser storage writes.
            Disconnect your Wi-Fi and Veil works identically.
          </p>
          <div className="mt-5 rounded-xl border border-white/8 bg-[#0B0D12]/80 px-3.5 py-2.5 font-mono text-xs text-[#94A3B8]">
            <span className="text-[#10B981]">●</span> Network payload:{' '}
            <span className="text-[#F8FAFC]">0 B</span> · Storage writes:{' '}
            <span className="text-[#F8FAFC]">0</span>
          </div>
        </SpotlightCard>

        {/* 3. Three redaction modes */}
        <SpotlightCard className="p-6 md:col-span-5" revealDelayMs={120}>
          <div className="flex items-center gap-2.5 text-[#22D3EE]">
            <SlidersHorizontal size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Three redaction modes
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Switch globally or override per PII category across full tokens,
            structural partial masks, and consistent pseudonyms.
          </p>
          <div className="mt-4 space-y-2 font-mono text-xs">
            <div className="flex items-center justify-between rounded-lg border border-white/8 bg-[#0B0D12]/70 px-3 py-1.5">
              <span className="text-[#94A3B8]">Full</span>
              <span className="text-[#22D3EE]">[REDACTED_EMAIL]</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/8 bg-[#0B0D12]/70 px-3 py-1.5">
              <span className="text-[#94A3B8]">Partial</span>
              <span className="text-[#38BDF8]">j***@example.com</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/8 bg-[#0B0D12]/70 px-3 py-1.5">
              <span className="text-[#94A3B8]">Pseudo</span>
              <span className="text-[#A78BFA]">EMAIL_01</span>
            </div>
          </div>
        </SpotlightCard>

        {/* 4. Consistent pseudonymization */}
        <SpotlightCard className="p-6 md:col-span-7" revealDelayMs={180}>
          <div className="flex items-center gap-2.5 text-[#A78BFA]">
            <KeyRound size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Consistent pseudonymization
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Entities are normalized before mapping so recurring users and cards
            stay joinable across logs without exposing raw values.
          </p>
          <div className="mt-4 rounded-xl border border-white/8 bg-[#0B0D12]/80 p-3.5 font-mono text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#38BDF8]/15 px-2 py-0.5 text-[#F8FAFC]">
                John@Example.com
              </span>
              <span className="text-[#94A3B8]">+</span>
              <span className="rounded bg-[#38BDF8]/15 px-2 py-0.5 text-[#F8FAFC]">
                john@example.com
              </span>
              <span className="text-[#94A3B8]">→</span>
              <span className="rounded border border-[#22D3EE]/30 bg-[#22D3EE]/12 px-2 py-0.5 text-[#22D3EE]">
                EMAIL_01
              </span>
            </div>
            <div className="mt-2 text-[11px] text-[#94A3B8]">
              In-memory Map · Exportable Key Map (JSON / CSV)
            </div>
          </div>
        </SpotlightCard>

        {/* 5. Side-by-side audit diff */}
        <SpotlightCard className="p-6 md:col-span-4" revealDelayMs={240}>
          <div className="flex items-center gap-2.5 text-[#34D399]">
            <Columns2 size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Side-by-side audit diff
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Inspect color-coded original detections beside sanitized output with
            synchronized scrolling.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-white/8 bg-[#0B0D12]/80 p-2.5 font-mono text-[11px]">
            <div className="rounded border border-white/5 bg-white/[0.02] p-2 text-[#94A3B8]">
              ip=<span className="border-b border-[#34D399]/60 bg-[#34D399]/15 text-[#F8FAFC]">10.0.4.2</span>
            </div>
            <div className="rounded border border-white/5 bg-white/[0.02] p-2 text-[#94A3B8]">
              ip=<span className="text-[#22D3EE]">[REDACTED_IP]</span>
            </div>
          </div>
        </SpotlightCard>

        {/* 6. Audit report export */}
        <SpotlightCard className="p-6 md:col-span-4" revealDelayMs={300}>
          <div className="flex items-center gap-2.5 text-[#FBBF24]">
            <FileJson size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Audit report export
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Download structured JSON logs with detection counts, rejections, and
            timestamps—never raw PII.
          </p>
          <pre className="mt-4 overflow-hidden rounded-xl border border-white/8 bg-[#0B0D12]/80 p-2.5 font-mono text-[11px] leading-relaxed text-[#94A3B8]">
            {`{"totalRedacted":14,"bytesUploaded":0}`}
          </pre>
        </SpotlightCard>

        {/* 7. Built for India + global */}
        <SpotlightCard className="p-6 md:col-span-4" revealDelayMs={360}>
          <div className="flex items-center gap-2.5 text-[#FB923C]">
            <Globe2 size={20} aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Built for India + global
            </h3>
          </div>
          <p className="mt-2 text-sm text-[#94A3B8]">
            First-class PAN, Aadhaar, and +91 support alongside international
            cards, phones, emails, and IPv4/IPv6.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5 font-mono text-[11px]">
            <span className="rounded border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-2 py-0.5 text-[#FBBF24]">
              PAN
            </span>
            <span className="rounded border border-[#FB923C]/30 bg-[#FB923C]/10 px-2 py-0.5 text-[#FB923C]">
              Aadhaar
            </span>
            <span className="rounded border border-[#A78BFA]/30 bg-[#A78BFA]/10 px-2 py-0.5 text-[#A78BFA]">
              +91 / E.164
            </span>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
};
