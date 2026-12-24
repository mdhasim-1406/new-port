import { type ReactNode, useEffect, useRef, useState } from 'react';
import { CopyEmailButton } from './components/CopyEmailButton';
import forecast from './data/forecast.json';
import { AT_A_GLANCE, CAPABILITIES, PROCESS_PRINCIPLES, PROFILE, PROJECTS, type PortfolioProject } from './data/portfolio';
import type { Spot, WorldHandle, WorldName } from './world/engine';
import { createAmbience } from './world/sound';

const HEADLINES: Record<string, string> = {
  aircast: 'Forecasts that admit how unsure they are.',
  fraudshield: 'Fraud review that shows its reasons.',
  helpdesk: 'Every gate has exactly the right key.',
  kreatiq: 'An agent you can watch build.',
  aegis: 'Small models, held to the rules.',
};

const POSTERS: Record<string, string> = { aircast: 'aircast', fraudshield: 'fraud', helpdesk: 'helpdesk', kreatiq: 'kreatiq', aegis: 'aegis' };

/** [section id, waypoint label, place name] in page order. */
const ROUTE = [
  ['top', 'Gate', 'The Gate'],
  ['aircast', 'Air', 'Weather Court'],
  ['fraudshield', 'Fraud', 'Toll Bridge'],
  ['helpdesk', 'Desk', 'Four-Wall Keep'],
  ['kreatiq', 'Kreat', 'Rising Tower'],
  ['aegis', 'Aegis', 'Warded Grove'],
  ['craft', 'Craft', 'Gear Mill'],
  ['contact', 'Hire', 'Lighthouse'],
] as const;

/** /?world=silicon opens the second world directly. */
const START: WorldName = new URLSearchParams(location.search).get('world') === 'silicon' ? 'silicon' : 'sky';

/** How far into a section the text is fully shown, so links land on a composed view. */
const LANDING: Record<string, string> = { top: '0px', contact: '45%' };

/** What the phone's expander reveals, by chapter. */
const MORE: Record<string, string> = { aircast: 'Pick a city', craft: 'See the five', contact: 'At a glance' };

