import { followTheo } from './theo/door';

/** Checking on Scout and Theo: from the painting out front, or by name in the text. */
const NOTES = {
  scout: [
    'Fourteen years old, retired chief of backyard security, currently supervising from the softest rug in the house.',
    'Ears perked for kitchen wrapper noises. Firmly believes every baking session includes a tax.',
    'Completed morning perimeter check of Breckenridge. All squirrels accounted for.',
  ],
  theo: [
    'Junior studio apprentice. Currently investigating why the cursor moves on the monitor.',
    'Curled in a West Texas sunbeam. Will relocate to the keyboard the moment an important email is opened.',
    'Inspecting Pokémon card sleeves with suspiciously swat-ready paws.',
  ],
} as const;

type Pet = keyof typeof NOTES;

/** `aside` runs Theo's other bit (the name strip) on every second tap, instead
    of a bubble, so the two never show together. */
export function mountPets(root: HTMLElement, signal: AbortSignal, aside?: () => Promise<void>): void {
  const dispatch = root.querySelector<HTMLElement>('[data-pet-dispatch]');
  const seen: Record<Pet, number> = { scout: 0, theo: 0 };
  let hush = 0;
  let theoTaps = 0;
  const wags = new WeakMap<HTMLElement, number>();
  const hushAll = () => root.querySelectorAll<HTMLElement>('[data-pet-says]').forEach((other) => { other.hidden = true; });

  /** The bubble stands over whoever is talking and stays inside the painting's window. */
  function speak(button: HTMLElement, text: string) {
    // Each pair of pets, outside and on the rug, has its own bubble beside it.
    const says = button.parentElement?.querySelector<HTMLElement>(':scope > [data-pet-says]');
    if (!says) return;
    document.querySelector('.cats-strip')?.remove();
    hushAll();
    const frame = says.parentElement!;
    const stage = frame.parentElement!.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    const home = frame.getBoundingClientRect();
    says.textContent = text;
    says.hidden = false;
    says.style.animation = 'none';
    void says.offsetWidth;
    says.style.animation = '';
    const wide = says.offsetWidth;
    // Scout talks from his end of the picture; Theo's head is on the right
    const mouth = box.left + box.width * (button.dataset.pet === 'scout' ? 0.12 : 0.78);
    const left = Math.min(stage.right - wide - 12, Math.max(stage.left + 12, mouth - wide / 2));
    says.style.setProperty('--sx', String((left - home.left) / home.width));
    says.style.setProperty('--sy', String((box.top - home.top - 18) / home.height));
    says.style.setProperty('--shift', '0px');
    says.style.setProperty('--tail', `${Math.min(wide - 24, Math.max(24, mouth - left))}px`);
    clearTimeout(hush);
    hush = window.setTimeout(() => { says.hidden = true; }, 7500);
  }

  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pet]');
    if (!button) return;
    const pet = button.dataset.pet as Pet;
    // Out in the yard, Theo goes in and leaves the door open behind him.
    if (button.hasAttribute('data-door')) {
      speak(button, 'Theo looks at you, then trots inside.');
      followTheo();
      return;
    }
    const text = NOTES[pet][seen[pet]++ % NOTES[pet].length];
    if (button.classList.contains('pet')) {
      button.classList.remove('is-up');
      void button.offsetWidth;
      button.classList.add('is-up');
      // A pat gets a proper wag.
      button.classList.add('is-happy');
      clearTimeout(wags.get(button));
      wags.set(button, window.setTimeout(() => button.classList.remove('is-happy'), 2600));
      if (pet === 'theo' && aside && ++theoTaps % 2 === 0) {
        hushAll();
        void aside();
      } else speak(button, text);
    } else if (dispatch) {
      const name = document.createElement('strong');
      name.textContent = pet === 'scout' ? 'Scout' : 'Theo';
      dispatch.replaceChildren(name, ` ${text}`);
      dispatch.dataset.from = pet;
      dispatch.hidden = false;
    }
  }, { signal });
  signal.addEventListener('abort', () => clearTimeout(hush));
}
