// Drawn in a 400-unit print grid. The orbit and the exhaust share the
// same axis, so the title illustration scales without moving flight UI.
export const poster = `<svg class="launch-art" viewBox="0 0 400 400" aria-hidden="true">
  <defs>
    <clipPath id="ml-disc"><circle cx="200" cy="200" r="164"/></clipPath>
    <pattern id="ml-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#101922" opacity=".28"/></pattern>
    <path id="ml-star" d="M0 -9L1 -1 7 0 1 1 0 9 -1 1 -7 0 -1 -1Z"/>
  </defs>
  <g fill="#fff3dc">
    <use href="#ml-star" x="48" y="84"/><use href="#ml-star" x="355" y="300"/>
    <use href="#ml-star" x="321" y="51"/><circle cx="71" cy="317" r="2"/><circle cx="378" cy="128" r="2"/>
    <circle cx="125" cy="33" r="1.6"/><circle cx="36" cy="250" r="1.4"/>
  </g>
  <circle cx="200" cy="200" r="164" fill="#ff623d"/>
  <g clip-path="url(#ml-disc)">
    <path fill="#ff8955" d="M26 194H370V390H26Z"/>
    <path fill="#ffb86c" d="M26 214H370V390H26Z"/>
    <path fill="#ffdb94" d="M26 232H370V390H26Z"/>
    <path fill="#fff3dc" d="M26 247H370V390H26Z"/>
    <path fill="#435975" d="M22 210L94 278 125 261 212 309 240 297 287 256 300 262 362 203 382 370H22Z"/>
    <path fill="#1d3044" d="M28 247L110 297 133 283 201 322 262 308 319 276 359 250 365 369H28Z"/>
    <path fill="#101922" d="M39 251L146 322 163 320 195 337 244 318 270 322 360 273V380H30Z"/>
    <path fill="url(#ml-dots)" d="M30 180H370V320H30Z"/>
  </g>
  <ellipse cx="200" cy="200" rx="215" ry="57" fill="none" stroke="#fff3dc" stroke-width="1.4" transform="rotate(-31 200 200)"/>
  <circle cx="49" cy="241" r="5" fill="#fff3dc"/>
  <g transform="translate(206 171) rotate(14)" stroke="#101922" stroke-linejoin="round">
    <path fill="#ffe296" stroke="none" d="M-18 47L-8 133 0 184 10 119 18 47Z"/>
    <path fill="#fff3dc" stroke="none" d="M-12 47L0 126 12 47Z"/>
    <path fill="none" stroke-width="5" d="M-28 -34L-47 -87M-38 20L-82 72H-64M38 20L82 72H64M-74 64L-29 42M74 64L29 42"/>
    <circle cx="-47" cy="-87" r="6" fill="#fff3dc" stroke-width="4"/>
    <path fill="#101922" d="M-24 55L-15 29H15L24 55Z"/>
    <path fill="#fff3dc" stroke-width="6" d="M-53 20L-46 -30 -24 -57H25L46 -30 53 20Z"/>
    <path stroke="none" fill="#a8bbc5" d="M25 -52L43 -28 49 19H24Z"/>
    <rect x="-62" y="11" width="124" height="29" rx="4" fill="#ffb84f" stroke-width="6"/>
    <path stroke-width="4" d="M-45 12V38M-34 12V38M34 12V38M45 12V38"/>
    <circle cy="-14" r="33" fill="#101922"/>
    <circle cy="-14" r="24" fill="#4b7491" stroke="#fff3dc" stroke-width="3"/>
    <path fill="#101922" stroke="none" d="M-21 -10L-7 -21 6 -9 19 -16 21 -9Q1 27 -21 -10"/>
    <use href="#ml-star" x="-7" y="-26" stroke="none" fill="#fff3dc"/>
    <path stroke="#fff3dc" stroke-width="3" d="M-87 74H-62M62 74H87"/>
  </g>
</svg>`;