function Chapter({ id, poster, active, onExplore, head, children }: { id: string; poster: string; active: string; onExplore?: (id: string) => void; head: ReactNode; children: ReactNode }) {
  const [more, setMore] = useState(false);
  // Panels are pinned to the screen, so tabbing into another chapter has to bring the page along.
  const follow = () => active !== id && document.getElementById(id)?.scrollIntoView();
  return (
    <section className={`chapter ch-${id}${active === id ? ' on' : ''}`} data-chapter={id} data-more={more || undefined} onFocus={follow}>
      <span id={id} className="anchor" style={{ top: LANDING[id] ?? '30%' }} />
      <div className="pane">
        <img className="poster" src={`/posters/${poster}.webp`} alt="" loading="lazy" />
        <div className="copy">
          <div className="head">{head}</div>
          <div className="deck">
            {children}
            <div className="foot">
              {id !== 'top' && (
                <button type="button" className="more" aria-expanded={more} onClick={() => setMore(!more)}>
                  {more ? 'Hide' : (MORE[id] ?? 'Highlights')}
                </button>
              )}
              {onExplore && (
                <button type="button" className="explore-open" onClick={() => onExplore(id)}>
                  Look around in 3D
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Explore({ name, spots, chosen, onPick, onExit }: { name: string; spots: Spot[]; chosen: number | null; onPick: (i: number | null) => void; onExit: () => void }) {
  const spot = chosen === null ? null : spots[chosen];
  return (
    <div className="explore-ui" role="region" aria-label={`Exploring ${name}`}>
      <button type="button" className="chip leave" onClick={onExit} autoFocus>
        Back to the route
      </button>
      <div className="sheet">
        <p className="kicker">Exploring · {name}</p>
        <h3>{spot ? spot.title : 'The whole island'}</h3>
        <p className="lede">{spot ? spot.text : 'Drag to look around, pinch or scroll to zoom, or fly to a place below.'}</p>
        <div className="spots">
          <button type="button" aria-pressed={chosen === null} onClick={() => onPick(null)}>
            Overview
          </button>
          {spots.map((s, i) => (
            <button key={s.title} type="button" aria-pressed={chosen === i} onClick={() => onPick(i)}>
              {s.title}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function CaseFile({ project, onClose }: { project: PortfolioProject | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (project && !dialog.open) dialog.showModal();
    document.documentElement.style.overflow = project ? 'hidden' : '';
  }, [project]);

  return (
    <dialog ref={ref} className="case" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()} aria-labelledby="case-title">
      {project && (
        <div className="case-body">
          <button type="button" className="btn case-close" onClick={() => ref.current?.close()}>
            Close
          </button>
          <p className="kicker">{project.subtitle}</p>
          <h2 id="case-title">{project.title}</h2>
          <p>{project.summary}</p>
          <h3>Problem</h3>
          <p>{project.problem}</p>
          <h3>{project.id === 'aegis' ? 'What is being built' : 'What was built'}</h3>
          <ol>
            {project.architecture.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <h3>Stack</h3>
          <p className="mono">{project.stack.join('  /  ')}</p>
          {project.repoStatus && <p className="muted">{project.repoStatus}</p>}
          <div className="actions">
            {project.links.map((link) => (
              <a key={link.href} className="btn" href={link.href} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </dialog>
  );
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<WorldHandle | null>(null);
  const soundRef = useRef<ReturnType<typeof createAmbience> | null>(null);
  const [world, setWorld] = useState<WorldName>(START);
  const [passage, setPassage] = useState<'idle' | 'loading' | 'crossing'>('idle');
  const skipRef = useRef<AbortController | null>(null);
  const [city, setCity] = useState(1);
  const cityRef = useRef(city);
  const [open, setOpen] = useState<PortfolioProject | null>(null);
  const [flat, setFlat] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [sound, setSound] = useState(false);
  const [active, setActive] = useState('top');
  const [tour, setTour] = useState<{ name: string; spots: Spot[] } | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current!;
    const lost = (e: Event) => {
      e.preventDefault();
      setFlat(true);
    };
    const restored = () => setFlat(false);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    import('./world/engine')
      .then(({ createWorld }) => {
        if (cancelled) return;
        const sections = [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
        worldRef.current = createWorld(canvas, sections, setLoaded, (...motion) => soundRef.current?.follow(...motion));
        worldRef.current.setCity(cityRef.current);
        void worldRef.current.setWorld(START);
      })
      .catch((error) => {
        console.error(error);
        setFlat(true);
      });
    return () => {
      cancelled = true;
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      worldRef.current?.dispose();
      worldRef.current = null;
      soundRef.current?.dispose();
      soundRef.current = null;
    };
  }, []);

  useEffect(() => {
    cityRef.current = city;
    worldRef.current?.setCity(city);
  }, [city]);

  useEffect(() => {
    // The chapter at the top edge is the active one, the same rule the camera follows.
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive((e.target as HTMLElement).dataset.chapter!)),
      { rootMargin: '0px 0px -100% 0px' },
    );
    document.querySelectorAll('[data-chapter]').forEach((s) => io.observe(s));
    // The page renders after the browser has already looked for the #hash target.
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    return () => io.disconnect();
  }, []);

  // Fetch the other world once this one is complete, unless the visitor is saving data.
  useEffect(() => {
    if (flat || loaded < ROUTE.length) return;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const timer = setTimeout(() => {
      void worldRef.current?.prepare(world === 'sky' ? 'silicon' : 'sky');
      // The other world's letters too, so the change of type does not stall the crossing.
      ['500 1em Texturina', '500 1em Handjet', "400 1em 'Sometype Mono'"].forEach((font) => void document.fonts.load(font));
    }, 2500);
    return () => clearTimeout(timer);
  }, [flat, loaded, world]);

  const cross = async () => {
    const handle = worldRef.current;
    if (!handle || skipRef.current) return;
    const to: WorldName = world === 'sky' ? 'silicon' : 'sky';
    const control = (skipRef.current = new AbortController());
    setPassage('loading');
    try {
      await handle.prepare(to);
      setPassage('crossing');
      document.documentElement.classList.add('cinema');
      await handle.cross(to, control.signal, () => {
        setWorld(to);
        const url = new URL(location.href);
        if (to === 'silicon') url.searchParams.set('world', to);
        else url.searchParams.delete('world');
        history.replaceState(null, '', url);
      });
    } catch (error) {
      console.error(error);
    } finally {
      document.documentElement.classList.remove('cinema');
      skipRef.current = null;
      setPassage('idle');
    }
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    soundRef.current ??= createAmbience();
    if (next) soundRef.current.start();
    else soundRef.current.stop();
  };

  const explore = (id: string) => {
    const index = ROUTE.findIndex(([key]) => key === id);
    const spots = worldRef.current?.explore(index);
    if (!spots) return;
    setChosen(null);
    setTour({ name: ROUTE[index][2], spots });
    document.documentElement.classList.add('exploring');
  };
  const leave = () => {
    worldRef.current?.explore(null);
    setTour(null);
    document.documentElement.classList.remove('exploring');
  };
  const pick = (i: number | null) => {
    setChosen(i);
    worldRef.current?.goSpot(i);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && document.documentElement.classList.contains('exploring') && leave();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const selected = forecast.cities[city];
  const place = ROUTE.find(([id]) => id === active)?.[2];

  return (
    <div className={flat ? 'site flat' : 'site'} data-world={world}>
      <canvas ref={canvasRef} className="sky" aria-hidden="true" />
      <div className="bars" aria-hidden="true" />

      <div className={`loader${loaded > 0 || flat ? ' done' : ''}`} role="status">
        <p>{PROFILE.monogram}</p>
        <span>{world === 'sky' ? 'Raising the islands' : 'Waking the machines'}</span>
      </div>

      <header className="bar">
        <a href="#top" className="brand">
          {PROFILE.monogram}
        </a>
        <p className="where" key={place}>
          {place}
        </p>
        <div className="tools">
          <button type="button" className="chip" aria-pressed={sound} onClick={toggleSound}>
            {sound ? 'Sound on' : 'Sound off'}
          </button>
          <a className="chip" href={PROFILE.resumeUrl} target="_blank" rel="noreferrer">
            Résumé
          </a>
        </div>
        <nav aria-label="Route">
          {ROUTE.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={active === id ? 'true' : undefined}>
              <i />
              {label}
            </a>
          ))}
        </nav>
      </header>

      {!flat && loaded === ROUTE.length && !tour && (
        <button
          type="button"
          className="passage"
          disabled={passage === 'loading'}
          onClick={passage === 'crossing' ? () => skipRef.current?.abort() : cross}
        >
          {passage === 'crossing' ? 'Skip' : passage === 'loading' ? 'One moment' : world === 'sky' ? 'Enter the silicon world' : 'Return to the sky'}
        </button>
      )}

      <main id="main">
        <Chapter id="top" poster="gate" active={active} onExplore={flat || loaded < ROUTE.length ? undefined : explore} head={<>
          <p className="kicker">{PROFILE.eyebrow}</p>
          <h1>{PROFILE.headline}</h1>
          </>}>
          <p className="lede">{PROFILE.subcopy}</p>
          <p className="enter">
            Scroll to step through the gate
            <span aria-hidden="true" />
          </p>
        </Chapter>

        {PROJECTS.map((p) => (
          <Chapter key={p.id} id={p.id} poster={POSTERS[p.id]} active={active} onExplore={flat || loaded < ROUTE.length ? undefined : explore} head={<>
            <p className="kicker">
              {p.index} · {p.title}
            </p>
            <h2>{HEADLINES[p.id]}</h2>
          </>}>
            <p className="what">{p.subtitle}</p>
            <div className="rail">
              <div className="summary">
                <p className="lede">{p.summary}</p>
              </div>
              <div className="card data">
                {p.id === 'aircast' ? (
                  <div className="explorer">
                    <div className="chips" role="group" aria-label="City">
                      {forecast.cities.map((c, i) => (
                        <button key={c.id} type="button" aria-pressed={i === city} onClick={() => setCity(i)}>
                          {c.id}
                        </button>
                      ))}
                    </div>
                    <dl>
                      <div>
                        <dt>Test MAE</dt>
                        <dd>{selected.mae}</dd>
                      </div>
                      <div>
                        <dt>80% band covered</dt>
                        <dd>{selected.coverage}%</dd>
                      </div>
                      <div>
                        <dt>Point model</dt>
                        <dd>{selected.model.replace('_', ' ')}</dd>
                      </div>
                    </dl>
                    <p className="muted note">
                      PM2.5 µg/m³, test window {forecast.from} to {forecast.to}, from the repo.
                    </p>
                  </div>
                ) : (
                  <ul className="facts">
                    {p.metrics.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="actions">
              <button type="button" className="btn solid" onClick={() => setOpen(p)}>
                View project
              </button>
              {p.links.map((link) => (
                <a key={link.href} className="btn" href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              ))}
            </div>
          </Chapter>
        ))}

        <Chapter id="craft" poster="craft" active={active} onExplore={flat || loaded < ROUTE.length ? undefined : explore} head={<>
          <p className="kicker">06 · How the work is done</p>
          <h2>Five habits. Turn one and the rest move.</h2>
          </>}>
          <ol className="principles rail">
            {PROCESS_PRINCIPLES.map((p) => (
              <li key={p.index}>{p.title}</li>
            ))}
          </ol>
          <p className="mono skills">{CAPABILITIES.map((c) => c.title).join('  ·  ')}</p>
        </Chapter>

        <Chapter id="contact" poster="lighthouse" active={active} onExplore={flat || loaded < ROUTE.length ? undefined : explore} head={<>
          <p className="kicker">07 · End of the route</p>
          <h2>Hiring for AI or full-stack? The light is on.</h2>
          </>}>
          <dl className="glance rail">
            {AT_A_GLANCE.slice(0, 4).map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
          <a className="mail" href={`mailto:${PROFILE.email}`}>
            {PROFILE.email}
          </a>
          <div className="actions grid2">
            <CopyEmailButton email={PROFILE.email} />
            <a className="btn" href={PROFILE.githubUrl} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a className="btn" href={PROFILE.linkedinUrl} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
            <a className="btn" href={PROFILE.resumeUrl} download>
              Résumé PDF
            </a>
          </div>
        </Chapter>
      </main>

      {tour && <Explore name={tour.name} spots={tour.spots} chosen={chosen} onPick={pick} onExit={leave} />}

      <CaseFile project={open} onClose={() => setOpen(null)} />
    </div>
  );
}

export default App;
