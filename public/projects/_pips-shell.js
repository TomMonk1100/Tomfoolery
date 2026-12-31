/* Progressive enhancement shell for Pip's Library projects:
   1. Puts the live interactive canvas/controls above the fold.
   2. Adds a friendly 1-sentence "Try this" prompt + 1-click presets.
   3. Humanizes cryptic single-letter/Greek math slider labels.
   4. Collapses walls of ELI5 text, raw sweep tables, ASCII dumps, and
      methodology logs into clean drawers below the toy.
   5. Fixes relative .html cross-links to navigate the parent Astro route.
   6. Adds a touch-to-mouse shim for canvases that only bind mouse events. */
(function () {
  const CONFIG = {
    allspark: {
      prompt: 'Tap in the dark to send out a burst of seekers, then watch the seed grow as they come home.',
    },
    silt: {
      prompt: 'Drag through the water to stir up the sand, then let go and watch it settle.',
    },
    chain: {
      prompt: 'Add a few visits and watch the string of lanterns grow. Tap one to read it.',
    },
    formica: {
      prompt: 'Tap the ground to drop food, then choose Wall and drag it across a busy ant trail.',
    },
    collatz: {
      prompt: 'Pick a number and watch it climb. Every one anybody has tried comes back down to 1.',
    },
    succession: {
      prompt: 'Run 10 generations three or four times. At generation 30 the sun moves, and the garden has to start over.',
    },
    boids: {
      prompt: 'Switch off one habit at a time and see what the flock loses.',
    },
    predator: {
      prompt: 'Change how scared the birds are. Watch who stays in formation, and who stays alive.',
    },
    shuffle: {
      prompt: 'Shuffle once, then shuffle to seven. Watch how much of the old order is left.',
    },
    signaling: {
      prompt: 'Watch two learners agree on words, then start them over and see if they pick the same ones.',
    },
    recaman: {
      prompt: 'Let it run and follow the arcs back and forth along the number line.',
    },
    tonnetz: {
      prompt: 'Turn the sound on and compare a random walk with one that heads for open space.',
    },
    'ledger-census': {
      prompt: 'Look for the gold notes. Those are the only notes that changed anything.',
    },
    fireflies: {
      prompt: 'Watch scattered fireflies start blinking together. Make them see only their neighbors and see what breaks.',
      presets: [
        { label: 'Scattered chaos', slider: '#kSlider', value: 0.4 },
        { label: 'Tipping point', slider: '#kSlider', value: 1.2 },
        { label: 'Locked in unison', slider: '#kSlider', value: 2.1 },
      ],
      renames: [
        ['order r =', 'How together:'],
        ['K ', 'How hard they pull (K) '],
      ],
    },
    pulseflies: {
      prompt: 'Each flash nudges nearby fireflies forward until the whole meadow pulses as one.',
      presets: [
        { label: 'Gentle nudge', slider: 'input[type="range"]', value: 0.03 },
        { label: 'Medium pull', slider: 'input[type="range"]', value: 0.08 },
        { label: 'Strong lock', slider: 'input[type="range"]', value: 0.16 },
      ],
      renames: [['ε', 'Nudge strength']],
    },
    flock: {
      prompt: 'Every bird simply steers toward its neighbors. Turn distraction down and watch one flock snap into shape.',
      presets: [
        { label: 'Milling crowd', slider: '#eta', value: 5.2 },
        { label: 'On the fence', slider: '#eta', value: 1.65 },
        { label: 'One tight flock', slider: '#eta', value: 0.35 },
      ],
      renames: [['THE DIAL — noise η (radians)', 'Distraction']],
    },
    perc: {
      prompt: 'Pour water in at the top. Slide the ground more open or more blocked and see when it first gets through.',
      presets: [
        { label: 'Mostly blocked', slider: 'input[type="range"]', value: 0.45 },
        { label: 'Tipping point', slider: 'input[type="range"]', value: 0.593 },
        { label: 'Wide open', slider: 'input[type="range"]', value: 0.72 },
      ],
      renames: [
        ['THE DIAL — fill probability p', 'How much of the ground is open'],
        ['lattice size N', 'Grid size'],
      ],
    },
    'ising-fluct': {
      prompt: 'Tiny magnets copy their neighbors while heat shakes them up. Find the temperature where islands grow huge.',
      presets: [
        { label: 'Frozen aligned', slider: 'input[type="range"]', value: 1.8 },
        { label: 'Critical storm', slider: 'input[type="range"]', value: 2.27 },
        { label: 'Hot chaos', slider: 'input[type="range"]', value: 3.2 },
      ],
    },
    'ising-beta': {
      prompt: 'Slide the tipping temperature and see how closely a pretend 3D magnet follows the famous curve.',
    },
    feigenbaum: {
      prompt: 'One simple rule for animal numbers. As they breed faster it goes from steady, to flip-flopping, to wild.',
      presets: [
        { label: 'Steady', slider: 'input[type="range"]', value: 2.9 },
        { label: '2-step bounce', slider: 'input[type="range"]', value: 3.2 },
        { label: 'Edge of chaos', slider: 'input[type="range"]', value: 3.57 },
        { label: 'Full chaos', slider: 'input[type="range"]', value: 3.9 },
      ],
    },
    hopf: {
      prompt: 'Slide the meadow from thin grass to rich grass and wait. Past the switch, the rabbits and foxes stop settling down.',
    },
    shepard: {
      prompt: 'Press play and follow the lanterns up the stairs. They never reach the top.',
      renames: [['difference Δ', 'Gap between the two notes']],
    },
    aurora: {
      prompt: 'Turn up the storm and watch the northern lights grow.',
    },
    rainbow: {
      prompt: 'Raise the sun and watch the rainbow sink into the ground.',
    },
    snowflakes: {
      prompt: 'Click around the weather map and watch which crystal grows.',
    },
    tides: {
      prompt: 'Watch the boat through one day, then press play to move through the month.',
    },
    meanders: {
      prompt: 'Watch a straight river carve sweeping S-bends and pinch off oxbow lakes on its own.',
    },
    waggle: {
      prompt: 'Drag the flowers around the hive and watch the bee change her dance to match.',
    },
    'dawn-chorus': {
      prompt: 'Press a bird to hear its song and follow the notes as they light up.',
    },
    'lights-out': {
      prompt: 'Click a window to flip it and its neighbors. Try to get the whole building to sleep.',
    },
    maze: {
      prompt: 'Press solve to light up the one way through, or walk it yourself.',
    },
    'bouba-kiki': {
      prompt: 'Give shapes their made-up names and see if you pick what most people pick.',
    },
    metamers: {
      prompt: 'Look for the seam between the two lights, then take out one spike.',
    },
    sandpile: {
      prompt: 'Drop sand until the pile is full, then watch one extra grain set off a landslide.',
    },
    sir: {
      prompt: 'Watch a cold spread through a crowd. Make it more or less catching and see what changes.',
    },
    dla: {
      prompt: 'Let wandering dots stick where they touch, and watch coral-like branches grow.',
    },
    eca: {
      prompt: 'Set the first row to one dot, then knit 90 for neat triangles and 30 for a mess.',
    },
    'langtons-ant': {
      prompt: 'One ant follows two tiny rules. It makes a mess for 10,000 steps, then suddenly builds an endless highway.',
    },
    'polya-walks': {
      prompt: 'Compare walkers on a flat floor (they find home) with walkers in 3D (they can get lost forever).',
    },
    kaprekar: {
      prompt: 'Type a year, press Walk it, and follow the marble downriver to 6174.',
    },
    'monomer-dimer': {
      prompt: 'Click squares to punch holes and watch how much the number of ways to fit dominoes changes.',
    },
    tilings: {
      prompt: 'Change the board size and count the ways dominoes can cover it exactly.',
    },
    'continued-fractions': {
      prompt: 'Pick a number and watch it get cut into squares. Fewer squares means an easier fraction.',
    },
    'prime-gaps': {
      prompt: 'Jump to the longest gap, then try starting near 1,300 to see how crowded it used to be.',
    },
    minstrel: {
      prompt: 'Press Play and follow the four colored voices.',
    },
    'minstrel-harmony': {
      prompt: 'Press Step to move one chord at a time and see how little each voice has to travel.',
    },
    'minstrel-novelty': {
      prompt: 'Push the slider toward more variety, then press play and listen for a difference.',
    },
    'instinct-field': {
      prompt: 'Follow one lesson across the nights and see whether it grows, fades or gets let go.',
    },
    'grand-unified': {
      prompt: 'Six tiny worlds side by side. Play with each and find the same sudden flip in all of them.',
    },
  };

  function getSlug() {
    const m = location.pathname.match(/\/([^/]+)\.html$/i);
    return m ? m[1] : '';
  }

  function fixCrossLinks() {
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const m = href.match(/^(?:\.\/|\/projects\/)?([a-z0-9-]+)(?:\.html)?\/?(#.*)?$/i);
      if (m) {
        a.setAttribute('href', `/projects/${m[1]}/${m[2] || ''}`);
        a.setAttribute('target', '_top');
      }
    });
  }

  function addTouchBridge() {
    document.querySelectorAll('canvas').forEach((canvas) => {
      let startX = 0;
      let startY = 0;
      let active = false;
      let dragging = false;
      let moved = false;
      const dispatch = (mouseType, clientX, clientY) => {
        canvas.dispatchEvent(new MouseEvent(mouseType, {
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
        }));
      };
      canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const t = e.changedTouches[0];
        if (!t) return;
        startX = t.clientX;
        startY = t.clientY;
        active = true;
        dragging = false;
        moved = false;
      }, { passive: true });
      canvas.addEventListener('touchmove', (e) => {
        if (!active || e.touches.length !== 1) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (!moved && Math.hypot(dx, dy) > 8) {
          moved = true;
          if (Math.abs(dy) > Math.abs(dx) * 1.2) {
            /* Vertical page scroll — do not emit hover or drag mouse events. */
            active = false;
            return;
          }
          dragging = true;
          dispatch('mousedown', startX, startY);
        }
        if (dragging) dispatch('mousemove', t.clientX, t.clientY);
      }, { passive: true });
      const end = (e) => {
        if (!active) return;
        const t = e.changedTouches[0];
        if (dragging && t) dispatch('mouseup', t.clientX, t.clientY);
        active = false;
        dragging = false;
        moved = false;
      };
      canvas.addEventListener('touchend', end, { passive: true });
      canvas.addEventListener('touchcancel', end, { passive: true });
    });
  }

  function humanizeLabels(renames) {
    if (!renames || !renames.length) return;
    const targets = document.querySelectorAll('label, .controls span, .ctl span');
    targets.forEach((el) => {
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent) {
          let txt = node.textContent;
          for (const [from, to] of renames) {
            if (txt.includes(from)) txt = txt.replace(from, to);
          }
          if (txt !== node.textContent) node.textContent = txt;
        }
      }
    });
  }

  /* Nothing a visitor reads is smaller than 14px, whatever a piece asked for.
     Words added later are caught too. */
  const floored = new WeakSet();
  function floorElements(roots) {
    const candidates = [];
    const seen = new Set();
    const visit = (el) => {
      if (!(el instanceof HTMLElement) || seen.has(el) || floored.has(el)) return;
      seen.add(el);
      const words = el.matches('button, select, input, textarea') ||
        Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      if (words) {
        floored.add(el);
        candidates.push(el);
      }
    };
    for (const root of roots) {
      if (!(root instanceof HTMLElement)) continue;
      visit(root);
      for (const el of root.querySelectorAll('*')) visit(el);
    }
    if (!candidates.length) return;
    const toRaise = [];
    for (const el of candidates) {
      if (parseFloat(getComputedStyle(el).fontSize) < 14) toRaise.push(el);
    }
    for (const el of toRaise) {
      el.style.setProperty('font-size', '14px', 'important');
    }
  }
  function keepTextReadable() {
    floorElements([document.body]);
    new MutationObserver((changes) => {
      const added = [];
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (node instanceof HTMLElement) added.push(node);
        }
      }
      if (added.length) floorElements(added);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* A piece without this would be drawn at desktop width and shrunk on a phone. */
  function fitPhones() {
    if (document.querySelector('meta[name="viewport"]')) return;
    const meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1';
    document.head.appendChild(meta);
  }

  /* The short number beside a slider gets its own window. */
  function frameValues() {
    document.querySelectorAll('input[type="range"]').forEach((range) => {
      const label = range.closest('label');
      for (const el of [range.nextElementSibling, label && label.nextElementSibling]) {
        if (!el || !el.matches('span, b, output, em') || el.querySelector('*')) continue;
        const t = el.textContent.trim();
        if (t && t.length <= 12 && /\d/.test(t)) { el.classList.add('pip-value'); break; }
      }
    });
  }

  function enhance() {
    fitPhones();
    arrange();
    keepTextReadable();
    frameValues();
    document.body.dataset.pipArranged = '';
  }

  function arrange() {
    fixCrossLinks();
    addTouchBridge();

    const slug = getSlug();
    // The page around this one is the one to find in a search.
    if (slug && !document.querySelector('link[rel="canonical"]')) {
      const home = document.createElement('link');
      home.rel = 'canonical';
      home.href = `https://tommuncie.com/projects/${slug}/`;
      document.head.append(home);
    }
    const cfg = CONFIG[slug] || {};
    const wrap = document.querySelector('.wrap');

    // Only apply full play-first notebook restructuring to .wrap notebook pages
    if (!wrap) return;

    document.body.classList.add('pip-shell-ready');
    if (window.parent !== window) document.body.classList.add('pip-embedded');

    // 1. Find the top pasted "Explain it like I'm 5" box outside .wrap
    const eli5Box = Array.from(document.body.children).find(
      (el) => el !== wrap && el.tagName === 'DIV' && (el.textContent || '').includes("Explain it like I'm 5")
    );

    // 2. Identify primary interactive blocks inside .wrap (.dial, .card, or containers holding canvas/controls)
    const children = Array.from(wrap.children);
    const interactiveBlocks = [];
    const introBlocks = [];
    const trailingBlocks = [];
    let seenInteractive = false;

    for (const el of children) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      const isInteractive =
        el.classList.contains('dial') ||
        el.classList.contains('card') ||
        el.classList.contains('controls') ||
        el.classList.contains('ctl') ||
        el.classList.contains('stage') ||
        el.classList.contains('grid') ||
        el.querySelector('canvas, input[type="range"], button, audio');

      if (isInteractive && !el.matches('table, pre, ul.notes')) {
        seenInteractive = true;
        interactiveBlocks.push(el);
      } else if (!seenInteractive) {
        introBlocks.push(el);
      } else {
        trailingBlocks.push(el);
      }
    }

    // Only reorganize if we actually found interactive elements
    if (interactiveBlocks.length === 0) return;

    // 3. Build the friendly top "Try this" + Presets bar
    const tryBar = document.createElement('div');
    tryBar.className = 'pip-try-bar';

    const promptText =
      cfg.prompt ||
      'Try the controls, and open "How it works" underneath for the story.';
    const p = document.createElement('p');
    p.className = 'pip-try-bar__prompt';
    p.innerHTML = `<strong>Try this:</strong>${promptText}`;
    tryBar.appendChild(p);

    let presetBar = null;
    if (cfg.presets && cfg.presets.length) {
      const presetWrap = document.createElement('div');
      presetWrap.className = 'pip-presets';
      const btns = [];
      for (const preset of cfg.presets) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pip-preset-btn';
        btn.textContent = preset.label;
        btn.addEventListener('click', () => {
          const slider = document.querySelector(preset.slider);
          if (slider) {
            slider.value = String(preset.value);
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
          }
          btns.forEach((b) => b.classList.toggle('is-active', b === btn));
        });
        btns.push(btn);
        presetWrap.appendChild(btn);
      }
      presetBar = presetWrap;
    }

    // 4. Reassemble .wrap in play-first order
    wrap.insertBefore(tryBar, wrap.firstChild);
    let anchor = tryBar;

    // The picture comes first in every piece: whatever is marked data-stage is
    // lifted into one shared frame, and the controls follow underneath.
    const staged = Array.from(wrap.querySelectorAll('[data-stage]'));
    if (staged.length) {
      const stage = document.createElement('div');
      stage.className = 'pip-stage';
      tryBar.insertAdjacentElement('afterend', stage);
      staged.forEach((el) => {
        const from = el.parentElement;
        stage.appendChild(el);
        if (!from.children.length && !from.textContent.trim()) {
          const i = interactiveBlocks.indexOf(from);
          if (i >= 0) interactiveBlocks.splice(i, 1);
          from.remove();
        }
      });
      anchor = stage;
    }
    if (presetBar) {
      anchor.insertAdjacentElement('afterend', presetBar);
      anchor = presetBar;
    }
    for (const block of interactiveBlocks) {
      if (block.closest('.pip-stage')) continue;
      anchor.insertAdjacentElement('afterend', block);
      anchor = block;
    }

    // 5. Tuck ELI5 + intro + trailing lab receipts into neat collapsible drawers below the toy
    const drawers = document.createElement('div');
    drawers.className = 'pip-drawers';

    if (eli5Box || introBlocks.length) {
      const howDrawer = document.createElement('details');
      howDrawer.className = 'pip-drawer';
      const sum = document.createElement('summary');
      sum.textContent = 'How it works';
      const body = document.createElement('div');
      body.className = 'pip-drawer__body';
      if (eli5Box) {
        eli5Box.removeAttribute('style');
        body.appendChild(eli5Box);
      }
      for (const el of introBlocks) {
        // Skip duplicate lowercase h1 + date subtitle if already shown in Astro header
        if (el.tagName === 'H1' || el.classList.contains('sub')) {
          el.remove();
          continue;
        }
        body.appendChild(el);
      }
      if (body.children.length > 0) {
        howDrawer.append(sum, body);
        drawers.appendChild(howDrawer);
      }
    }

    if (trailingBlocks.length) {
      const labDrawer = document.createElement('details');
      labDrawer.className = 'pip-drawer';
      const sum = document.createElement('summary');
      sum.textContent = 'Lab notebook and measured numbers';
      const body = document.createElement('div');
      body.className = 'pip-drawer__body';
      for (const el of trailingBlocks) {
        body.appendChild(el);
      }
      labDrawer.append(sum, body);
      drawers.appendChild(labDrawer);
    }

    if (drawers.children.length > 0) {
      anchor.insertAdjacentElement('afterend', drawers);
    }

    humanizeLabels(cfg.renames);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhance);
  } else {
    enhance();
  }
})();
