import { useEffect, useMemo, useRef, useState } from 'react';
import { CAPABILITIES, PROCESS_PRINCIPLES, TOOLBOX_ROWS } from '../data/portfolio';
import { flyToProgress, setHoveredCapabilityIndex } from '../lib/sanctuaryStore';
import type { QuantumBeatId } from '../types/sanctuary';

interface TokenRun {
  text: string;
  startTok: number;
  words: string[];
}

function buildRun(text: string, cursor: { count: number }): TokenRun {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const startTok = cursor.count;
  cursor.count += words.length;
  return { text, startTok, words };
}

function TokenSequence({
  run,
  immediate,
  className,
}: {
  run: TokenRun;
  immediate: boolean;
  className?: string;
}) {
  return (
    <span className={className}>
      {run.words.map((word, idx) => (
        <span
          key={`${run.startTok}-${idx}`}
          data-tok={run.startTok + idx}
          style={{ display: immediate ? 'inline' : 'none' }}
        >
          {idx > 0 ? ` ${word}` : word}
        </span>
      ))}
    </span>
  );
}

/**
 * Cinema-grade Sci-Fi Live-Streaming AI Diagnostic Console (Chamber 02):
 * - Anodized dark slate shielding (`rgba(8, 13, 18, 0.92)`) with 4 brushed-brass `#C69B6D` L-brackets
 * - Self-contained RAF word-by-word telemetry printer (~58 words/sec + 120ms boot line, 0 React per-word re-renders)
 * - Live active `#38BDF8` cursor (`▍`) tracking current token + interactive 02-A/02-B tabs & replay
 * - Coupled capability row hover lighting up instanced Blender waveguide pylons in warm brass/cyan
 */
