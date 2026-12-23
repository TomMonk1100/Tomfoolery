/** The yard above the coffee page: the latte in the title turns as you scroll, and the pets notice. */
import { clamp01, ease, scrub } from './scrub';

export function mountYard(root: HTMLElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const hero = root.querySelector<HTMLElement>('.place');
  const latte = hero?.querySelector<HTMLElement>('.place__title .o--latte > img');
  const scout = hero?.querySelector<HTMLElement>('.pet--scout');
  const theo = hero?.querySelector<HTMLElement>('.pet--theo');
  const scoutSelf = scout?.querySelector<HTMLElement>('.pet__self');
  const theoSelf = theo?.querySelector<HTMLElement>('.pet__self');
  if (!hero) return () => {};
  let was = 0;

  const clear = () => {
    for (const el of [latte, scoutSelf, theoSelf]) if (el) el.style.translate = el.style.rotate = el.style.scale = '';
    scout?.classList.remove('is-stirred', 'is-up');
    was = 0;
  };

  scrub(hero, 0.9, {
    clear,
    moving(on) {
      if (latte) latte.style.willChange = on ? 'rotate' : '';
      scout?.classList.toggle('is-stirred', on);
    },
    draw(p) {
      if (latte) latte.style.rotate = `${(p * 420).toFixed(1)}deg`;
      // Scout hops up the moment you start down the page, then watches you go.
      if (scout && was < 0.04 && p >= 0.04) {
        scout.classList.remove('is-up');
        void scout.offsetWidth;
        scout.classList.add('is-up');
      }
      if (scoutSelf) scoutSelf.style.rotate = `${(ease(p, 0.05, 0.4) * 6).toFixed(2)}deg`;
      // Theo crouches, then pounces.
      if (theoSelf) {
        const crouch = ease(p, 0.04, 0.2) * (1 - ease(p, 0.2, 0.28));
        const leap = Math.sin(clamp01((p - 0.22) / 0.34) * Math.PI);
        theoSelf.style.scale = `${(1 + crouch * 0.12).toFixed(3)} ${(1 - crouch * 0.28 + leap * 0.1).toFixed(3)}`;
        theoSelf.style.translate = `${(-leap * 45).toFixed(1)}% ${(-leap * 110).toFixed(1)}%`;
        theoSelf.style.rotate = `${(-leap * 16).toFixed(2)}deg`;
      }
      was = p;
    },
  }, signal);

  return () => { controller.abort(); clear(); };
}
