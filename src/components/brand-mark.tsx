export function BrandMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M10 9H17.2C19.6 9 21.2 10.3 21.2 12.4C21.2 13.9 20.3 15 18.8 15.5C20.7 16 22 17.3 22 19.3C22 21.7 20.1 23 17.4 23H10V9Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <line x1="10" y1="15.8" x2="18.2" y2="15.8" stroke="#D4A36A" strokeWidth="1.5" />
    </svg>
  );
}
