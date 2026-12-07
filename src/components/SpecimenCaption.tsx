import { useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  scrollStore,
  subscribeBlueprintState,
  subscribeCaption,
  subscribeInteraction,
} from '../lib/scrollStore';

export interface SpecimenCaptionProps {
  hidden?: boolean;
}

const getCaptionSnapshot = () => scrollStore.captionLabel;
const getInteractionSnapshot = () => scrollStore.hasInteractedWithSculpture;
const getBlueprintPinSnapshot = () =>
  scrollStore.viewMode === 'exploded' ||
  scrollStore.activeAct === 1 ||
  scrollStore.hoveredToolboxTarget !== null ||
  (scrollStore.activeAct === 2 && scrollStore.hoveredProjectId !== null) ||
  (scrollStore.hoveredPart !== null && scrollStore.viewMode === 'assembled');

export function SpecimenCaption({ hidden = false }: SpecimenCaptionProps) {
  const caption = useSyncExternalStore(subscribeCaption, getCaptionSnapshot, getCaptionSnapshot);
  const hasInteracted = useSyncExternalStore(
    subscribeInteraction,
    getInteractionSnapshot,
    getInteractionSnapshot,
  );
  const blueprintPinActive = useSyncExternalStore(
    subscribeBlueprintState,
    getBlueprintPinSnapshot,
    getBlueprintPinSnapshot,
  );
  const prefersReducedMotion = useReducedMotion();

  const showLabel = !hidden && !blueprintPinActive && caption.length > 0;
  const showHint = !hidden && !hasInteracted && scrollStore.activeAct === 0;

  return (
    <aside
      aria-live="polite"
      aria-label="Apparatus state"
      className="pointer-events-none fixed right-[var(--gutter)] bottom-5 z-20 hidden lg:flex lg:flex-col lg:items-end lg:gap-1"
    >
      <AnimatePresence mode="wait">
        {showLabel && (
          <motion.span
            key={caption}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="inline-flex items-center gap-2.5 border-l border-[var(--hairline)] bg-[var(--bg-canvas)]/90 py-1 pl-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]"
          >
            <span className="h-1.5 w-1.5 shrink-0 bg-[var(--signal-accent)]" aria-hidden="true" />
            <span>{caption}</span>
          </motion.span>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showHint && (
          <motion.span
            key="interaction-hint"
            initial={prefersReducedMotion ? { opacity: 0.72 } : { opacity: 0 }}
            animate={{ opacity: 0.72 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--ink-muted)]"
          >
            DRAG OR CLICK CORE
          </motion.span>
        )}
      </AnimatePresence>
    </aside>
  );
}
