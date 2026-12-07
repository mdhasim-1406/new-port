export interface SectionHeaderProps {
  index: string;
  eyebrow: string;
  heading: string;
  headingId?: string;
}

export function SectionHeader({ index, eyebrow, heading, headingId }: SectionHeaderProps) {
  return (
    <header className="mb-10">
      <div className="mb-4 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
        <span className="text-[var(--signal-accent)]">{index}</span>
        <span className="h-px w-6 bg-[var(--hairline)]" aria-hidden="true" />
        <span>{eyebrow}</span>
      </div>
      <h2
        id={headingId}
        className="max-w-[22ch] text-[clamp(1.75rem,3.1vw,2.65rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[var(--ink-primary)]"
      >
        {heading}
      </h2>
    </header>
  );
}