export function QuantumAIConsole({
  quantumBeat,
  prefersReducedMotion,
}: {
  quantumBeat: QuantumBeatId;
  prefersReducedMotion: boolean;
}) {
  const [replayNonce, setReplayNonce] = useState(0);
  const [manualOverride, setManualOverride] = useState<{
    forPropBeat: QuantumBeatId;
    beat: QuantumBeatId;
  } | null>(null);
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);

  const readoutRef = useRef<HTMLDivElement>(null);
  const statusLabelRef = useRef<HTMLSpanElement>(null);
  const progressRailRef = useRef<HTMLDivElement>(null);
  const bootLineRef = useRef<HTMLParagraphElement>(null);
  const donePromptRef = useRef<HTMLParagraphElement>(null);

  const activeBeat =
    manualOverride && manualOverride.forPropBeat === quantumBeat
      ? manualOverride.beat
      : quantumBeat;

  const tokenizedData = useMemo(() => {
    const capCursor = { count: 0 };
    const capRows = CAPABILITIES.map((pillar) => ({
      pillar,
      indexRun: buildRun(pillar.index, capCursor),
      titleRun: buildRun(pillar.title, capCursor),
      toolsRun: buildRun(pillar.tools.slice(0, 4).join(' · '), capCursor),
      descRun: buildRun(pillar.description, capCursor),
    }));
    const capToolbox = TOOLBOX_ROWS.slice(0, 4).map((row) => ({
      category: row.category,
      catRun: buildRun(row.category, capCursor),
      itemsRun: buildRun(row.items.slice(0, 3).join(' · '), capCursor),
    }));

    const prinCursor = { count: 0 };
    const prinRows = PROCESS_PRINCIPLES.map((principle) => ({
      principle,
      indexRun: buildRun(principle.index, prinCursor),
      titleRun: buildRun(principle.title, prinCursor),
      detailRun: buildRun(principle.detail, prinCursor),
    }));

    return {
      capRows,
      capToolbox,
      capTotalTokens: capCursor.count,
      prinRows,
      prinTotalTokens: prinCursor.count,
    };
  }, []);

  const totalTokens =
    activeBeat === 'capabilities'
      ? tokenizedData.capTotalTokens
      : tokenizedData.prinTotalTokens;

  useEffect(() => {
    return () => {
      setHoveredCapabilityIndex(null);
    };
  }, []);

  // Drive smooth word-by-word telemetry stream in pure RAF + direct DOM mutations
  useEffect(() => {
    const container = readoutRef.current;
    if (!container) return;

    const tokenEls = Array.from(
      container.querySelectorAll<HTMLElement>('[data-tok]'),
    ).sort((a, b) => Number(a.dataset.tok) - Number(b.dataset.tok));
    const rowEls = Array.from(
      container.querySelectorAll<HTMLElement>('[data-row-start]'),
    );

    const setStatusText = (text: string) => {
      if (statusLabelRef.current) {
        statusLabelRef.current.textContent = text;
      }
    };
    const setRailRatio = (ratio: number) => {
      if (progressRailRef.current) {
        progressRailRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0, ratio)).toFixed(4)})`;
      }
    };

    container.dataset.totalWords = String(tokenEls.length);

    if (prefersReducedMotion || tokenEls.length === 0) {
      for (const el of tokenEls) {
        el.style.display = 'inline';
        el.classList.remove('ai-token-active');
      }
      for (const row of rowEls) {
        row.style.opacity = '1';
      }
      if (bootLineRef.current) bootLineRef.current.style.opacity = '1';
      if (donePromptRef.current) donePromptRef.current.style.opacity = '1';
      setStatusText('SYS.AI // DIAGNOSTIC LOCKED');
      setRailRatio(1);
      container.dataset.streamState = 'locked';
      container.dataset.visibleWords = String(tokenEls.length);
      return;
    }

    // Reset all tokens cleanly before starting stream for the active beat / replay
    for (const el of tokenEls) {
      el.style.display = 'none';
      el.classList.remove('ai-token-active');
    }
    for (const row of rowEls) {
      row.style.opacity = '0';
    }
    if (bootLineRef.current) bootLineRef.current.style.opacity = '1';
    if (donePromptRef.current) donePromptRef.current.style.opacity = '0';

    setStatusText('SYS.AI // STREAMING TELEMETRY');
    setRailRatio(0);
    container.dataset.streamState = 'booting';
    container.dataset.visibleWords = '0';

    const BOOT_MS = 120;
    const WORDS_PER_SEC = 58;
    const total = tokenEls.length;
    const startMs = performance.now();
    let revealed = 0;
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startMs;
      if (elapsed < BOOT_MS) {
        setRailRatio((elapsed / BOOT_MS) * 0.05);
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const streamSec = (elapsed - BOOT_MS) / 1000;
      const targetCount = Math.min(total, Math.floor(streamSec * WORDS_PER_SEC) + 1);

      if (targetCount > revealed) {
        if (revealed > 0) {
          tokenEls[revealed - 1]?.classList.remove('ai-token-active');
        }
        for (let i = revealed; i < targetCount; i++) {
          tokenEls[i].style.display = 'inline';
        }
        revealed = targetCount;

        for (const row of rowEls) {
          const startIdx = Number(row.dataset.rowStart ?? 0);
          if (revealed > startIdx) {
            row.style.opacity = '1';
          }
        }

        if (revealed < total) {
          tokenEls[revealed - 1]?.classList.add('ai-token-active');
          container.dataset.streamState = 'streaming';
        }
        container.dataset.visibleWords = String(revealed);
        setRailRatio(0.05 + (revealed / total) * 0.95);
      }

      if (revealed >= total) {
        tokenEls[total - 1]?.classList.remove('ai-token-active');
        if (donePromptRef.current) donePromptRef.current.style.opacity = '1';
        setStatusText('SYS.AI // DIAGNOSTIC LOCKED');
        setRailRatio(1);
        container.dataset.streamState = 'locked';
        container.dataset.visibleWords = String(total);
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activeBeat, replayNonce, prefersReducedMotion]);

  const handleSelectBeat = (beat: QuantumBeatId) => {
    setManualOverride({ forPropBeat: quantumBeat, beat });
    flyToProgress(beat === 'capabilities' ? 0.59 : 0.74, 1.0);
  };

  const handleReplay = () => {
    setReplayNonce((n) => n + 1);
  };

  return (
    <div
      className="pointer-events-auto relative mx-auto w-full max-w-[760px] border border-[rgba(198,155,109,0.24)] bg-[rgba(8,13,18,0.92)] p-4 text-left [box-shadow:0_24px_64px_rgba(7,11,14,0.72)] sm:p-6"
      data-active-beat={activeBeat}
    >
      {/* 4 Machined 10px Brushed-Brass L-Bracket Corner Ticks */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -left-px h-[10px] w-[10px] border-t-2 border-l-2 border-[#C69B6D]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -right-px h-[10px] w-[10px] border-t-2 border-r-2 border-[#C69B6D]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -left-px h-[10px] w-[10px] border-b-2 border-l-2 border-[#C69B6D]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-px -bottom-px h-[10px] w-[10px] border-r-2 border-b-2 border-[#C69B6D]"
      />

      {/* Live Telemetry Header Bar + 1px Scanning Readout Rail */}
      <div className="relative border-b border-[rgba(198,155,109,0.2)] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 animate-pulse bg-[#38BDF8]"
            />
            <span
              ref={statusLabelRef}
              className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#38BDF8] sm:text-[11px]"
            >
              SYS.AI // STREAMING TELEMETRY
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleSelectBeat('capabilities')}
              aria-pressed={activeBeat === 'capabilities'}
              className={`inline-flex min-h-[38px] cursor-pointer items-center border px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] transition-colors sm:min-h-[36px] sm:px-3 sm:text-[10px] ${
                activeBeat === 'capabilities'
                  ? 'border-[#C69B6D] bg-[rgba(198,155,109,0.14)] text-[#EAE6DF]'
                  : 'border-[var(--hairline)] text-[var(--ink-muted)] hover:border-[rgba(198,155,109,0.45)] hover:text-[#EAE6DF]'
              }`}
            >
              [ 02-A · CAPABILITIES ]
            </button>

            <button
              type="button"
              onClick={() => handleSelectBeat('principles')}
              aria-pressed={activeBeat === 'principles'}
              className={`inline-flex min-h-[38px] cursor-pointer items-center border px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] transition-colors sm:min-h-[36px] sm:px-3 sm:text-[10px] ${
                activeBeat === 'principles'
                  ? 'border-[#38BDF8] bg-[rgba(56,189,248,0.12)] text-[#EAE6DF]'
                  : 'border-[var(--hairline)] text-[var(--ink-muted)] hover:border-[rgba(56,189,248,0.45)] hover:text-[#EAE6DF]'
              }`}
            >
              [ 02-B · PRINCIPLES ]
            </button>

            <button
              type="button"
              onClick={handleReplay}
              aria-label="Replay AI telemetry stream"
              className="inline-flex min-h-[38px] cursor-pointer items-center border border-[var(--hairline)] px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[#C69B6D] transition-colors hover:border-[#C69B6D] hover:bg-[rgba(198,155,109,0.12)] sm:min-h-[36px] sm:px-3 sm:text-[10px]"
            >
              ↻ REPLAY
            </button>
          </div>
        </div>

        {/* 1px Animated Scanning Readout Progress Rail */}
        <div
          ref={progressRailRef}
          aria-hidden="true"
          className="absolute right-0 -bottom-px left-0 h-[1px] origin-left bg-[#38BDF8]"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Streamable Telemetry Readout Body */}
      <div
        ref={readoutRef}
        key={`${activeBeat}-${replayNonce}`}
        data-total-words={totalTokens}
        className="mt-3 max-h-[62svh] touch-pan-y overscroll-contain overflow-y-auto overflow-x-hidden pr-1 [-webkit-overflow-scrolling:touch] md:max-h-none md:overflow-visible md:overscroll-auto md:pr-0"
      >
        <p
          ref={bootLineRef}
          className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#C69B6D] sm:text-[11px]"
        >
          {activeBeat === 'capabilities'
            ? '> MOUNTING CAPABILITY_MATRIX [04 MODULES] // CHENNAI_NODE'
            : '> LOADING ENGINEERING_PROTOCOL [05 INVARIANTS] // PROD_VERIFIED'}
        </p>

        {activeBeat === 'capabilities' ? (
          <div className="mt-2.5">
            <ul className="divide-y divide-[rgba(198,155,109,0.14)] border-t border-[rgba(198,155,109,0.14)]">
              {tokenizedData.capRows.map((item, idx) => {
                const isRowHovered = hoveredRow === idx;
                return (
                  <li
                    key={item.pillar.index}
                    data-row-start={item.indexRun.startTok}
                    onMouseEnter={() => {
                      setHoveredRow(idx);
                      setHoveredCapabilityIndex(idx);
                    }}
                    onMouseLeave={() => {
                      setHoveredRow(null);
                      setHoveredCapabilityIndex(null);
                    }}
                    className={`relative py-2 pl-3 transition-opacity duration-150 sm:py-2.5 ${
                      isRowHovered
                        ? 'border-l-2 border-l-[#C69B6D] bg-[rgba(198,155,109,0.06)]'
                        : 'border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <TokenSequence
                          run={item.indexRun}
                          immediate={prefersReducedMotion}
                          className="font-mono text-[10px] text-[#C69B6D]"
                        />
                        <TokenSequence
                          run={item.titleRun}
                          immediate={prefersReducedMotion}
                          className="font-sans text-[14px] font-medium tracking-[-0.015em] text-[#EAE6DF] sm:text-[15px]"
                        />
                      </div>
                      <TokenSequence
                        run={item.toolsRun}
                        immediate={prefersReducedMotion}
                        className="hidden font-mono text-[10px] text-[#38BDF8] sm:inline"
                      />
                    </div>
                    <p className="mt-1 pl-6 text-[12px] leading-[1.45] text-[#9AA6AE] sm:text-[12.5px]">
                      <TokenSequence run={item.descRun} immediate={prefersReducedMotion} />
                    </p>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-[rgba(198,155,109,0.18)] pt-2.5 sm:grid-cols-4">
              {tokenizedData.capToolbox.map((row) => (
                <div key={row.category} data-row-start={row.catRun.startTok}>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#C69B6D]">
                    <TokenSequence run={row.catRun} immediate={prefersReducedMotion} />
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] leading-[1.4] text-[#EAE6DF]/85">
                    <TokenSequence run={row.itemsRun} immediate={prefersReducedMotion} />
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-2.5">
            <ul className="divide-y divide-[rgba(198,155,109,0.14)] border-t border-[rgba(198,155,109,0.14)]">
              {tokenizedData.prinRows.map((item) => (
                <li
                  key={item.principle.index}
                  data-row-start={item.indexRun.startTok}
                  className="py-2 pl-2 transition-opacity duration-150 sm:py-2.5"
                >
                  <div className="flex items-baseline gap-2.5">
                    <TokenSequence
                      run={item.indexRun}
                      immediate={prefersReducedMotion}
                      className="shrink-0 font-mono text-[10px] text-[#C69B6D]"
                    />
                    <h2 className="font-sans text-[14px] font-medium tracking-[-0.015em] text-[#EAE6DF] sm:text-[15px]">
                      <TokenSequence run={item.titleRun} immediate={prefersReducedMotion} />
                    </h2>
                  </div>
                  <p className="mt-1 pl-6 text-[12px] leading-[1.45] text-[#9AA6AE] sm:text-[12.5px]">
                    <TokenSequence run={item.detailRun} immediate={prefersReducedMotion} />
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Parked completion prompt line */}
        <p
          ref={donePromptRef}
          style={{ opacity: prefersReducedMotion ? 1 : 0 }}
          className="mt-3 border-t border-[rgba(198,155,109,0.16)] pt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-[#9AA6AE] transition-opacity duration-200 sm:text-[10px]"
        >
          &gt; AWAITING INPUT // SCROLL TO CONTACT_REALM
          <span aria-hidden="true" className="ai-cursor-block">
            ▍
          </span>
        </p>
      </div>
    </div>
  );
}
