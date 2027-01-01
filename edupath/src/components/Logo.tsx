export function EdupathLogo({
  size = 28,
  showWordmark = true,
  className = '',
}: {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" fill="#4F46E5" />
        <path
          d="M9 24.5C9 20.9 11.9 18 15.5 18H19C22.3 18 25 15.3 25 12V10.5"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M21 13.5L25 9.5L29 13.5"
          stroke="#5EEAD4"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9.5" cy="24.5" r="2.7" fill="#5EEAD4" />
        <path
          d="M12.5 25.5H26.5"
          stroke="#FFFFFF"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap text-lg">
          EDUPATH
        </span>
      )}
    </span>
  );
}
