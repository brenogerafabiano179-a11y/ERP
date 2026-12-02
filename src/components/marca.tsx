export function Marca({ claro, compacto }: { claro?: boolean; compacto?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill={claro ? '#ffffff' : '#0b7a5f'} />
        <path d="M9 21.5 14 16l3.5 3.5L23 12" fill="none" stroke={claro ? '#0b7a5f' : '#ffffff'} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="23" cy="12" r="2.2" fill={claro ? '#0b7a5f' : '#ffffff'} />
      </svg>
      {!compacto && (
        <span className={claro ? 'text-white' : 'text-ink'}>
          <span className="text-[15px] font-semibold tracking-[-0.01em]">Growthfy</span>
          <span className={claro ? 'ml-1 text-[15px] text-white/60' : 'ml-1 text-[15px] text-ink-3'}>ERP</span>
        </span>
      )}
    </span>
  )
}
