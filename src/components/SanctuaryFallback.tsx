import { PROFILE, PROOF_METRICS, CAPABILITIES, PROJECTS, PROCESS_PRINCIPLES, AT_A_GLANCE } from '../data/portfolio';
import { CopyEmailButton } from './CopyEmailButton';

/**
 * Architectural 2D dark-archive fallback rendered automatically when WebGL
 * is unavailable (strict browser privacy modes, disabled GPU, or context failure).
 */
export function SanctuaryFallback() {
  return (
    <div
      data-testid="sanctuary-fallback"
      className="fixed inset-0 z-40 overflow-y-auto bg-[#0C100F] text-[#EAE6DF]"
      style={{
        touchAction: 'pan-y',
        backgroundImage:
          'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(22, 32, 27, 0.72) 0%, rgba(12, 16, 15, 0.96) 65%)',
      }}
    >
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-10 sm:py-12">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hairline)] pb-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--signal-brass)]">
              {PROFILE.monogram}
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
              {PROFILE.eyebrow}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="border border-[var(--hairline)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
              2D Archival View
            </span>
            <a
              href={PROFILE.resumeUrl}
              download="Mohamed_Hasim_Resume.pdf"
              className="border border-[var(--signal-brass)] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--signal-brass)] transition-colors hover:bg-[var(--signal-brass)] hover:text-[#0C100F]"
            >
              Resume PDF
            </a>
          </div>
        </header>

        {/* Hero */}
        <section aria-label="Introduction" className="border-b border-[var(--hairline)] py-10 sm:py-14">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--signal-brass)]">
            00 / Architectural Summary
          </p>
          <h1 className="mt-4 max-w-3xl text-3xl font-medium tracking-tight text-[#EAE6DF] sm:text-5xl">
            {PROFILE.headline}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
            {PROFILE.subcopy}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <CopyEmailButton email={PROFILE.email} variant="primary" />
            <a
              href={PROFILE.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="border border-[var(--hairline)] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#EAE6DF] transition-colors hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)]"
            >
              GitHub
            </a>
            <a
              href={PROFILE.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="border border-[var(--hairline)] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#EAE6DF] transition-colors hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)]"
            >
              LinkedIn
            </a>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROOF_METRICS.map((item) => (
              <div
                key={item.value}
                className="border border-[var(--hairline)] bg-[#111714]/70 p-4"
              >
                <p className="font-mono text-lg font-medium text-[var(--signal-brass)]">{item.value}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Selected Systems */}
        <section aria-label="Selected systems" className="border-b border-[var(--hairline)] py-10 sm:py-14">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--signal-brass)]">
            01 / Shipped Systems
          </p>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            {PROJECTS.map((project) => (
              <article
                key={project.id}
                className="flex flex-col justify-between border border-[var(--hairline)] bg-[#111714]/65 p-6"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--signal-brass)]">
                      {project.index}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                      {project.stack.slice(0, 3).join(' · ')}
                    </span>
                  </div>
                  <h2 className="mt-3 text-xl font-medium text-[#EAE6DF]">{project.title}</h2>
                  <p className="mt-1 font-mono text-[11px] text-[var(--signal-brass)]">{project.subtitle}</p>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">{project.summary}</p>
                  <ul className="mt-4 space-y-1.5 border-t border-[var(--hairline)] pt-3">
                    {project.metrics.map((metric) => (
                      <li key={metric} className="font-mono text-[11px] text-[#D7D2C8]">
                        — {metric}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 border-t border-[var(--hairline)] pt-4">
                  {project.links.length > 0 ? (
                    <div className="flex flex-wrap gap-3">
                      {project.links.map((link) => (
                        <a
                          key={link.href}
                          href={link.href}
                          target="_blank"
                          rel="noreferrer"
                          className="border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#EAE6DF] transition-colors hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)]"
                        >
                          {link.label}
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="font-mono text-[11px] text-[var(--ink-muted)]">{project.repoStatus}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Capabilities */}
        <section aria-label="Core capabilities" className="border-b border-[var(--hairline)] py-10 sm:py-14">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--signal-brass)]">
            02 / Technical Pillars
          </p>
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {CAPABILITIES.map((cap) => (
              <div key={cap.index} className="border border-[var(--hairline)] bg-[#111714]/55 p-5">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-[var(--signal-brass)]">
                  {cap.index} · {cap.title}
                </p>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-muted)]">{cap.description}</p>
                <p className="mt-3 font-mono text-[11px] text-[#D7D2C8]">{cap.tools.join(' · ')}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Principles & Contact */}
        <section aria-label="Principles and contact" className="py-10 sm:py-14">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--signal-brass)]">
                03 / Engineering Principles
              </p>
              <ol className="mt-5 space-y-4">
                {PROCESS_PRINCIPLES.map((principle) => (
                  <li key={principle.index} className="border-l border-[var(--signal-brass)] pl-4">
                    <p className="font-mono text-xs text-[#EAE6DF]">
                      {principle.index}. {principle.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">{principle.detail}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--signal-brass)]">
                04 / At A Glance & Contact
              </p>
              <dl className="mt-5 divide-y divide-[var(--hairline)] border border-[var(--hairline)] bg-[#111714]/60">
                {AT_A_GLANCE.map((item) => (
                  <div key={item.label} className="px-4 py-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--signal-brass)]">
                      {item.label}
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-[#EAE6DF]">
                      {item.href ? (
                        <span className="flex flex-wrap items-center gap-3">
                          <a
                            href={item.href}
                            download={item.download}
                            target={item.download ? undefined : '_blank'}
                            rel={item.download ? undefined : 'noreferrer'}
                            className="underline decoration-[var(--signal-brass)] underline-offset-4 hover:text-[var(--signal-brass)]"
                          >
                            {item.value}
                          </a>
                          {item.secondaryLink && (
                            <a
                              href={item.secondaryLink.href}
                              target="_blank"
                              rel="noreferrer"
                              className="underline decoration-[var(--signal-brass)] underline-offset-4 hover:text-[var(--signal-brass)]"
                            >
                              {item.secondaryLink.label}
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
              <div className="mt-5">
                <CopyEmailButton email={PROFILE.email} variant="primary" />
              </div>
            </div>
          </div>

          <footer className="mt-12 border-t border-[var(--hairline)] pt-6 font-mono text-[11px] text-[var(--ink-muted)]">
            {PROFILE.colophon}
          </footer>
        </section>
      </div>
    </div>
  );
}
