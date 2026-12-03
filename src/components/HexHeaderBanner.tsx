import React, { useId } from 'react';

interface HexHeaderBannerProps {
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export const HexHeaderBanner: React.FC<HexHeaderBannerProps> = ({
  children,
  className = '',
  compact = false,
}) => {
  const patternId = useId().replace(/:/g, '_');

  return (
    <div
      className={`relative bg-blue-800 dark:bg-blue-950 text-white overflow-hidden border-b-4 border-blue-950 dark:border-blue-800 ${
        compact ? 'rounded-2xl shadow-sm' : ''
      } ${className}`}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={`cbt46-hex-${patternId}`} width="56" height="48.5" patternUnits="userSpaceOnUse">
            <polygon
              points="28,2 54,15 54,33.5 28,46.5 2,33.5 2,15"
              fill="none"
              stroke="#93c5fd"
              strokeWidth="1.2"
            />
            <polygon
              points="28,10 46,19 46,29.5 28,38.5 10,29.5 10,19"
              fill="none"
              stroke="#bfdbfe"
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#cbt46-hex-${patternId})`} />
      </svg>

      <div className="relative z-10">{children}</div>
    </div>
  );
};
