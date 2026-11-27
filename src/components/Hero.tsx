import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Pause, Play, ShieldCheck, Terminal } from 'lucide-react';
import { redactText } from '../engine/piiEngine.ts';
import { HERO_PREVIEW_RAW } from '../engine/sampleData.ts';
import { DEFAULT_OPTIONS, ENTITY_META } from '../engine/types.ts';

export const Hero: React.FC = () => {
  const [phase, setPhase] = useState<'raw' | 'redacted'>('raw');
  const [paused, setPaused] = useState(false);

  const previewResult = useMemo(
    () =>
      redactText(HERO_PREVIEW_RAW, {
        ...DEFAULT_OPTIONS,
        globalMode: 'full',
      }),
    []
  );

  useEffect(() => {
    if (paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const interval = window.setInterval(() => {
      setPhase((prev) => (prev === 'raw' ? 'redacted' : 'raw'));
    }, 2800);
    return () => window.clearInterval(interval);
  }, [paused]);

  const segments = useMemo(() => {
    const out: Array<{
      key: string;
      text: string;
      replacement?: string;
      color?: string;
      label?: string;
      validation?: string;
    }> = [];
    let cursor = 0;
    for (const ent of previewResult.entities) {
      if (ent.start > cursor) {
        out.push({
          key: `plain-${cursor}`,
          text: HERO_PREVIEW_RAW.slice(cursor, ent.start),
        });
      }
      const meta = ENTITY_META[ent.type];
      out.push({
        key: `ent-${ent.id}`,
        text: ent.value,
        replacement: ent.replacement,
        color: meta.color,
        label: meta.shortLabel,
        validation: ent.validationStatus,
      });
      cursor = ent.end;
    }
    if (cursor < HERO_PREVIEW_RAW.length) {
      out.push({
        key: `plain-tail`,
        text: HERO_PREVIEW_RAW.slice(cursor),
      });
    }
    return out;
  }, [previewResult]);

  return (
    <section
      id="top"
      className="relative mx-auto max-w-[1200px] px-4 pt-14 pb-16 sm:px-6 sm:pt-20 sm:pb-24"
    >
      <div className="mx-auto max-w-3xl text-center">
        {/* Eyebrow pill */}
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-[#94A3B8]">
          <ShieldCheck size={14} className="text-[#22D3EE]" aria-hidden="true" />
          <span>100% Free forever · Runs offline · No uploads</span>
        </div>

        {/* Hero H1 */}
        <h1
          className="font-display font-bold tracking-[-0.02em] text-[#F8FAFC]"
          style={{ fontSize: 'clamp(2.75rem, 6vw, 5.5rem)', lineHeight: 1.04 }}
        >
          Your data never leaves{' '}
          <span className="text-gradient">your browser</span>.
        </h1>

        {/* Subhead (≤ 2 lines) */}
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#94A3B8] sm:text-lg">
          Veil finds and redacts emails, phone numbers, cards, PAN, Aadhaar and
          IPs, validated with real checksums, in milliseconds, entirely on your
          device.
        </p>

        {/* CTAs */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <a href="#app" className="btn-primary px-6 py-3 text-sm sm:text-base">
            <span>Start redacting</span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a
            href="#how-it-works"
            className="btn-secondary px-6 py-3 text-sm sm:text-base"
          >
            See how it works
          </a>
        </div>

        {/* Trust microcopy */}
        <p className="mt-4 font-mono text-xs text-[#94A3B8]">
          Free unlimited local use. No sign-up, no trial limits, zero network requests.
        </p>
      </div>

      {/* Interactive UI Preview Window */}
      <div className="relative mx-auto mt-14 max-w-4xl">
        {/* Ambient radial glow behind preview */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 rounded-3xl opacity-70 blur-2xl"
          style={{
            background:
              'radial-gradient(circle at 30% 40%, rgba(34,211,238,0.18), transparent 55%), radial-gradient(circle at 75% 60%, rgba(139,92,246,0.18), transparent 55%)',
          }}
        />

        <div className="hero-float glass-surface-elevated relative overflow-hidden p-4 sm:p-6">
          {/* Window chrome */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
              </div>
              <span className="ml-2 inline-flex items-center gap-1.5 font-mono text-xs text-[#94A3B8]">
                <Terminal size={13} className="text-[#22D3EE]" aria-hidden="true" />
                veil-engine.worker.ts — live preview
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div
                role="tablist"
                aria-label="Preview state toggle"
                className="inline-flex rounded-full border border-white/10 bg-[#0B0D12]/80 p-0.5 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={phase === 'raw'}
                  aria-controls="hero-preview-panel"
                  onClick={() => {
                    setPaused(true);
                    setPhase('raw');
                  }}
                  className={`rounded-full px-3 py-1 font-mono transition-colors ${
                    phase === 'raw'
                      ? 'bg-white/10 text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Raw Input
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={phase === 'redacted'}
                  aria-controls="hero-preview-panel"
                  onClick={() => {
                    setPaused(true);
                    setPhase('redacted');
                  }}
                  className={`rounded-full px-3 py-1 font-mono transition-colors ${
                    phase === 'redacted'
                      ? 'bg-[#22D3EE]/20 text-[#22D3EE]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Sanitized
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F8FAFC]"
                aria-label={paused ? 'Resume preview animation' : 'Pause preview animation'}
                title={paused ? 'Resume loop' : 'Pause loop'}
              >
                {paused ? <Play size={12} /> : <Pause size={12} />}
              </button>
            </div>
          </div>

          {/* Animated code/log line */}
          <div
            id="hero-preview-panel"
            role="tabpanel"
            className="rounded-xl border border-white/8 bg-[#050507]/80 p-4 font-mono text-xs leading-7 sm:p-5 sm:text-sm sm:leading-8"
          >
            <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wider text-[#94A3B8]">
              <span>
                {phase === 'raw'
                  ? 'Detected entities (hover for checksum status)'
                  : 'Sanitized output ready for export'}
              </span>
              <span
                className={
                  phase === 'redacted' ? 'text-[#10B981]' : 'text-[#22D3EE]'
                }
              >
                {phase === 'raw' ? 'SCANNING' : 'REDACTED'}
              </span>
            </div>

            <div className="break-words text-[#F8FAFC]">
              {segments.map((seg) => {
                if (!seg.replacement) {
                  return <span key={seg.key}>{seg.text}</span>;
                }

                if (phase === 'raw') {
                  return (
                    <span
                      key={seg.key}
                      title={`${seg.label} • ${seg.validation}`}
                      className="mx-0.5 inline-block rounded px-1.5 py-0.5 transition-all duration-300"
                      style={{
                        backgroundColor: `${seg.color}26`,
                        borderBottom: `1px solid ${seg.color}66`,
                      }}
                    >
                      {seg.text}
                    </span>
                  );
                }

                return (
                  <span
                    key={seg.key}
                    className="mx-0.5 inline-block rounded border border-[#22D3EE]/30 bg-[#22D3EE]/12 px-1.5 py-0.5 text-[#22D3EE] transition-all duration-300"
                  >
                    {seg.replacement}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Bottom legend + floating metric chip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
              {(['email', 'pan', 'card', 'phone', 'ip', 'aadhaar'] as const).map(
                (t) => {
                  const meta = ENTITY_META[t];
                  return (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-0.5 font-mono"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      {meta.shortLabel}
                    </span>
                  );
                }
              )}
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-[#22D3EE]/30 bg-[#12151E]/95 px-3.5 py-1 font-mono text-xs text-[#F8FAFC] shadow-[0_0_20px_rgba(34,211,238,0.16)]">
              <span
                className="h-2 w-2 rounded-full bg-[#10B981]"
                aria-hidden="true"
              />
              <span>
                {previewResult.audit.totalEntities} entities •{' '}
                {Math.max(0.4, previewResult.audit.processingMs).toFixed(1)} ms
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
