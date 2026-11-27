import React from 'react';

interface VeilLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export const VeilLogo: React.FC<VeilLogoProps> = ({
  size = 28,
  showWordmark = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="veil-shield-grad"
            x1="4"
            y1="3"
            x2="28"
            y2="29"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#22D3EE" />
            <stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <path
          d="M16 2.5L4.5 7.2V15.5C4.5 22.4 9.4 28.4 16 30C22.6 28.4 27.5 22.4 27.5 15.5V7.2L16 2.5Z"
          fill="#0B0D12"
          stroke="url(#veil-shield-grad)"
          strokeWidth="2"
        />
        <path
          d="M11 11.5L16 21.5L21 11.5"
          stroke="url(#veil-shield-grad)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-display text-lg font-bold tracking-tight text-[#F8FAFC]">
          Veil
        </span>
      )}
    </span>
  );
};
