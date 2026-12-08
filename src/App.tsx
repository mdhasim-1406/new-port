import { useEffect, useRef, useState } from 'react';
import { SanctuaryCanvas } from './scene/SanctuaryCanvas';
import { SanctuaryFrame } from './components/SanctuaryFrame';
import { ChamberOverlays } from './components/ChamberOverlays';
import { IndexOverlay } from './components/IndexOverlay';
import { SpatialCaseStudy } from './components/SpatialCaseStudy';
import { DebugInspector } from './components/DebugInspector';
import { initSanctuaryScroll } from './lib/lenis';

function isDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('debug') === '1';
}

export function App() {
  const [debug] = useState<boolean>(() => isDebugEnabled());
  const spacerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return initSanctuaryScroll(spacerRef.current);
  }, []);

  return (
    <div
      className="relative min-h-screen w-full bg-[var(--bg-void)] text-[var(--ink-primary)]"
      style={{ touchAction: 'pan-y', overscrollBehaviorY: 'none' }}
    >
      <SanctuaryCanvas />

      <SanctuaryFrame />
      <main id="main">
        <ChamberOverlays />
      </main>
      <IndexOverlay />
      <SpatialCaseStudy />

      <div className="studio-grain" aria-hidden="true" />
      {debug && <DebugInspector />}

      <div
        ref={spacerRef}
        aria-hidden="true"
        className="pointer-events-none relative z-0 h-[780vh] w-full select-none"
        style={{ touchAction: 'pan-y' }}
      />
    </div>
  );
}

export default App;
