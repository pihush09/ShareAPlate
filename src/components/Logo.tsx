import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  dark?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ size = 'md', showTagline = false, dark = false }) => {
  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 46 : 38;
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer Plate Rim */}
        <circle cx="24" cy="24" r="22" fill="#166534" />
        <circle cx="24" cy="24" r="18.5" fill="#F8FAF5" stroke="#22C55E" strokeWidth="1.5" />
        {/* Inner Plate Well */}
        <circle cx="24" cy="24" r="14" stroke="#E2EDE4" strokeWidth="1.2" />
        {/* Sharing Heart + Leaf Emblem */}
        <path
          d="M24 33.5C24 33.5 14.5 27.6 14.5 20.8C14.5 17.8 16.8 15.5 19.6 15.5C21.5 15.5 23.1 16.5 24 18C24.9 16.5 26.5 15.5 28.4 15.5C31.2 15.5 33.5 17.8 33.5 20.8C33.5 27.6 24 33.5 24 33.5Z"
          fill="#22C55E"
        />
        {/* Warm Orange Sharing Spark / Leaf Accent */}
        <path
          d="M24 18.2C24 22.8 21.5 26.4 17.5 28.2C19.8 30.8 24 33.5 24 33.5C24 33.5 29.5 29.8 32 25.2C28.8 25.2 25.5 22.8 24 18.2Z"
          fill="#166534"
          fillOpacity="0.88"
        />
        <circle cx="31.5" cy="14.5" r="3" fill="#F59E0B" />
      </svg>
      <div className="flex flex-col leading-tight">
        <span
          className={`font-display font-bold tracking-tight ${textSize} ${
            dark ? 'text-white' : 'text-brand-ink'
          }`}
        >
          Share<span className="text-brand-forest dark:text-brand-fresh">A</span>Plate
        </span>
        {showTagline && (
          <span
            className={`text-[11px] font-medium ${
              dark ? 'text-emerald-100/80' : 'text-brand-muted'
            }`}
          >
            One community. Countless shared meals.
          </span>
        )}
      </div>
    </div>
  );
};
