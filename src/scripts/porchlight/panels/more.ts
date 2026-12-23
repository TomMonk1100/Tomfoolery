import { PET_COATS } from '../sim/life';
import { describeRoom } from '../room/describe';
import type { PorchlightState } from '../sim/types';
import type { CommandBody, PorchlightUIHooks, PorchlightUIViewState } from '../ui';
import { button, el, redraw, swatches, words, type Child } from './kit';

const COLLARS = ['#d8574a', '#e0a64b', '#6fae7a', '#5f9fc4', '#8c6bb8', '#e27d9a'];
const PORCH_MOTIFS = ['sun', 'moon', 'star', 'loaf'] as const;

/** Everything that isn’t part of playing: names, the pet, sound, notes and saving. */
export function mountMore(host: HTMLElement, start: PorchlightUIViewState, hooks: PorchlightUIHooks, isStill: () => boolean) {
  let view = start, key = '';
  const send = (body: CommandBody) => void hooks.send(body);
  const toggle = (label: string, on: boolean, flip: (next: boolean) => void) => {
    const input = el('input', { type: 'checkbox', checked: on });
    input.addEventListener('change', () => flip(input.checked));
    return el('label', { className: 'pl-toggle' }, input, label);
  };
  const file = (label: string, use: (text: string) => void) => {
    const input = el('input', { type: 'file', accept: 'application/json,.json', className: 'pl-file' });
    input.addEventListener('change', async () => {
      const picked = input.files?.[0];
      if (picked) use(await picked.text());
      input.value = '';
    });
    return el('label', { className: 'pl-btn' }, label, input);
  };
  const group = (title: string, ...children: Child[]) => el('section', { className: 'pl-choice' }, el('h3', {}, title), ...children);

  function rename(label: string, value: string, use: (name: string) => void) {
    const input = el('input', { className: 'pl-input', value, maxLength: 24, aria: { label } });
    return el('form', { className: 'pl-row', onsubmit: (e: Event) => { e.preventDefault(); if (input.value.trim()) use(input.value.trim()); } }, input, el('button', { type: 'submit', className: 'pl-btn' }, 'Rename'));
  }

  function pet(state: PorchlightState): Child {
    const { pet: p } = state.home.life;
    const gone = p.status === 'just_us';
    return group('Your pet',
      !gone && rename('Pet’s name', p.name, (name) => send({ type: 'configure_pet', name })),
      !gone && el('div', { className: 'pl-row', role: 'group', aria: { label: 'Kind' } }, ...(['cat', 'dog'] as const).map((species) => {
        const b = button(words(species), 'pl-btn', () => send({ type: 'configure_pet', species }));
        b.setAttribute('aria-pressed', String(p.species === species));
        return b;
      })),
      !gone && el('div', { className: 'pl-row', role: 'group', aria: { label: 'Coat' } }, ...PET_COATS.map((coat) => {
        const b = button(words(coat), 'pl-btn pl-btn-small', () => send({ type: 'configure_pet', coat }));
        b.setAttribute('aria-pressed', String(p.coat === coat));
        return b;
      })),
      !gone && swatches('Collar', COLLARS.map((hex, i) => ({ hex, label: `Color ${i + 1}` })), p.collarColor, (collarColor) => send({ type: 'configure_pet', collarColor })),
      toggle('Live without a pet', gone, (alone) => send({ type: 'configure_pet', status: alone ? 'just_us' : 'stay' })));
  }

  function notes(state: PorchlightState): Child {
    const { notebook, pendingInvitation, returnedOffer } = state.history;
    const { latestLoaf, extraPlate } = state.home;
    if (!notebook.length && !pendingInvitation && !latestLoaf && !extraPlate) return null;
    return group('Leave a surprise',
      extraPlate && el('p', { className: 'pl-note' }, `${state.resident.name} left you something on the extra plate.`),
      pendingInvitation
        ? el('div', { className: 'pl-row' }, el('span', { className: 'pl-note' }, 'Something is waiting to be found.'), button('Pick it back up', 'pl-btn', () => send({ type: 'pick_up_invitation' })))
        : (latestLoaf || returnedOffer) && button('Leave the loaf out for them to find', 'pl-btn', () => send({ type: 'leave_it_out' })),
      ...[...notebook].reverse().slice(0, 12).map((n) => el('div', { className: 'pl-entry' }, el('p', {}, n.line), el('div', { className: 'pl-row' },
        button(n.pinned ? 'Unpin' : 'Pin', 'pl-btn pl-btn-small', () => send({ type: 'toggle_pin_notebook_entry', entryId: n.id })),
        button('Delete', 'pl-btn pl-btn-small', () => send({ type: 'delete_notebook_entry', entryId: n.id }))))));
  }

  function render(force = false) {
    const { state, kept, status, role, isGuest } = view;
    const { settings, home, resident } = state;
    const next = JSON.stringify([settings, home.life.rainEnabled, home.life.pet, home.life.porchLight, resident.name, state.history.notebook, state.history.pendingInvitation?.id, home.latestLoaf?.id, home.extraPlate?.resolvedAt, kept?.at, status.notice, role, isGuest, isStill()]);
    if (!force && next === key) return;
    key = next;
    const light = home.life.porchLight;
    redraw(host, [
      group('How to play', el('p', {}, `Tap the big buttons and ${resident.name} does it. Grant the wish at the top for coins and new cat memes. Coins buy things for the house, and clothes are always free. You can tap ${resident.name}, the cat and the room, too. Nothing bad ever happens here.`)),
      group('Name', rename('Resident’s name', resident.name, (name) => send({ type: 'update_look', name }))),
      pet(state),
      group('Sound and motion',
        toggle('Sound', settings.soundEnabled, (on) => { if (on) hooks.unlockSound(); send({ type: 'update_settings', soundEnabled: on }); }),
        toggle('Rain', home.life.rainEnabled, (on) => send({ type: 'update_settings', rainEnabled: on })),
        toggle('Less motion', settings.reducedMotion, (on) => send({ type: 'update_settings', reducedMotion: on })),
        el('div', { className: 'pl-row' }, button(isStill() ? 'Play' : 'Pause', 'pl-btn', () => { hooks.setPlaying(isStill()); render(true); }), button('Just the picture', 'pl-btn', hooks.desk))),
      notes(state),
      light.unlocked && group('Porch light', el('div', { className: 'pl-row' }, ...PORCH_MOTIFS.map((id) => {
        const b = button(words(id), 'pl-btn', () => send({ type: 'set_porch_light_motif', motifId: light.projectedMotifId === id ? null : id }));
        b.setAttribute('aria-pressed', String(light.projectedMotifId === id));
        return b;
      }))),
      group('Your home',
        el('p', { className: 'pl-note' }, isGuest ? 'You’re just looking around, so nothing is saved.' : status.storageLabel === 'On this browser' ? 'Saved in this browser as you play.' : 'This browser won’t save it. Download a copy before you close the page.'),
        el('div', { className: 'pl-row' }, button('Download a copy', 'pl-btn', hooks.exportSave), file('Bring a home back', (text) => void hooks.importSave(text))),
        kept && button(kept.name === null ? 'Download the unreadable home' : `Go back to ${kept.name}’s home`, 'pl-btn', () => void hooks.swapKeptHome())),
      el('details', { className: 'pl-choice' }, el('summary', {}, 'The room in words'), el('ul', {}, ...describeRoom(state).map((r) => el('li', {}, el('b', {}, r.label), ` ${r.where}. ${r.text}`)))),
    ]);
  }
  render();
  return { update(next: PorchlightUIViewState) { view = next; render(); } };
}
