import { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { StudioCanvas } from './scene/StudioCanvas';
import { TopBar } from './components/TopBar';
import { BlueprintOverlay } from './components/BlueprintOverlay';
import { SpecimenCaption } from './components/SpecimenCaption';
import { ProjectDrawer } from './components/ProjectDrawer';
import { DebugInspector } from './components/DebugInspector';
import { HeroSection } from './sections/HeroSection';
import { CapabilitiesSection } from './sections/CapabilitiesSection';
import { WorkSection } from './sections/WorkSection';
import { ProcessSection } from './sections/ProcessSection';
import { ContactSection } from './sections/ContactSection';
import {
  registerLenis,
  scrollStore,
  setActiveAct,
  setSelectedProject,
  setStudioTheme,
  setViewMode,
  subscribeViewMode,
} from './lib/scrollStore';
import type { PortfolioProject } from './data/portfolio';
import type { StudioTheme, ViewMode } from './types/scene';

gsap.registerPlugin(ScrollTrigger);

function isDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('debug') === '1';
}

export function App() {
  const [theme, setTheme] = useState<StudioTheme>('basalt');
  const [viewMode, setViewModeState] = useState<ViewMode>('assembled');
  const [selectedProject, setSelectedProjectState] = useState<PortfolioProject | null>(null);
  const [debug] = useState<boolean>(() => isDebugEnabled());
  const railRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setStudioTheme(theme);
  }, [theme]);

  useEffect(() => {
    setViewMode(viewMode);
  }, [viewMode]);

  useEffect(() => subscribeViewMode(setViewModeState), []);

  useEffect(() => {
    setSelectedProject(selectedProject?.id ?? null);
  }, [selectedProject]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    let onTick: ((time: number) => void) | null = null;

    if (!prefersReduced) {
      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

      registerLenis({
        stop: () => lenis?.stop(),
        start: () => lenis?.start(),
        scrollTo: (target, opts) => lenis?.scrollTo(target, opts),
      });

      lenis.on('scroll', ({ progress, velocity }: { progress: number; velocity: number }) => {
        scrollStore.progress = Number.isFinite(progress) ? progress : 0;
        scrollStore.velocity = Number.isFinite(velocity) ? velocity : 0;
        ScrollTrigger.update();
      });

      onTick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(onTick);
      gsap.ticker.lagSmoothing(0);
    }

    const onNativeScroll = () => {
      if (lenis) return;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollStore.progress = Math.min(1, Math.max(0, window.scrollY / max));
      ScrollTrigger.update();
    };
    window.addEventListener('scroll', onNativeScroll, { passive: true });

    const ctx = gsap.context(() => {
      const sections = gsap.utils.toArray<HTMLElement>('[data-act-index]');
      sections.forEach((section, idx) => {
        ScrollTrigger.create({
          trigger: section,
          start: 'top center',
          end: 'bottom center',
          onEnter: () => {
            setActiveAct(idx);
          },
          onEnterBack: () => {
            setActiveAct(idx);
          },
        });
      });

      ScrollTrigger.create({
        trigger: railRef.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          scrollStore.progress = self.progress;
        },
      });
    }, railRef);

    const handlePointerMove = (e: PointerEvent) => {
      scrollStore.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      scrollStore.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', onNativeScroll);
      ctx.revert();
      if (onTick) {
        gsap.ticker.remove(onTick);
      }
      registerLenis(null);
      lenis?.destroy();
    };
  }, []);

  return (
    <div className="relative min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <StudioCanvas theme={theme} viewMode={viewMode} />
      <TopBar
        theme={theme}
        onThemeChange={setTheme}
        viewMode={viewMode}
        onViewModeChange={setViewModeState}
      />

      <main
        id="main"
        ref={railRef}
        className="relative z-10 mx-auto w-full max-w-[var(--rail-max-width)] px-[var(--gutter)]"
      >
        <HeroSection />
        <CapabilitiesSection />
        <WorkSection onSelectProject={setSelectedProjectState} />
        <ProcessSection />
        <ContactSection />
      </main>

      <BlueprintOverlay hidden={debug || selectedProject !== null} />
      <SpecimenCaption hidden={debug || selectedProject !== null} />
      <ProjectDrawer project={selectedProject} onClose={() => setSelectedProjectState(null)} />
      <div className="studio-grain" aria-hidden="true" />
      {debug && (
        <DebugInspector
          theme={theme}
          onThemeChange={setTheme}
          viewMode={viewMode}
          onViewModeChange={setViewModeState}
        />
      )}
    </div>
  );
}

export default App;
