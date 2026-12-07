import { ArrowUpRight, Download } from 'lucide-react';
import { SectionHeader } from '../components/SectionHeader';
import { AT_A_GLANCE, PROCESS_PRINCIPLES } from '../data/portfolio';

export function ProcessSection() {
  return (
    <section
      id="process"
      data-act-index={3}
      aria-labelledby="process-heading"
      className="relative border-b border-[var(--hairline)] py-24 md:py-32"
    >
      <div className="w-full md:max-w-[56%]">
        <SectionHeader
          index="04"
          eyebrow="PROCESS"
          heading="Deterministic baselines before model complexity."
          headingId="process-heading"
        />

        {/* 5 Numbered Engineering Principles */}
        <ol className="border-t border-[var(--hairline)] bg-[var(--bg-canvas)]/92">
          {PROCESS_PRINCIPLES.map((principle) => (
            <li
              key={principle.index}
              className="grid grid-cols-1 gap-2 border-b border-[var(--hairline)] py-5 sm:grid-cols-[44px_1fr] sm:gap-4"
            >
              <span className="font-mono text-[12px] text-[var(--signal-accent)]">
                {principle.index}
              </span>
              <div>
                <h3 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                  {principle.title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.6] text-[var(--ink-muted)]">
                  {principle.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* At a Glance Ledger */}
        <div className="mt-14 bg-[var(--bg-canvas)]/92">
          <div className="mb-4 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
            <span>At a glance</span>
            <span className="text-[var(--signal-accent)]">Credentials</span>
          </div>

          <dl className="border-t border-[var(--hairline)]">
            {AT_A_GLANCE.map((item) => (
              <div
                key={item.label}
                className="grid grid-cols-1 gap-1.5 border-b border-[var(--hairline)] py-3.5 sm:grid-cols-[140px_1fr] sm:gap-6"
              >
                <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  {item.label}
                </dt>
                <dd className="text-[14px] leading-[1.6] text-[var(--ink-primary)]">
                  {item.href ? (
                    <span className="inline-flex flex-wrap items-center gap-x-5 gap-y-2">
                      <a
                        href={item.href}
                        download={item.download}
                        target={item.download ? undefined : '_blank'}
                        rel={item.download ? undefined : 'noopener noreferrer'}
                        className="inline-flex items-center gap-1.5 underline decoration-[var(--hairline)] underline-offset-4 transition-colors hover:text-[var(--signal-accent)] hover:decoration-[var(--signal-accent)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-accent)]"
                      >
                        <span>{item.value}</span>
                        {item.download ? (
                          <Download className="h-3.5 w-3.5 text-[var(--signal-accent)]" aria-hidden="true" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--signal-accent)]" aria-hidden="true" />
                        )}
                      </a>

                      {item.secondaryLink && (
                        <a
                          href={item.secondaryLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 underline decoration-[var(--hairline)] underline-offset-4 transition-colors hover:text-[var(--signal-accent)] hover:decoration-[var(--signal-accent)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-accent)]"
                        >
                          <span>{item.secondaryLink.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--signal-accent)]" aria-hidden="true" />
                        </a>
                      )}
                    </span>
                  ) : (
                    item.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
