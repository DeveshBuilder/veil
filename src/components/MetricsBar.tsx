import React, { useEffect, useRef, useState } from 'react';
import { SpotlightCard } from './SpotlightCard.tsx';

const USE_CASES = [
  'Support logs',
  'KYC exports',
  'Server logs',
  'Billing notes',
  'Dataset sharing',
];

function useAnimatedCounter(target: number, durationMs: number, start: boolean) {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (!start) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || target === 0) {
      setValue(target);
      return;
    }

    let frame = 0;
    const t0 = performance.now();
    setValue(0);

    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs, start]);

  return value;
}

export const MetricsBar: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [triggered, setTriggered] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setTriggered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const typesCount = useAnimatedCounter(6, 700, triggered);
  const speedMs = useAnimatedCounter(50, 850, triggered);

  return (
    <section
      aria-label="Key reliability metrics"
      className="mx-auto max-w-[1200px] px-4 pb-20 sm:px-6"
    >
      <div ref={containerRef}>
        <SpotlightCard className="p-6 sm:p-8">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            <div className="border-b border-white/8 pb-4 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-6">
              <div className="font-display text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
                {typesCount}
              </div>
              <div className="mt-1 text-sm text-[#94A3B8]">
                PII types detected
              </div>
            </div>

            <div className="border-b border-white/8 pb-4 sm:border-b-0 lg:border-r sm:pb-0 lg:pr-6">
              <div className="font-display text-3xl font-bold text-[#22D3EE] sm:text-4xl">
                0 <span className="text-xl font-semibold text-[#F8FAFC]">bytes</span>
              </div>
              <div className="mt-1 text-sm text-[#94A3B8]">
                uploaded anywhere
              </div>
            </div>

            <div className="border-b border-white/8 pb-4 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-6">
              <div className="font-display text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
                &lt; {speedMs}{' '}
                <span className="text-xl font-semibold text-[#94A3B8]">ms</span>
              </div>
              <div className="mt-1 text-sm text-[#94A3B8]">
                per MB processed locally
              </div>
            </div>

            <div>
              <div className="font-display text-2xl font-bold text-[#10B981] sm:text-3xl">
                Luhn + Verhoeff
              </div>
              <div className="mt-2 text-sm text-[#94A3B8]">
                checksum-validated matches
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-white/8 pt-5">
            <span className="mr-1 font-mono text-xs uppercase tracking-wider text-[#94A3B8]">
              Built for
            </span>
            {USE_CASES.map((item) => (
              <span
                key={item}
                className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 font-mono text-xs text-[#94A3B8]"
              >
                {item}
              </span>
            ))}
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
};
