import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * Floating back-to-top button that appears after scrolling past the hero.
 */
export const BackToTop: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 520);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <a
      href="#top"
      aria-label="Back to top"
      title="Back to top"
      className="fixed right-5 bottom-5 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#12151E]/90 text-[#F8FAFC] shadow-[0_0_20px_rgba(34,211,238,0.16)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#22D3EE]/50 hover:text-[#22D3EE]"
    >
      <ArrowUp size={18} aria-hidden="true" />
    </a>
  );
};
