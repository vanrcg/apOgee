interface OrbitalApexGlyphProps {
  size?: number;
  active?: boolean;
  className?: string;
}

export function OrbitalApexGlyph({
  size = 18,
  active = false,
  className = '',
}: OrbitalApexGlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <ellipse
        cx="12"
        cy="12.5"
        rx="9.25"
        ry="5.25"
        transform="rotate(-28 12 12.5)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle
        cx="16.4"
        cy="6.3"
        r="2.6"
        fill="currentColor"
        className={active ? 'animate-apex-pulse' : undefined}
      />
    </svg>
  );
}
