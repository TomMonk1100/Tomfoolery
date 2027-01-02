/** A picture for every card, drawn in one line weight, and a mark for each family. */
import type { Family } from '../sim/cards';
import { s } from './dom';

const P: Record<string, string> = {
  pilot: 'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 2 3 1-2 1-4 1-7z',
  sunspitter: 'M7 17a4 4 0 1 0 .1 0M10 14l4-4M16 3v3M21 8h-3M19.5 4.5l-2 2M13 4l1.5 2M20 11l-2-1',
  comet: 'M17 7a3 3 0 1 0 .1 0M14 9L3 14M15 12L6 20M17 13l-5 8',
  sunrise: 'M3 18h18M6 18a6 6 0 0 1 12 0M12 4v4M4 9l3 2M20 9l-3 2',
  tinder: 'M5 20L15 9M15 9c-2-3 2-4 1-7 4 2 5 6 2 8-1 .6-2 .3-3-1z',
  kindling: 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3 3M19 5l-3 3M5 19l3-3M19 19l-3-3',
  streak: 'M4 20l5-6 3 3 8-11M14 6h6v6',
  furnace: 'M4 11h16v9H4zM8 11c0-4 4-3 4-8 3 2 4 5 4 8M9 15h6',
  lash: 'M4 20c8 0 2-8 8-8s2-8 8-8M17 2l4 2-3 3',
  livewire: 'M3 12h5l2-5 4 10 2-5h5M19 4l2-2M19 20l2 2',
  blackout: 'M7 2L3 10h4l-2 7M14 2l-4 8h4l-2 7M21 2l-4 8h4l-2 7M3 21h18',
  static: 'M13 2L6 13h5l-1 9 8-12h-6z',
  overclock: 'M7 7h10v10H7zM10 2v5M14 2v5M10 17v5M14 17v5M2 10h5M2 14h5M17 10h5M17 14h5',
  sign: 'M3 6h18v10H3zM7 13V9M7 11h3M10 13V9M14 9v4h3M8 16v5M16 16v5',
  capacitor: 'M5 7h14v12H5zM9 4v3M15 4v3M12 9l-2 4h4l-2 4',
  secondhand: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12L18 6M12 12v4',
  train: 'M3 8h12c4 0 6 4 6 8H3zM7 8V5M6 12h3M12 12h3M6 19h.1M12 19h.1M18 19h.1M1 21h22',
  skip: 'M4 5l7 7-7 7zM13 5l7 7-7 7z',
  stop: 'M12 13m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M10 10v6M14 10v6M9 2h6',
  molasses: 'M6 3h12M8 3c0 6-3 7-3 11a4 4 0 0 0 8 0c0-3 1-4 1-6M17 12v6a1.5 1.5 0 0 0 3 0c0-2-3-3-3-6z',
  borrowed: 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9',
  deja: 'M8 8m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M16 15m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  mulligan: 'M4 12a8 8 0 1 0 3-6M7 2v5h5',
  swallow: 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3 12c0-6 9-9 13-5M21 12c0 6-9 9-13 5',
  blink: 'M8 15m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M13 10l7-7M15 3h5v5',
  horizon: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M1 12c4-5 18-5 22 0-4 5-18 5-22 0z',
  edgewalker: 'M8 2v20M8 4l-5 3M8 10l-5 3M8 16l-5 3M13 18l3-6 3 6M16 12V7M16 4h.1',
  nothing: 'M5 5l14 14M12 3c5 0 7 6 7 9a7 7 0 0 1-2 5M14 20a7 7 0 0 1-9-7c0-2 1-4 2-6',
  collapse: 'M3 3l6 6M9 4v5H4M21 3l-6 6M15 4v5h5M3 21l6-6M9 20v-5H4M21 21l-6-6M15 20v-5h5',
  feast: 'M6 2v7a2 2 0 0 0 4 0V2M8 11v11M17 2c-3 2-3 8 0 10v10',
  windows: 'M3 5h8v8H3zM13 5h8v8h-8zM7 5v8M17 5v8M5 17l-2 4M12 16v5M19 17l2 4',
  umbrella: 'M3 12a9 9 0 0 1 18 0zM12 12v7a2 2 0 0 0 4 0M12 3V1',
  cavalry: 'M2 8l6 3-6 3 2-3zM9 3l6 3-6 3 2-3zM9 15l6 3-6 3 2-3zM16 8l6 3-6 3 2-3z',
  porchlight: 'M9 3h6l2 7H7zM12 10v3M5 21h14M12 16v5M9 13h6',
  fullhouse: 'M2 11l10-8 10 8M5 10v11h14V10M9 21v-4h.1M12 21v-6M15 21v-4h.1',
  soup: 'M3 11h18c0 6-4 9-9 9s-9-3-9-9zM8 8c-2-2 2-3 0-5M13 8c-2-2 2-3 0-5',
  lamps: 'M12 22V9M8 9h8l-2-6h-4zM5 12l-2 1M19 12l2 1M4 7L2 6M20 7l2-1',
  plasma: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12L6 7M12 12l7-3M12 12l-2 8M12 12l5 5',
  summer: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  blacksun: 'M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 1l1.5 4h-3zM12 23l1.5-4h-3zM1 12l4 1.5v-3zM23 12l-4 1.5v-3z',
  hearth: 'M3 3h18v4H3zM5 7v14h14V7M9 21c-1-5 3-5 3-9 3 3 4 6 3 9',
  round: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M13 5l-4 8h5l-3 6',
  storm: 'M6 13a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6M12 11l-3 5h4l-2 6',
  switchboard: 'M4 4h16v16H4zM8 8h.1M12 8h.1M16 8h.1M8 12c0 5 8 0 8 5M12 12h.1',
  overtime: 'M11 13m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M11 8v5h4M20 3v6M17 6h6',
  weekend: 'M3 8c6-5 12-5 18 0M12 5v15M6 20h12M4 15l8-3',
  chair: 'M7 2v11h10M7 13v9M17 13v9M7 7h1M17 13V9',
  burst: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2c-2 2 2 3 0 5M12 17c-2 2 2 3 0 5M2 12c2-2 3 2 5 0M17 12c2-2 3 2 5 0',
  dash: 'M12 3l9 9-9 9-9-9z',
};
const FAMILY: Record<Family, string> = {
  ember: P.pilot, volt: P.static, clock: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 6v6l4 3',
  hollow: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', home: 'M3 11l9-8 9 8M6 9v12h12V9M10 21v-6h4v6',
};
const svg = (d: string, cls: string) => s('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d }));
export const icon = (id: string, cls = 'll-icon') => svg(P[id] ?? P.dash, cls);
export const familyIcon = (id: Family, cls = 'll-icon') => svg(FAMILY[id], cls);
export const starIcon = (cls = 'll-star') => svg('M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z', cls);
