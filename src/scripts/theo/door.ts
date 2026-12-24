let going = 0;

/** Theo's room is a hidden page. Leaves long enough to read the bubble, then goes in after him. */
export function followTheo(): void {
  clearTimeout(going);
  going = window.setTimeout(() => location.assign('/theo'), 1500);
  // Going anywhere else in the meantime calls it off.
  document.addEventListener('astro:before-swap', () => clearTimeout(going), { once: true });
}
