'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

import { Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';

/*
 * The hero illustration: a simple map of Ethiopia with the main freight corridors from Addis Ababa,
 * two trucks travelling along them, and the four steps of a booking beside it. It is an
 * illustration, not data: it is labelled as one, nothing here says "live" and no position is real.
 *
 * Solid strokes only, in the page's own colours (light or dark theme), on a framed panel: the
 * country outline and the routes draw in once, the towns pop in, rings pulse out from the Addis Ababa
 * hub, then the trucks move. The four booking steps take turns being the current one, with a thin
 * bar filling under it. Geometry: a simplified outline (Natural Earth, 1:110m) and town coordinates,
 * projected with x = (lon − 32.4) × 36 and y = (15.4 − lat) × 36 into a 572 × 446 box. The
 * animations pause while the map is off screen, and with reduced motion everything is drawn and still.
 */

const OUTLINE =
  'M554 266.3 L452.3 374.3 L405.4 375.9 L373.3 401.3 L350.2 402 L340.4 413.3 L315.8 413.3 L301.3 401.1 L268.4 416.2 L257.7 431.2 L233.7 428.4 L225.8 424.2 L217.3 425.2 L206 424.9 L160.4 394.3 L135.3 394.3 L123 382.4 L123 362.2 L104.3 356.2 L83.1 317 L66.6 308.7 L60.3 294.3 L42.1 276.7 L20 274.1 L32.2 253.6 L51.3 252.8 L56.7 241.8 L56.2 209.4 L66.9 171.7 L83.9 161.6 L87.5 146.9 L103 119.4 L124.7 101.6 L139.3 66.1 L145.1 35.2 L187 42.7 L198.2 15.9 L220.1 32.2 L241.2 23.7 L249.9 31.3 L274.5 31.7 L305.9 46.1 L315.2 58.6 L331.1 70.1 L346 91.2 L358.3 102.9 L345.6 118.8 L333.4 135.7 L336.2 145.6 L336.8 156.6 L356.9 157.2 L365.6 154.6 L373.6 161 L365.7 173.8 L379 193.6 L392.3 210.9 L406 223.8 L523.7 266.5 L554 266.3 Z';

const ROUTES: { key: string; d: string }[] = [
  // Addis Ababa – Adama – Awash – Dire Dawa
  { key: 'east', d: 'M229 230 C232.1 232.8 238.9 246.8 247.3 247 C255.8 247.2 264.1 237.4 279.7 231.1 C295.3 224.8 330.7 212.8 340.9 209.2' },
  // Addis Ababa – Debre Birhan – Dessie – Woldia – Mekelle
  { key: 'north', d: 'M229 230 C233.6 226 251.5 218.6 256.7 205.9 C261.9 193.2 259.9 166.6 260.3 153.7 C260.7 140.8 260.2 142.7 259.2 128.5 C258.2 114.3 255.3 78.4 254.5 68.4' },
  // Addis Ababa – Debre Markos – Bahir Dar – Gondar
  { key: 'northwest', d: 'M229 230 C222.8 222.1 200.1 198 191.9 182.5 C183.7 167 181.2 150.9 179.6 137.2 C178 123.5 182 106.5 182.5 100.4' },
  // Adama – Ziway – Hawassa
  { key: 'south', d: 'M247.3 247 C244 250.7 232.2 260 227.5 268.9 C222.8 277.8 220.3 295.3 218.9 300.6' },
  // Addis Ababa – Welkite – Jimma
  { key: 'southwest', d: 'M229 230 C223.1 234.3 205.3 247.9 193.7 256 C182.1 264.1 165.2 274.6 159.5 278.3' },
];

type City = { key: string; x: number; y: number; hub?: boolean; minor?: boolean; anchor: 'start' | 'middle' | 'end'; dx: number; dy: number };
const CITIES: City[] = [
  { key: 'addis', x: 229, y: 230, hub: true, anchor: 'end', dx: -13, dy: -9 },
  { key: 'adama', x: 247.3, y: 247, minor: true, anchor: 'start', dx: 10, dy: 15 },
  { key: 'direDawa', x: 340.9, y: 209.2, anchor: 'middle', dx: 0, dy: -14 },
  { key: 'hawassa', x: 218.9, y: 300.6, anchor: 'start', dx: 11, dy: 5 },
  { key: 'jimma', x: 159.5, y: 278.3, minor: true, anchor: 'end', dx: -11, dy: 5 },
  { key: 'bahirDar', x: 179.6, y: 137.2, anchor: 'end', dx: -11, dy: 5 },
  { key: 'gondar', x: 182.5, y: 100.4, minor: true, anchor: 'end', dx: -11, dy: 4 },
  { key: 'dessie', x: 260.3, y: 153.7, minor: true, anchor: 'start', dx: 11, dy: 5 },
  { key: 'mekelle', x: 254.5, y: 68.4, anchor: 'start', dx: 11, dy: 5 },
];

// Two trucks: the route they follow, one trip's length, a head start, and where the still drawing
// shows them when animations are off.
const TRUCKS = [
  { route: 'east', dur: 11, begin: 2.4, at: [300, 223] },
  { route: 'north', dur: 14, begin: 4.2, at: [260.4, 176] },
] as const;

const STEPS: { key: string; icon: IconName; place: string }[] = [
  { key: 'received', icon: 'package', place: 'left-2 top-[3%] sm:-left-4' },
  { key: 'selected', icon: 'users', place: 'right-2 top-[13%] sm:-right-4' },
  { key: 'verified', icon: 'checkCircle', place: 'right-2 top-[63%] sm:-right-4' },
  { key: 'onTheWay', icon: 'truck', place: 'left-2 bottom-[5%] sm:-left-4' },
];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Truck() {
  return (
    <g>
      <circle r="10.5" style={{ fill: 'var(--primary)', stroke: 'var(--map-land)' }} strokeWidth="2.5" />
      <g transform="translate(-6.2 -6.4) scale(0.52)">
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="7" cy="17.5" r="1.9" fill="#ffffff" />
        <circle cx="17" cy="17.5" r="1.9" fill="#ffffff" />
      </g>
    </g>
  );
}

export function HeroMap() {
  const { t } = useT();
  const root = useRef<HTMLElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  // Pause everything while the map is off screen (and keep it still with reduced motion).
  useEffect(() => {
    const el = root.current;
    const drawing = svg.current;
    if (!el || !drawing) return;
    const setRunning = (running: boolean) => {
      el.dataset.paused = running ? 'false' : 'true';
      if (running) drawing.unpauseAnimations();
      else drawing.pauseAnimations();
    };
    if (reducedMotion()) {
      setRunning(false);
      return;
    }
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setRunning(!!entry?.isIntersecting), { threshold: 0.05 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <figure ref={root} className="hero-map relative mx-auto w-full max-w-[36rem]">
      <figcaption className="sr-only">{t('landing.hero.mapLabel')}</figcaption>
      <div className="hero-map-panel relative rounded-[1.75rem] border border-line px-3 py-6 sm:px-8 sm:py-9" aria-hidden>
      <div className="relative aspect-[572/446]">
        <svg ref={svg} viewBox="0 0 572 446" className="absolute inset-0 h-full w-full overflow-visible">
          <path d={OUTLINE} style={{ fill: 'var(--map-land)' }} className="map-land" />
          <path className="map-outline" d={OUTLINE} pathLength={1} fill="none" style={{ stroke: 'var(--map-edge)' }} strokeWidth="1.5" strokeLinejoin="round" />

          {ROUTES.map((r, i) => (
            <path
              key={r.key}
              id={`hm-${r.key}`}
              className="map-route"
              d={r.d}
              pathLength={1}
              fill="none"
              style={{ stroke: 'var(--brand-600)', '--i': i } as CSSProperties}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          ))}

          {/* Rings pulsing out from the hub (scale and opacity only). */}
          {[0, 1].map((k) => (
            <circle key={k} cx={229} cy={230} r="8" className="map-pulse map-anim" style={{ stroke: 'var(--brand-600)', '--k': k } as CSSProperties} fill="none" strokeWidth="1.5" />
          ))}

          {CITIES.map((c, i) => (
            <g key={c.key} className="map-city" style={{ '--i': i } as CSSProperties}>
              {c.hub ? (
                <circle cx={c.x} cy={c.y} r="6.5" className="map-dot" style={{ fill: 'var(--brand-600)', stroke: 'var(--map-land)' }} strokeWidth="3" />
              ) : (
                <circle cx={c.x} cy={c.y} r="4.2" className="map-dot" style={{ fill: 'var(--map-land)', stroke: 'var(--brand-600)' }} strokeWidth="2" />
              )}
              <text x={c.x + c.dx} y={c.y + c.dy} textAnchor={c.anchor} className={`map-label ${c.hub ? 'map-label-hub' : ''} ${c.minor ? 'map-label-minor' : ''}`}>
                {t(`landing.cities.${c.key}`)}
              </text>
            </g>
          ))}

          {TRUCKS.map((truck) => (
            <g key={truck.route}>
              <g className="map-anim map-truck">
                <g opacity="0">
                  <animateMotion dur={`${truck.dur}s`} begin={`${truck.begin}s`} repeatCount="indefinite" calcMode="linear" keyPoints="0;1" keyTimes="0;1">
                    <mpath href={`#hm-${truck.route}`} />
                  </animateMotion>
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur={`${truck.dur}s`} begin={`${truck.begin}s`} repeatCount="indefinite" />
                  <Truck />
                </g>
              </g>
              <g className="map-static" transform={`translate(${truck.at[0]} ${truck.at[1]})`}>
                <Truck />
              </g>
            </g>
          ))}
        </svg>

        {STEPS.map((step, i) => (
          <div key={step.key} className={`map-card absolute ${step.place}`} style={{ '--i': i } as CSSProperties}>
            <div className="map-card-inner relative flex items-center gap-2.5 overflow-hidden rounded-xl border border-line bg-surface py-1.5 pl-1.5 pr-3 sm:py-2 sm:pl-2 sm:pr-3.5">
              <span className="map-card-icon grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 sm:h-8 sm:w-8">
                <Icon name={step.icon} size={16} />
              </span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[11.5px] font-semibold leading-tight text-ink sm:text-[13px]">{t(`landing.hero.cards.${step.key}.title`)}</span>
                <span className="hidden whitespace-nowrap text-[11px] leading-tight text-muted sm:block">{t(`landing.hero.cards.${step.key}.body`)}</span>
              </span>
              <span className="map-card-bar" />
            </div>
          </div>
        ))}
      </div>
      <span className="absolute bottom-3 right-3 rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted sm:bottom-4 sm:right-4">{t('landing.hero.illustration')}</span>
      </div>
    </figure>
  );
}
