import { useEffect, useMemo, useRef, useState } from 'react';
import { CAPABILITIES, PROCESS_PRINCIPLES, TOOLBOX_ROWS } from '../data/portfolio';
import { flyToProgress, sanctuaryStore } from '../lib/sanctuaryStore';
import type { QuantumBeatId } from '../types/sanctuary';

interface TokenRun {
  text: string;
  startTok: number;
  words: string[];
}

function buildRun(text: string, cursor: { count: number }): TokenRun {
  // Attach interpunct separators cleanly to the preceding token so they do not bloat word pacing
  const rawWords = text.trim().split(/\s+/).filter(Boolean);
  const words: string[] = [];
  for (const token of rawWords) {
    if (token === '·' && words.length > 0) {
      words[words.length - 1] = `${words[words.length - 1]} ·`;
    } else {
      words.push(token);
    }
  }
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
 * - Starts streaming ONLY after visible entry (`0.53 <= visualProgress < 0.81`) and 240ms HUD deploy
 * - Resets cleanly back to 0 words whenever leaving Chamber 02 (`< 0.49` or `> 0.83`)
 * - Streams live at ~28 words/sec with 110ms row beats, bright cyan `▍` cursor, and `[ SKIP ]` / `[ ↻ REPLAY ]` toggle
 * - Completely `pointer-events-none` across body/text (only header buttons accept taps) with zero inner mobile scroll trap
 */
export function QuantumAIConsole({
  quantumBeat,
  prefersReducedMotion,
}: {
  quantumBeat: QuantumBeatId;
  prefersReducedMotion: boolean;
}) {
  const [replayNonce, setReplayNonce] = useState(0);
  const [streamDone, setStreamDone] = useState(() => prefersReducedMotion);
  const [manualOverride, setManualOverride] = useState<{
    forPropBeat: QuantumBeatId;
    beat: QuantumBeatId;
  } | null>(null);

  const shellRef = useRef<HTMLDivElement>(null);
  const scanSweepRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLDivElement>(null);
  const statusLabelRef = useRef<HTMLSpanElement>(null);
  const progressRailRef = useRef<HTMLDivElement>(null);
  const bootLineRef = useRef<HTMLParagraphElement>(null);
  const donePromptRef = useRef<HTMLParagraphElement>(null);
  const skipTriggerRef = useRef<(() => void) | null>(null);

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

  // visualProgress-gated HUD deploy + 300ms boot + ~28wps live token streamer
  useEffect(() => {
    const container = readoutRef.current;
    const shell = shellRef.current;
    if (!container || !shell) return;

    const allTokenEls = Array.from(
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

    const bootString =
      activeBeat === 'capabilities'
        ? '> MOUNTING CAPABILITY_MATRIX [04 MODULES]...'
        : '> LOADING ENGINEERING_PROTOCOL [05 INVARIANTS]...';

    const revealAllImmediately = (locked: boolean) => {
      for (const el of allTokenEls) {
        el.style.display = 'inline';
        el.classList.remove('ai-token-active');
      }
      for (const row of rowEls) {
        row.style.opacity = '1';
      }
      if (bootLineRef.current) {
        bootLineRef.current.textContent = bootString;
        bootLineRef.current.classList.remove('ai-token-active');
        bootLineRef.current.style.opacity = '1';
      }
      if (donePromptRef.current) {
        donePromptRef.current.style.opacity = '1';
      }
      shell.style.opacity = '1';
      shell.classList.remove('ai-hud-deploying');
      setStatusText('SYS.AI // DIAGNOSTIC LOCKED');
      setRailRatio(1);
      container.dataset.streamState = 'locked';
      container.dataset.visibleWords = String(allTokenEls.length);
      container.dataset.totalWords = String(allTokenEls.length);
      if (locked) {
        setStreamDone(true);
      }
    };

    const resetToIdle = () => {
      for (const el of allTokenEls) {
        el.style.display = 'none';
        el.classList.remove('ai-token-active');
      }
      for (const row of rowEls) {
        row.style.opacity = '0';
      }
      if (bootLineRef.current) {
        bootLineRef.current.textContent = '';
        bootLineRef.current.classList.remove('ai-token-active');
        bootLineRef.current.style.opacity = '1';
      }
      if (donePromptRef.current) {
        donePromptRef.current.style.opacity = '0';
      }
      shell.classList.remove('ai-hud-deploying');
      if (scanSweepRef.current) {
        scanSweepRef.current.classList.remove('ai-header-scanline');
      }
      setStatusText('SYS.AI // STANDBY');
      setRailRatio(0);
      container.dataset.streamState = 'idle';
      container.dataset.visibleWords = '0';
    };

    if (prefersReducedMotion || allTokenEls.length === 0) {
      revealAllImmediately(true);
      skipTriggerRef.current = () => revealAllImmediately(true);
      return () => {
        skipTriggerRef.current = null;
      };
    }

    // Build visible-token schedule (~28-32 words/sec + 110ms beat per main row so full beat finishes < 4.1s)
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640;
    const activeTokenEls = allTokenEls.filter(
      (el) => isDesktop || !el.closest('.sm\\:inline'),
    );
    const hiddenDesktopEls = allTokenEls.filter((el) => !activeTokenEls.includes(el));
    const total = activeTokenEls.length;
    const mainRowStarts = new Set(
      Array.from(container.querySelectorAll<HTMLElement>('li[data-row-start]')).map((r) =>
        Number(r.dataset.rowStart ?? 0),
      ),
    );

    const MS_PER_WORD = isDesktop ? 28 : 34; // ~29wps mobile, ~35wps desktop so all tokens complete in ~3.8s-4.0s
    const ROW_BEAT_MS = 110;
    const DEPLOY_BOOT_MS = 260;

    const tokenScheduleMs: number[] = [];
    let accMs = 0;
    let seenFirstRow = false;
    for (let i = 0; i < total; i++) {
      const tokIdx = Number(activeTokenEls[i].dataset.tok ?? i);
      if (mainRowStarts.has(tokIdx)) {
        if (seenFirstRow) {
          accMs += ROW_BEAT_MS;
        }
        seenFirstRow = true;
      }
      tokenScheduleMs.push(accMs);
      accMs += MS_PER_WORD;
    }

    resetToIdle();
    container.dataset.totalWords = String(total);
    setStreamDone(false);

    let entered = false;
    let skipped = false;
    let completed = false;
    let entryStartMs = 0;
    let revealed = 0;
    let rafId = 0;

    skipTriggerRef.current = () => {
      skipped = true;
      completed = true;
      entered = true;
      revealAllImmediately(true);
    };

    const tick = (now: number) => {
      if (skipped || completed) return;

      const v = sanctuaryStore.visualProgress;

      // Reset cleanly whenever leaving Chamber 02 bounds
      if (entered && (v < 0.49 || v > 0.83)) {
        entered = false;
        revealed = 0;
        setStreamDone(false);
        resetToIdle();
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Hold idle during wormhole/breach until console enters visible Chamber 02 (0.53..0.81)
      if (!entered) {
        if (v >= 0.53 && v < 0.81) {
          entered = true;
          entryStartMs = now;
          shell.style.opacity = '1';
          shell.classList.add('ai-hud-deploying');
          if (scanSweepRef.current) {
            scanSweepRef.current.classList.add('ai-header-scanline');
          }
          setStatusText('SYS.AI // STREAMING TELEMETRY');
          container.dataset.streamState = 'booting';
        } else {
          shell.style.opacity = '0';
          rafId = window.requestAnimationFrame(tick);
          return;
        }
      }

      const elapsed = now - entryStartMs;

      // 300ms boot sequence overlapping the 240ms HUD deploy
      if (elapsed < DEPLOY_BOOT_MS) {
        const bootRatio = Math.min(1, elapsed / DEPLOY_BOOT_MS);
        const chars = Math.max(1, Math.floor(bootString.length * bootRatio));
        if (bootLineRef.current) {
          bootLineRef.current.textContent = bootString.slice(0, chars);
          bootLineRef.current.classList.add('ai-token-active');
        }
        setRailRatio(bootRatio * 0.08);
        container.dataset.streamState = 'booting';
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (bootLineRef.current) {
        bootLineRef.current.textContent = bootString;
        bootLineRef.current.classList.remove('ai-token-active');
      }

      const streamElapsed = elapsed - DEPLOY_BOOT_MS;
      let targetCount = revealed;
      while (targetCount < total && tokenScheduleMs[targetCount] <= streamElapsed) {
        targetCount += 1;
      }

      if (targetCount > revealed) {
        if (revealed > 0) {
          activeTokenEls[revealed - 1]?.classList.remove('ai-token-active');
        }
        for (let i = revealed; i < targetCount; i++) {
          activeTokenEls[i].style.display = 'inline';
        }
        revealed = targetCount;

        for (const row of rowEls) {
          const startIdx = Number(row.dataset.rowStart ?? 0);
          const firstActiveTok = Number(activeTokenEls[revealed - 1]?.dataset.tok ?? 0);
          if (firstActiveTok >= startIdx) {
            row.style.opacity = '1';
          }
        }

        if (revealed < total) {
          activeTokenEls[revealed - 1]?.classList.add('ai-token-active');
          container.dataset.streamState = 'streaming';
        }
        container.dataset.visibleWords = String(revealed);
        setRailRatio(0.08 + (revealed / total) * 0.92);
      }

      if (revealed >= total) {
        completed = true;
        for (const hiddenEl of hiddenDesktopEls) {
          hiddenEl.style.display = 'inline';
        }
        activeTokenEls[total - 1]?.classList.remove('ai-token-active');
        if (donePromptRef.current) {
          donePromptRef.current.style.opacity = '1';
        }
        setStatusText('SYS.AI // DIAGNOSTIC LOCKED');
        setRailRatio(1);
        container.dataset.streamState = 'locked';
        container.dataset.visibleWords = String(total);
        setStreamDone(true);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      skipTriggerRef.current = null;
      window.cancelAnimationFrame(rafId);
    };
  }, [activeBeat, replayNonce, prefersReducedMotion]);

  const handleSelectBeat = (beat: QuantumBeatId) => {
    setManualOverride({ forPropBeat: quantumBeat, beat });
    flyToProgress(beat === 'capabilities' ? 0.59 : 0.74, 1.0);
  };

  const handleActionToggle = () => {
    if (!streamDone) {
      skipTriggerRef.current?.();
    } else {
      setStreamDone(false);
      setReplayNonce((n) => n + 1);
    }
  };

  return (
    <div
      ref={shellRef}
      style={{ opacity: prefersReducedMotion ? 1 : 0 }}
      className="pointer-events-none relative mx-auto w-full max-w-[760px] border border-[rgba(198,155,109,0.24)] bg-[rgba(8,13,18,0.92)] p-3.5 text-left [box-shadow:0_24px_64px_rgba(7,11,14,0.72)] sm:p-6"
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

      {/* Live Telemetry Header Bar + Hairline Scan Sweep + 1px Readout Progress Rail */}
      <div className="relative overflow-hidden border-b border-[rgba(198,155,109,0.2)] pb-2 sm:pb-3">
        <div
          ref={scanSweepRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-[linear-gradient(90deg,rgba(56,189,248,0)_0%,rgba(56,189,248,0.16)_50%,rgba(56,189,248,0)_100%)] opacity-0"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 animate-pulse bg-[#38BDF8]"
            />
            <span
              ref={statusLabelRef}
              className="font-mono text-[9.5px] uppercase tracking-[0.15em] text-[#38BDF8] sm:text-[11px]"
            >
              SYS.AI // STANDBY
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => handleSelectBeat('capabilities')}
              aria-pressed={activeBeat === 'capabilities'}
              className={`pointer-events-auto inline-flex min-h-[32px] cursor-pointer items-center whitespace-nowrap border px-1.5 py-1 font-mono text-[8px] uppercase tracking-[0.08em] transition-colors sm:min-h-[36px] sm:px-3 sm:text-[10px] sm:tracking-[0.12em] ${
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
              className={`pointer-events-auto inline-flex min-h-[32px] cursor-pointer items-center whitespace-nowrap border px-1.5 py-1 font-mono text-[8px] uppercase tracking-[0.08em] transition-colors sm:min-h-[36px] sm:px-3 sm:text-[10px] sm:tracking-[0.12em] ${
                activeBeat === 'principles'
                  ? 'border-[#38BDF8] bg-[rgba(56,189,248,0.12)] text-[#EAE6DF]'
                  : 'border-[var(--hairline)] text-[var(--ink-muted)] hover:border-[rgba(56,189,248,0.45)] hover:text-[#EAE6DF]'
              }`}
            >
              [ 02-B · PRINCIPLES ]
            </button>

            <button
              type="button"
              onClick={handleActionToggle}
              aria-label={streamDone ? 'Replay AI telemetry stream' : 'Skip AI typing animation'}
              className="pointer-events-auto inline-flex min-h-[32px] cursor-pointer items-center whitespace-nowrap border border-[var(--hairline)] px-1.5 py-1 font-mono text-[8px] uppercase tracking-[0.08em] text-[#C69B6D] transition-colors hover:border-[#C69B6D] hover:bg-[rgba(198,155,109,0.12)] sm:min-h-[36px] sm:px-3 sm:text-[10px] sm:tracking-[0.12em]"
            >
              {streamDone ? '[ ↻ REPLAY ]' : '[ SKIP ]'}
            </button>
          </div>
        </div>

        {/* 1px Animated Scanning Readout Progress Rail */}
        <div
          ref={progressRailRef}
          aria-hidden="true"
          className="pointer-events-none absolute right-0 -bottom-px left-0 h-[1px] origin-left bg-[#38BDF8]"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Streamable Telemetry Readout Body (Zero scroll trap on mobile, compact fit inside 390x844) */}
      <div
        ref={readoutRef}
        key={`${activeBeat}-${replayNonce}`}
        data-total-words={totalTokens}
        className="pointer-events-none mt-2 sm:mt-3"
      >
        <p
          ref={bootLineRef}
          className="min-h-[14px] font-mono text-[9.5px] uppercase tracking-[0.13em] text-[#C69B6D] sm:min-h-[16px] sm:text-[11px]"
        />

        {activeBeat === 'capabilities' ? (
          <div className="mt-1.5 sm:mt-2.5">
            <ul className="divide-y divide-[rgba(198,155,109,0.14)] border-t border-[rgba(198,155,109,0.14)]">
              {tokenizedData.capRows.map((item) => (
                <li
                  key={item.pillar.index}
                  data-row-start={item.indexRun.startTok}
                  className="py-1.5 pl-1.5 transition-opacity duration-150 sm:py-2.5 sm:pl-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                    <div className="flex items-baseline gap-2">
                      <TokenSequence
                        run={item.indexRun}
                        immediate={prefersReducedMotion}
                        className="font-mono text-[9.5px] text-[#C69B6D] sm:text-[10px]"
                      />
                      <TokenSequence
                        run={item.titleRun}
                        immediate={prefersReducedMotion}
                        className="font-sans text-[12.5px] font-medium tracking-[-0.015em] text-[#EAE6DF] sm:text-[15px]"
                      />
                    </div>
                    <TokenSequence
                      run={item.toolsRun}
                      immediate={prefersReducedMotion}
                      className="hidden font-mono text-[10px] text-[#38BDF8] sm:inline"
                    />
                  </div>
                  <p className="mt-0.5 pl-5 text-[11px] leading-[1.35] text-[#9AA6AE] sm:mt-1 sm:pl-6 sm:text-[12.5px] sm:leading-[1.45]">
                    <TokenSequence run={item.descRun} immediate={prefersReducedMotion} />
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[rgba(198,155,109,0.18)] pt-2 sm:mt-3 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-2 sm:pt-2.5">
              {tokenizedData.capToolbox.map((row) => (
                <div key={row.category} data-row-start={row.catRun.startTok}>
                  <p className="font-mono text-[8.5px] uppercase tracking-[0.13em] text-[#C69B6D] sm:text-[9px]">
                    <TokenSequence run={row.catRun} immediate={prefersReducedMotion} />
                  </p>
                  <p className="mt-0.5 font-mono text-[9px] leading-[1.32] text-[#EAE6DF]/85 sm:text-[10px] sm:leading-[1.4]">
                    <TokenSequence run={row.itemsRun} immediate={prefersReducedMotion} />
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-1.5 sm:mt-2.5">
            <ul className="divide-y divide-[rgba(198,155,109,0.14)] border-t border-[rgba(198,155,109,0.14)]">
              {tokenizedData.prinRows.map((item) => (
                <li
                  key={item.principle.index}
                  data-row-start={item.indexRun.startTok}
                  className="py-1.5 pl-1.5 transition-opacity duration-150 sm:py-2.5 sm:pl-2"
                >
                  <div className="flex items-baseline gap-2">
                    <TokenSequence
                      run={item.indexRun}
                      immediate={prefersReducedMotion}
                      className="shrink-0 font-mono text-[9.5px] text-[#C69B6D] sm:text-[10px]"
                    />
                    <h2 className="font-sans text-[12.5px] font-medium tracking-[-0.015em] text-[#EAE6DF] sm:text-[15px]">
                      <TokenSequence run={item.titleRun} immediate={prefersReducedMotion} />
                    </h2>
                  </div>
                  <p className="mt-0.5 pl-5 text-[11px] leading-[1.35] text-[#9AA6AE] sm:mt-1 sm:pl-6 sm:text-[12.5px] sm:leading-[1.45]">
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
          className="mt-2 border-t border-[rgba(198,155,109,0.16)] pt-1.5 font-mono text-[8.5px] uppercase tracking-[0.14em] text-[#9AA6AE] transition-opacity duration-200 sm:mt-3 sm:pt-2 sm:text-[10px]"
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
