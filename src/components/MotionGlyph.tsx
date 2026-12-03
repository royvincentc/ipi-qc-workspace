import type {CSSProperties} from 'react';
import type {RouteKey} from '../shell/navigation';

/** A circle as a path, so every stroke shares one draw-in rule. */
const ring = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

// Each part is [d, accent?]: neon line work, sun accents. 48-unit grid; motifs extend the LabIcons shapes.
type Part = [string, boolean?];
const GLYPHS: Record<RouteKey, Part[]> = {
  overview: [ // petri dish with an orbiting colony
    [ring(24, 24, 16.5)],
    ['M14.5 31a11.5 11.5 0 0 1 2.4-14.6'],
    [ring(20, 21, 2.2), true],
    [ring(29.5, 28, 3)],
    [ring(28, 17.5, 1.3), true],
    ['M3.8 16.6A21.5 21.5 0 0 1 37.8 7.5', true],
    [ring(40.5, 10.2, 1.8), true],
  ],
  intake: [ // pipette dispensing a droplet
    ['M33 10l5 5-17 17-5-5z'],
    ['M16 27l-5 9.5 9.5-5'],
    ['M35.5 12.5L41 7M38.5 4.5l5 5'],
    ['M26 21l2 2M23 24l2 2M29 18l2 2', true],
    ['M9.2 43.2c0-1.9 2.1-4.2 2.1-4.2s2.1 2.3 2.1 4.2a2.1 2.1 0 0 1-4.2 0z', true],
  ],
  samples: [ // rack of tubes at different fill levels
    ['M9 7v24a3 3 0 0 0 6 0V7M18 7v24a3 3 0 0 0 6 0V7M27 7v24a3 3 0 0 0 6 0V7M36 7v24a3 3 0 0 0 6 0V7'],
    ['M5 22h38M7 22v19M41 22v19M5 41h38'],
    ['M9 27h6M18 17h6M27 30h6M36 24h6', true],
  ],
  worksheet: [ // assay plate with a few positive wells
    ['M11 10h27a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V15z'],
    [[[13.5, 17], [27.5, 17], [13.5, 24], [27.5, 24], [34.5, 24], [13.5, 31], [20.5, 31], [34.5, 31], [20.5, 17]].map(([x, y]) => ring(x, y, 2.3)).join('')],
    [[[34.5, 17], [20.5, 24], [27.5, 31]].map(([x, y]) => ring(x, y, 2.3)).join(''), true],
  ],
  reports: [ // report sheet with a plotted growth curve
    ['M10 9a4 4 0 0 1 4-4h13l9 9v25a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z'],
    ['M27 5v7a2 2 0 0 0 2 2h7'],
    ['M15.5 20v15h16'],
    ['M16 32c5 0 6-1.5 8-5.5s3.5-6 7.5-6', true],
    [ring(31.5, 20.5, 1.5), true],
  ],
  oos: [ // flask raising an alert
    ['M19 6h10M20.5 6v11L9.5 37.5A3 3 0 0 0 12 42h24a3 3 0 0 0 2.5-4.5L27.5 17V6'],
    ['M24 23v8M24 35.5v.1', true],
    ['M35 11l3.5-3.5M37 17h4.5', true],
  ],
  library: [ // books on a shelf, one leaning
    ['M10 12h6v28h-6zM17 8h6v32h-6z'],
    ['M26.5 39.5l6.4-24.9 5.8 1.5-6.4 24.9z', true],
    ['M10 17h6M10 34h6M17 13h6', true],
    ['M6 40.5h36'],
  ],
  shared: [ // linked collaborators
    [ring(12, 14, 4)],
    [ring(36, 12, 4)],
    [ring(24, 36, 5)],
    ['M16 13.7l16-1.4M13.9 17.5l7.7 14.1M34.2 15.6l-8 15.9M29 35.4l8.5-1.1', true],
    [ring(40, 34, 2.5), true],
  ],
  assistant: [ // search lens with a spark
    [ring(20, 20, 11)],
    ['M28 28l11 11'],
    ['M20 13.5c.6 3.6 2.9 5.9 6.5 6.5-3.6.6-5.9 2.9-6.5 6.5-.6-3.6-2.9-5.9-6.5-6.5 3.6-.6 5.9-2.9 6.5-6.5z', true],
    ['M39 6v5M36.5 8.5h5', true],
  ],
  settings: [ // calibrated dial
    [ring(24, 24, 17.5)],
    ['M15.2 32.8l-1.8 1.8M11.5 24H9M15.2 15.2l-1.8-1.8M24 11.5V9M32.8 15.2l1.8-1.8M36.5 24H39M32.8 32.8l1.8 1.8', true],
    ['M24 24l4.75-8.2'],
    [ring(24, 24, 2.2)],
  ],
};

/** Decorative per-route line art: strokes draw in, then drift slowly. CSS keeps it static under reduced or paused motion. */
export function MotionGlyph({route, size = 44}: {route: RouteKey; size?: number}) {
  return <svg className="motion-glyph" width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false"
    strokeWidth={1.65 * 48 / size} strokeLinecap="round" strokeLinejoin="round">
    <g className="motion-glyph-drift">
      {GLYPHS[route].map(([d, accent], i) => <path key={i} d={d} pathLength={1} className={accent ? 'is-accent' : undefined} style={{'--i': i} as CSSProperties}/>)}
    </g>
  </svg>;
}
