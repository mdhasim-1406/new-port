import { useState } from 'react';
import { SectionHeader } from '../components/SectionHeader';
import { CAPABILITIES, TOOLBOX_ROWS } from '../data/portfolio';
import { setHoveredToolboxTarget } from '../lib/scrollStore';
import type { BlueprintAnchorId } from '../types/scene';

const CAPABILITY_TARGETS: Record<string, BlueprintAnchorId> = {
  '01': 'core',
  '02': 'rib',
  '03': 'stratum_03',
  '04': 'stratum_04',
};

const TOOLBOX_TARGETS: Record<string, BlueprintAnchorId> = {
  'Machine Learning': 'rib',
  'LLMs & Agents': 'core',
  'Languages & Web': 'stratum_03',
  'Data & Architecture': 'stratum_02',
  Delivery: 'stratum_01',
};

export function CapabilitiesSection() {
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const handleActivate = (key: string, target: BlueprintAnchorId | undefined) => {
    setActiveKey(key);
    setHoveredToolboxTarget(target ?? null);
  };

  const handleDeactivate = () => {
    setActiveKey(null);
    setHoveredToolboxTarget(null);
  };

  return (
    <section
      id="capabilities"
      data-act-index={1}
      aria-labelledby="capabilities-heading"
      className="relative border-b border-[var(--hairline)] py-24 md:py-32"
    >
      <div className="w-full md:max-w-[54%]">
        <SectionHeader
          index="02"
          eyebrow="WHAT I BUILD"
          heading="End-to-end systems from retrieval pipelines to production APIs."
          headingId="capabilities-heading"
        />

        {/* 4 Capability Pillars in 1px Hairline-Bordered Grid */}
        <div className="grid grid-cols-1 border-t border-l border-[var(--hairline)] sm:grid-cols-2">
          {CAPABILITIES.map((pillar) => {
            const target = CAPABILITY_TARGETS[pillar.index];
            const rowKey = `cap-${pillar.index}`;
            const isHighlighted = activeKey === rowKey;

            return (
              <article
                key={pillar.index}
                tabIndex={0}
                onMouseEnter={() => handleActivate(rowKey, target)}
                onMouseLeave={handleDeactivate}
                onFocus={() => handleActivate(rowKey, target)}
                onBlur={handleDeactivate}
                className={`relative flex flex-col justify-between border-r border-b border-[var(--hairline)] p-5 transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--signal-accent)] ${
                  isHighlighted ? 'bg-[var(--bg-elevated)]' : 'bg-[var(--bg-canvas)]/92'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-0 bottom-0 left-0 w-[2px] bg-[var(--signal-accent)] transition-opacity duration-200 ${
                    isHighlighted ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <div>
                  <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--signal-accent)]">
                    {pillar.index}
                  </div>
                  <h3 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2.5 text-[13.5px] leading-[1.58] text-[var(--ink-muted)]">
                    {pillar.description}
                  </p>
                </div>

                <p className="mt-5 border-t border-[var(--hairline)] pt-3 font-mono text-[11px] leading-[1.6] text-[var(--ink-muted)]">
                  {pillar.tools.join(' · ')}
                </p>
              </article>
            );
          })}
        </div>

        {/* Toolbox Typographic Key-Value Rows */}
        <div className="mt-14 bg-[var(--bg-canvas)]/92">
          <div className="mb-4 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
            <span>Toolbox</span>
            <span className="text-[var(--signal-accent)]">05 Domains</span>
          </div>

          <dl className="border-t border-[var(--hairline)]">
            {TOOLBOX_ROWS.map((row) => {
              const target = TOOLBOX_TARGETS[row.category];
              const rowKey = `toolbox-${row.category}`;
              const isHighlighted = activeKey === rowKey;

              return (
                <div
                  key={row.category}
                  tabIndex={0}
                  onMouseEnter={() => handleActivate(rowKey, target)}
                  onMouseLeave={handleDeactivate}
                  onFocus={() => handleActivate(rowKey, target)}
                  onBlur={handleDeactivate}
                  className={`relative grid cursor-default grid-cols-1 gap-1.5 border-b border-[var(--hairline)] py-3.5 pl-3 transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--signal-accent)] sm:grid-cols-[180px_1fr] sm:gap-6 ${
                    isHighlighted ? 'bg-[var(--bg-elevated)]' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-2 bottom-2 left-0 w-[2px] bg-[var(--signal-accent)] transition-opacity duration-200 ${
                      isHighlighted ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)]">
                    {row.category}
                  </dt>
                  <dd className="text-[13.5px] leading-[1.6] text-[var(--ink-muted)]">
                    {row.items.join(' · ')}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>
    </section>
  );
}
