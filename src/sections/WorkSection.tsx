import { ArrowRight } from 'lucide-react';
import { SectionHeader } from '../components/SectionHeader';
import { PROJECTS, type PortfolioProject } from '../data/portfolio';
import { setHoveredProject } from '../lib/scrollStore';

export interface WorkSectionProps {
  onSelectProject: (project: PortfolioProject) => void;
}

export function WorkSection({ onSelectProject }: WorkSectionProps) {
  return (
    <section
      id="work"
      data-act-index={2}
      aria-labelledby="work-heading"
      className="relative border-b border-[var(--hairline)] py-24 md:py-32"
    >
      <div className="w-full md:max-w-[54%]">
        <SectionHeader
          index="03"
          eyebrow="SELECTED WORK"
          heading="Four production builds anchored in measurable reliability."
          headingId="work-heading"
        />

        <div className="border-t border-[var(--hairline)] bg-[var(--bg-canvas)]/92">
          {PROJECTS.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project)}
              onMouseEnter={() => setHoveredProject(project.id)}
              onMouseLeave={() => setHoveredProject(null)}
              onFocus={() => setHoveredProject(project.id)}
              onBlur={() => setHoveredProject(null)}
              className="group block w-full cursor-pointer border-b border-[var(--hairline)] px-2 py-6 text-left transition-colors duration-200 hover:bg-[var(--bg-elevated)] focus-visible:bg-[var(--bg-elevated)] focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--signal-accent)] sm:px-4"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4 sm:gap-5">
                  <span className="mt-1 shrink-0 font-mono text-[12px] text-[var(--signal-accent)]">
                    {project.index}
                  </span>

                  <div>
                    <h3 className="text-[clamp(1.25rem,2vw,1.6rem)] font-medium tracking-[-0.025em] text-[var(--ink-primary)] transition-colors group-hover:text-[var(--signal-accent)]">
                      {project.title}
                    </h3>
                    <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                      {project.subtitle}
                    </p>
                    <p className="mt-3 max-w-[54ch] text-[14px] leading-[1.58] text-[var(--ink-muted)]">
                      {project.summary}
                    </p>
                    <p className="mt-3.5 font-mono text-[11px] leading-[1.6] text-[var(--ink-primary)]/80">
                      {project.stack.join(' · ')}
                    </p>
                  </div>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1.5 self-start font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] sm:mt-1">
                  <span>Details</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[var(--signal-accent)] transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
