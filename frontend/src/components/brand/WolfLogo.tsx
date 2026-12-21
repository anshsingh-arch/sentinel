interface WolfLogoProps {
  size?: number;
  className?: string;
}

export function WolfLogo({ size = 30, className = "" }: WolfLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 3l8 7h8l8-7-2 14-10 13L6 17zM6 17l7-1 3 7 3-7 7 1M12 10l4 6 4-6M14 26h4"
        fill="none"
        stroke="var(--g)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
