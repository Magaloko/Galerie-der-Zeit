interface SocialIconProps {
  className?: string;
  style?:     React.CSSProperties;
}

/**
 * Brand-nahe Inline-SVGs fuer oeffentliche Social-/Messenger-Links.
 * Lucide-react liefert bewusst keine Brand-Icons; diese Icons folgen dem
 * bestehenden 24px/currentColor-Muster und bleiben ohne externe Assets nutzbar.
 */
export function InstagramIcon({ className, style }: SocialIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

export function WhatsAppIcon({ className, style }: SocialIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path d="M12.04 2C6.55 2 2.08 6.43 2.08 11.88c0 1.74.46 3.43 1.34 4.92L2 22l5.35-1.39a10.1 10.1 0 0 0 4.69 1.16h.01c5.49 0 9.95-4.43 9.95-9.89C22 6.43 17.54 2 12.04 2Zm0 18.08h-.01a8.36 8.36 0 0 1-4.24-1.16l-.31-.18-3.17.82.85-3.07-.2-.32a8.13 8.13 0 0 1-1.25-4.29c0-4.51 3.74-8.19 8.34-8.19 4.59 0 8.33 3.68 8.33 8.19 0 4.52-3.74 8.2-8.34 8.2Zm4.57-6.14c-.25-.12-1.48-.72-1.71-.8-.23-.09-.39-.13-.56.12-.17.25-.64.8-.79.96-.15.17-.29.19-.54.07-.25-.13-1.06-.39-2.02-1.24-.75-.66-1.25-1.48-1.4-1.73-.14-.25-.02-.39.11-.51.11-.11.25-.29.38-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.77-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.02 2.57c.12.17 1.75 2.65 4.24 3.72.59.25 1.05.4 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.48-.6 1.69-1.18.21-.58.21-1.08.15-1.18-.06-.11-.23-.17-.48-.3Z" />
    </svg>
  );
}

export function TelegramIcon({ className, style }: SocialIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path d="M21.72 3.84c.28-1.24-.91-1.03-1.52-.79L2.86 9.74c-1.18.46-1.16 1.12-.21 1.41l4.44 1.38L17.37 6.1c.49-.3.94-.14.57.19l-8.32 7.5-.31 4.61c.45 0 .65-.21.9-.46l2.16-2.1 4.49 3.32c.83.46 1.43.22 1.64-.77l3.22-14.55Z" />
    </svg>
  );
}
