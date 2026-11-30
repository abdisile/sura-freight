'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

import { Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';

/*
 * The hero illustration: a stylised map of Ethiopia with the main freight corridors from Addis Ababa
 * drawing in, trucks gliding along them, pulsing towns, and four glass cards showing the steps of a
 * booking. It is an illustration, not data: nothing here is labelled "live" and no position is real.
 *
 * Geometry: a simplified outline (Natural Earth, 1:110m) and town coordinates, projected with
 * x = (lon − 32.4) × 36 and y = (15.4 − lat) × 36 into a 572 × 446 box. Routes are smooth curves
 * through the towns they pass. Pure SVG and CSS; the trucks use SVG motion paths. The animations
 * pause while the map is off screen, and with reduced motion everything is drawn, still.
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

// Three trucks: the route they follow, one trip's length, a head start, and where the still drawing
// shows them when animations are off.
const TRUCKS = [
  { route: 'east', dur: 9, begin: 0, at: [310, 220] },
  { route: 'north', dur: 12, begin: 2.5, at: [260.5, 180] },
  { route: 'northwest', dur: 10.5, begin: 5, at: [183.6, 160] },
] as const;

const CARDS: { key: string; icon: IconName; place: string }[] = [
  { key: 'received', icon: 'package', place: 'left-0 top-[3%] sm:-left-[3%]' },
  { key: 'selected', icon: 'users', place: 'right-0 top-[16%] sm:-right-[2%]' },
  { key: 'verified', icon: 'checkCircle', place: 'right-0 top-[63%] sm:right-[1%]' },
  { key: 'onTheWay', icon: 'truck', place: 'left-0 bottom-[2%] sm:left-[2%]' },
];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Truck() {
  return (
    <g>
      <circle r="17" fill="#f59e0b" opacity="0.2" />
      <circle r="11" fill="#0b1440" stroke="#fbbf24" strokeWidth="1.6" />
      <g transform="translate(-6.5 -6.6) scale(0.54)">
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" fill="none" stroke="#fde68a" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="7" cy="17.5" r="1.9" fill="#fde68a" />
        <circle cx="17" cy="17.5" r="1.9" fill="#fde68a" />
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
      <div className="relative aspect-[572/446]" aria-hidden>
        {/* Soft glow behind the country. */}
        <div className="absolute inset-[12%] rounded-full bg-[radial-gradient(closest-side,rgb(59_123_255/0.35),rgb(124_58_237/0.12)_60%,transparent)] blur-2xl" />
        <svg ref={svg} viewBox="0 0 572 446" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id="hm-edge" x1="0" y1="0" x2="572" y2="446" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#6e9dff" />
              <stop offset="0.55" stopColor="#a78bfa" />
              <stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
            <linearGradient id="hm-route" x1="160" y1="60" x2="350" y2="300" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#67e8f9" />
              <stop offset="0.5" stopColor="#7aa5ff" />
              <stop offset="1" stopColor="#c4b5fd" />
            </linearGradient>
            <radialGradient id="hm-fill" cx="42%" cy="52%" r="62%">
              <stop offset="0" stopColor="#3b7bff" stopOpacity="0.3" />
              <stop offset="1" stopColor="#7c3aed" stopOpacity="0.06" />
            </radialGradient>
            <pattern id="hm-dots" width="10" height="10" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.1" fill="#c7d2fe" fillOpacity="0.28" />
            </pattern>
          </defs>

          <g className="map-fill">
            <path d={OUTLINE} fill="url(#hm-fill)" />
            <path d={OUTLINE} fill="url(#hm-dots)" />
          </g>
          <path d={OUTLINE} fill="none" stroke="#a78bfa" strokeOpacity="0.18" strokeWidth="7" strokeLinejoin="round" className="map-fill" />
          <path className="map-outline" d={OUTLINE} pathLength={1} fill="none" stroke="url(#hm-edge)" strokeWidth="1.7" strokeLinejoin="round" />

          {ROUTES.map((r, i) => (
            <g key={r.key} style={{ '--i': i } as CSSProperties}>
              <path id={`hm-${r.key}`} d={r.d} fill="none" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="8" strokeLinecap="round" />
              <path className="map-route" d={r.d} pathLength={1} fill="none" stroke="url(#hm-route)" strokeWidth="2.8" strokeLinecap="round" />
              <path className="map-flow" d={r.d} pathLength={1} fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
            </g>
          ))}

          {CITIES.map((c, i) => (
            <g key={c.key} className="map-city" style={{ '--i': i } as CSSProperties}>
              <circle className="map-pulse" cx={c.x} cy={c.y} r={c.hub ? 11 : 7} fill={c.hub ? '#22d3ee' : '#7aa5ff'} opacity="0.45" style={{ '--i': i } as CSSProperties} />
              <circle cx={c.x} cy={c.y} r={c.hub ? 6.5 : 4.2} fill="#ffffff" />
              {c.hub && <circle cx={c.x} cy={c.y} r="2.8" fill="#1f5bf0" />}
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
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.88;1" dur={`${truck.dur}s`} begin={`${truck.begin}s`} repeatCount="indefinite" />
                  <Truck />
                </g>
              </g>
              <g className="map-static" transform={`translate(${truck.at[0]} ${truck.at[1]})`}>
                <Truck />
              </g>
            </g>
          ))}
        </svg>

        {CARDS.map((card, i) => (
          <div key={card.key} className={`map-card absolute ${card.place}`} style={{ '--i': i } as CSSProperties}>
            <div className="map-card-inner glass flex items-center gap-2 rounded-2xl py-1.5 pl-1.5 pr-3 sm:gap-2.5 sm:py-2 sm:pl-2 sm:pr-3.5">
              <span className="map-card-icon grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-white/12 text-white sm:h-8 sm:w-8">
                <Icon name={card.icon} size={16} />
              </span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[11.5px] font-semibold leading-tight text-white sm:text-[13px]">{t(`landing.hero.cards.${card.key}.title`)}</span>
                <span className="hidden whitespace-nowrap text-[11px] leading-tight text-white/80 sm:block">{t(`landing.hero.cards.${card.key}.body`)}</span>
              </span>
            </div>
          </div>
        ))}

        <span className="glass absolute bottom-[1%] right-[1%] inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/85">
          <Icon name="sparkle" size={12} />
          {t('landing.hero.illustration')}
        </span>
      </div>
    </figure>
  );
}
