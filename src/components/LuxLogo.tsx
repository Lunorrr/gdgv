interface LuxLogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Minimalist geometric obsidian-and-platinum prism emblem for Lux Unblocker.
 */
export function LuxLogoMark({ size = 28, className = '' }: LuxLogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        fill="#0D0E12"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.25"
      />
      <path
        d="M16 6.5L24.5 16L16 25.5L7.5 16L16 6.5Z"
        stroke="#F4F4F6"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M16 6.5V25.5M7.5 16H24.5"
        stroke="rgba(244,244,246,0.35)"
        strokeWidth="1"
      />
      <circle cx="16" cy="16" r="2.2" fill="#F4F4F6" />
    </svg>
  );
}
