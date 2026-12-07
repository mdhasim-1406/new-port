import { ArrowUp, ArrowUpRight, Mail } from 'lucide-react';
import { CopyEmailButton } from '../components/CopyEmailButton';
import { SectionHeader } from '../components/SectionHeader';
import { PROFILE } from '../data/portfolio';
import { scrollToSection } from '../lib/scrollStore';

export function ContactSection() {
  return (
    <section
      id="contact"
      data-act-index={4}
      aria-labelledby="contact-heading"
      className="relative pt-24 pb-16 md:pt-36 md:pb-24"
    >
      <div className="w-full md:max-w-[54%]">
        <SectionHeader
          index="05"
          eyebrow="CONTACT"
          heading="Available for AI Engineering & Full-Stack Software Engineering roles."
          headingId="contact-heading"
        />

        <p className="max-w-[48ch] text-[15px] leading-[1.65] text-[var(--ink-muted)]">
          Based in {PROFILE.location}. Open to production AI systems, backend architecture, and
          full-stack product teams.
        </p>
      </div>

      {/* Direct Email + Social Coordinates (single horizontal row on lg+) */}
      <div className="mt-8 flex flex-wrap items-center gap-2.5 lg:flex-nowrap">
        <CopyEmailButton
          email={PROFILE.email}
          variant="primary"
          className="whitespace-nowrap px-3.5 py-2.5"
        />

        <a
          href={`mailto:${PROFILE.email}`}
          className="inline-flex items-center gap-2 whitespace-nowrap border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
        >
          <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--signal-accent)]" aria-hidden="true" />
          <span>{PROFILE.email}</span>
        </a>

        <a
          href={PROFILE.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 whitespace-nowrap border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
        >
          <span>GitHub</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--signal-accent)]" aria-hidden="true" />
        </a>

        <a
          href={PROFILE.linkedinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 whitespace-nowrap border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
        >
          <span>LinkedIn</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--signal-accent)]" aria-hidden="true" />
        </a>

        <a
          href={PROFILE.resumeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 whitespace-nowrap border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
        >
          <span>Résumé</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--signal-accent)]" aria-hidden="true" />
        </a>
      </div>

      {/* Quiet Colophon Footer */}
      <footer className="mt-24 flex flex-col gap-4 border-t border-[var(--hairline)] pt-6 sm:flex-row sm:items-center sm:justify-between md:mt-32">
        <p className="font-mono text-[11px] leading-[1.6] text-[var(--ink-muted)]">
          {PROFILE.colophon}
        </p>

        <button
          type="button"
          onClick={() => scrollToSection('#hero')}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors hover:text-[var(--signal-accent)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-accent)] sm:self-auto"
        >
          <span>Back to top</span>
          <ArrowUp className="h-3.5 w-3.5 text-[var(--signal-accent)]" aria-hidden="true" />
        </button>
      </footer>
    </section>
  );
}
