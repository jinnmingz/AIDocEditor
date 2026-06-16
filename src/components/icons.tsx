type IconProps = {
  className?: string;
};

export function FileImportIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        d="M11 2.5H5.5A1.5 1.5 0 0 0 4 4v12a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 16V7.5L11 2.5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M11 2.5V7.5H16" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 10.5v4M8 12.5h4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FileExportIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        d="M11 2.5H5.5A1.5 1.5 0 0 0 4 4v12a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 16V7.5L11 2.5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M11 2.5V7.5H16" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 10.5v4M12 12.5H8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SparkIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        d="M10 2.5 11.2 7.8 16.5 9 11.2 10.2 10 15.5 8.8 10.2 3.5 9l5.3-1.2L10 2.5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AudioWaveIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M3 10v-2M6 10V6M9 10V4M12 10v-3M15 10V7M18 10v-1" strokeLinecap="round" />
    </svg>
  );
}
