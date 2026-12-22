/** A year of days, leap day included, with no year attached to it. */
export interface Day { m: number; d: number }

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS_IN_YEAR = 366;

/** 2012 had a February 29. */
const LEAP = 2012;
const DAY_MS = 86_400_000;

export const isDay = (m: number, d: number): boolean => {
  if (!Number.isInteger(m) || !Number.isInteger(d)) return false;
  const date = new Date(Date.UTC(LEAP, m - 1, d));
  return m >= 1 && m <= 12 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

/** 1 for January 1, 366 for December 31. */
export const dayNumber = ({ m, d }: Day): number => Math.round((Date.UTC(LEAP, m - 1, d) - Date.UTC(LEAP, 0, 1)) / DAY_MS) + 1;

/** The other way around. Runs past either end of the year come back in at the other. */
export const dayAt = (n: number): Day => {
  const wrapped = ((((Math.round(n) - 1) % DAYS_IN_YEAR) + DAYS_IN_YEAR) % DAYS_IN_YEAR) + 1;
  const date = new Date(Date.UTC(LEAP, 0, wrapped));
  return { m: date.getUTCMonth() + 1, d: date.getUTCDate() };
};

export const today = (): Day => {
  const now = new Date();
  return { m: now.getMonth() + 1, d: now.getDate() };
};

export const sameDay = (a: Day, b: Day): boolean => a.m === b.m && a.d === b.d;
export const dayName = ({ m, d }: Day): string => `${MONTHS[m - 1]} ${d}`;
export const dayKey = ({ m, d }: Day): string => `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** "12-22" from the address bar, or nothing. */
export const parseDay = (text: string | null): Day | null => {
  const match = /^(\d{2})-(\d{2})$/.exec(text ?? '');
  if (!match) return null;
  const day = { m: Number(match[1]), d: Number(match[2]) };
  return isDay(day.m, day.d) ? day : null;
};
