export function Moon({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none ${className}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full overflow-visible">
        <defs>
          <radialGradient id="moonFace" cx="40%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#fbf6e6" />
            <stop offset="70%" stopColor="#efe4c4" />
            <stop offset="100%" stopColor="#dccc9e" />
          </radialGradient>
          <radialGradient id="moonGlow" r="50%">
            <stop offset="45%" stopColor="#f3e6c0" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#f3e6c0" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="95" fill="url(#moonGlow)" />
        <circle cx="50" cy="50" r="50" fill="url(#moonFace)" />
        <circle cx="36" cy="40" r="9" fill="#d8c79b" opacity="0.16" />
        <circle cx="62" cy="58" r="12" fill="#d8c79b" opacity="0.13" />
        <circle cx="58" cy="30" r="5" fill="#d8c79b" opacity="0.14" />
        <circle cx="34" cy="68" r="6" fill="#d8c79b" opacity="0.12" />
      </svg>
    </div>
  );
}

export function Mountains({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 400 70" preserveAspectRatio="none" className={`pointer-events-none block w-full ${className}`}>
      <path
        d="M0 52 L28 36 L52 44 L84 18 L108 34 L132 26 L168 8 L196 30 L224 22 L258 4 L290 28 L318 20 L352 34 L380 24 L400 32 V70 H0 Z"
        fill="#24366f"
      />
      <path d="M76 23 L84 18 L92 24 L86 22 Z M160 13 L168 8 L177 15 L169 12 Z M249 10 L258 4 L268 11 L259 8 Z" fill="#dfe8f7" />
      <path
        d="M0 58 L36 42 L66 52 L104 32 L138 50 L176 36 L214 54 L250 38 L286 52 L322 34 L360 50 L400 42 V70 H0 Z"
        fill="#16244e"
      />
      <path d="M97 36 L104 32 L111 37 L104 35 Z M316 38 L322 34 L329 39 L322 37 Z M245 41 L250 38 L256 42 L250 40 Z" fill="#c9d6ee" />
    </svg>
  );
}
