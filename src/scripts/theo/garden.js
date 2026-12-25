/** One quiet stretch between sightings, shared by everything beyond the glass. */
import * as T from './three.js';
import { clamp, lerp, rnd, seeded, smooth } from './util.js';

export function makeGarden(out, back, mat, leafG) {
  const branch = new T.Group();
  branch.position.set(1.7, 2.73, back - 1.5);
  out.add(branch);
  const r = seeded(713), bark = mat(0x694337);
  function limb(points, radius) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    branch.add(new T.Mesh(new T.TubeGeometry(path, 18, radius, 7), bark));
    return path;
  }
  // Leave the upper right pane open above the landing spot.
  const bough = limb([[1.2,.5,0],[.15,.26,-.03],[-.88,.38,0],[-1.52,.22,.08]], .044);
  const seat = bough.getPoint(2 / 3);
  const forks = [
    limb([[.06,.27,0],[-.17,.68,-.1],[-.49,.99,-.16]], .021),
    limb([[-1.2,.32,.04],[-1.49,.57,.01],[-1.86,.63,-.05]], .016),
    limb([[-.31,.31,0],[-.57,.09,.1],[-.91,.02,.15]], .015),
    limb([[-1.44,.25,.08],[-1.61,.16,.09],[-1.85,.19,.14]], .011)
  ];
  // Paired leaflets along each stem, with lighter new growth at the tips.
  const leaves = new T.InstancedMesh(leafG, mat(0xffffff, null, { side: T.DoubleSide }), forks.length * 24);
  const pose = new T.Object3D(), tint = new T.Color(), lime = new T.Color(0xc3c961);
  let index = 0;
  for (const path of forks) for (let j = 0; j < 12; j++) {
    const u = .12 + j * .078, dir = path.getTangent(u);
    pose.position.copy(path.getPoint(u));
    for (const sign of [-1, 1]) {
      pose.rotation.set(r() - .5, r() - .5, Math.atan2(-dir.x, dir.y) + sign * (.73 + r() * .51));
      pose.scale.set(.26, (.65 + r() * .2) * (1 - .53 * u), .42);
      pose.updateMatrix();
      leaves.setMatrixAt(index, pose.matrix);
      leaves.setColorAt(index++, tint.setHex(0x426349).lerp(lime, u * .64 + r() * .25));
    }
  }
  branch.add(leaves);

  const sphere = new T.SphereGeometry(1, 14, 10);
  function oval(parent, material, x, y, z, w, h, d) {
    const mesh = new T.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  const bird = group(branch), head = group(bird, 0,.119,.073);
  const red = mat(0xe64130), wine = mat(0x982738), ink = mat(0x291e29), gold = mat(0xffa039);
  oval(bird, red, 0,0,0, .105,.116,.143).rotation.x = .45;
  oval(bird, mat(0xff6840), 0,-.01,.065, .089,.096,.095);
  const tail = group(bird, 0,-.02,-.09);
  oval(tail, wine, 0,0,-.108, .055,.023,.15);
  oval(head, red, 0,0,0, .096,.094,.098);
  const crest = new T.Mesh(new T.ConeGeometry(.069,.144,10), red);
  crest.position.set(0,.092,-.036);
  crest.rotation.x = -.52;
  head.add(crest);
  oval(head, ink, 0,-.014,.067, .083,.071,.05);
  const bill = new T.Mesh(new T.ConeGeometry(.034,.083,8), gold);
  bill.rotation.x = Math.PI / 2;
  bill.position.set(0,-.006,.143);
  head.add(bill);
  const glint = new T.MeshBasicMaterial({color: 0xfff7dd});
  const wings = [-1,1].map(s => {
    oval(head, glint, s*.055,.016,.092, .007,.007,.007);
    oval(bird, ink, s*.043,-.118,.012, .012,.04,.012);
    oval(bird, ink, s*.043,-.151,.03, .016,.011,.042);
    const wing = group(bird, s*.086,.035,.028);
    wing.rotation.order = 'YXZ';
    oval(wing, wine, s*.012,-.038,-.071, .033,.067,.134).rotation.x = -.34;
    oval(wing, red, s*.039,-.023,-.036, .021,.048,.082).rotation.x = -.34;
    return wing;
  });
  const butterfly = group(branch);
  oval(butterfly, ink, 0,0,0,.011,.011,.073);
  const panels = [-1,1].map(s => {
    const panel = group(butterfly);
    for (const [x,z,w] of [[.087,.046,.091],[.061,-.042,.064]]) {
      oval(panel, ink, s*x,0,z,w,.008,w*.72);
      oval(panel, gold, s*x*.92,0,z,w*.78,.011,w*.55);
      oval(panel, glint, s*x*1.79,0,z,.009,.01,.009);
    }
    return panel;
  });
  const lights = group(branch);
  const sparks = [0,1,2].map(() => {
    const dot = oval(lights, new T.MeshBasicMaterial({color:0xfff99b}), 0,0,0,.015,.015,.015);
    oval(dot, new T.MeshBasicMaterial({color:0xffd94a, transparent:true, opacity:.15, depthWrite:false}), 0,0,0,3,3,3);
    return dot;
  });
  // A little green anole, belly against the outside of the pane.
  const lizard = group(out), jade = mat(0x63943c), lemon = mat(0xd8db79);
  const chin = group(lizard,0,.128,0);
  oval(lizard, jade, 0,0,0,.057,.152,.045);
  oval(lizard, lemon, 0,0,.025,.046,.124,.025);
  oval(chin, jade, 0,.041,0,.068,.084,.045);
  oval(chin, lemon, 0,.044,.024,.057,.067,.026);
  const whip = group(lizard,0,-.105,0);
  for (let i=0; i<8; i++) {
    const a = .035 - .0037*i;
    oval(whip, jade, .062*Math.sin(i*.51), -.047*i, 0, a,.061,a).rotation.z = .58*Math.cos(i*.51);
  }
  const toes = [];
  for (const s of [-1,1]) {
    oval(chin, ink, s*.051,.064,.027,.014,.018,.013);
    oval(chin, glint, s*.051,.07,.039,.005,.005,.005);
    for (const end of [-1,1]) {
      const leg = group(lizard, s*.035,end*.076,0);
      oval(leg,jade,s*.031,0,0,.051,.016,.016).rotation.z = -s*end*.35;
      oval(leg,jade,s*.077,end*.015,.012,.015,.051,.016).rotation.z = -s*end*.48;
      for (const toe of [-1,0,1]) {
        oval(leg,lemon,s*(.103 + toe*.02),end*(.067 - toe*.008),.033,.009,.023,.01).rotation.z = -s*end*(toe*.55+.34);
      }
      toes.push(leg);
    }
  }

  // A fox squirrel settles on the cardinal's perch with an acorn.
  const squirrel = group(branch), russet = mat(0xb96833), cream = mat(0xffdfac);
  const plume = group(squirrel,.09,.105,-.04), snout = group(squirrel,-.068,.298,.018);
  oval(plume,russet,.099,.117,0,.086,.189,.082).rotation.z = -.52;
  oval(plume,russet,.172,.285,0,.114,.177,.105).rotation.z = .32;
  oval(plume,russet,.097,.406,0,.112,.071,.08).rotation.z = -.34;
  oval(plume,cream,.025,.402,0,.065,.06,.068);
  oval(squirrel,russet,0,.16,0,.112,.166,.105).rotation.z = .26;
  oval(squirrel,cream,-.051,.157,.049,.083,.123,.066);
  oval(snout,russet,0,0,0,.115,.098,.094);
  oval(snout,cream,-.085,-.028,.028,.066,.047,.059);
  oval(snout,ink,-.143,-.011,.041,.021,.016,.02);
  for (const s of [-1,1]) {
    oval(snout,russet,.033,.084,s*.054,.038,.065,.027).rotation.z = -.25;
    oval(snout,ink,-.049,.02,s*.084,.023,.026,.015);
    oval(snout,glint,-.057,.029,s*.096,.007,.007,.006);
    oval(squirrel,russet,.027,.078,s*.063,.094,.076,.056);
    oval(squirrel,russet,-.041,.022,s*.068,.089,.024,.039);
    oval(squirrel,russet,-.098,.182,s*.068,.08,.026,.028).rotation.z = -.26;
  }
  oval(squirrel,mat(0xd9923d),-.166,.193,.014,.041,.051,.041);
  oval(squirrel,bark,-.166,.221,.014,.047,.023,.047);

  // Two white paws, then the ears of the neighbour's marmalade cat.
  const cat = group(out,-.78,1.2,back-.42), face = group(cat);
  const orange = mat(0xf49342), stripe = mat(0xaf4b24), pink = mat(0xe78377);
  const eyes = [], paws = [];
  const iris = mat(0xd5dc72), whisker = mat(0xffebce);
  oval(face,cream,0,-.237,-.039,.165,.204,.116);
  oval(face,orange,0,0,0,.289,.226,.202);
  for (const s of [-1,1]) {
    const ear = new T.Mesh(new T.ConeGeometry(.118,.245,12), orange);
    ear.position.set(s*.194,.188,0);
    ear.rotation.z = -s*.32;
    face.add(ear);
    oval(face,pink,s*.19,.185,.067,.052,.089,.031).rotation.z = -s*.32;
    oval(face,cream,s*.058,-.082,.174,.089,.067,.048);
    oval(face,stripe,s*.071,.152,.129,.019,.066,.021).rotation.z = -s*.25;
    const eye = group(face,s*.117,.018,.182);
    oval(eye,iris,0,0,0,.062,.073,.026);
    oval(eye,ink,-.004,0,.012,.042,.061,.024);
    oval(eye,glint,-.019,.022,.034,.013,.015,.005);
    oval(eye,glint,.011,-.017,.035,.005,.005,.004);
    for (const angle of [-.21,.05,.28]) {
      oval(face,whisker,s*.224,-.083 + angle*.13,.193,.133,.003,.003).rotation.z = s*angle;
    }
    eyes.push(eye);
    paws.push(oval(cat,cream,s*.181,0,.249,.077,.061,.071));
  }
  oval(face,stripe,0,.148,.147,.021,.078,.02);
  oval(face,pink,0,-.049,.22,.031,.021,.017);
  const guests = { bird, butterfly, lights, lizard, squirrel, cat };
  for (const guest of Object.values(guests)) guest.visible = false;
  const target = new T.Vector3(), focusVec = new T.Vector3(), pawVec = new T.Vector3();
  const info = { kind: null, focus: focusVec, visible: false, phase: 'idle', age: 0, duration: 0, familiar: false, blinking: false, pawWorld: null };
  function animate(kind, age, left, duration, still, opts = {}) {
    const u = duration > 0 ? age / duration : 0;
    const motion = still ? 0 : 1;
    info.kind = kind;
    info.visible = true;
    info.age = age;
    info.duration = duration;
    info.familiar = !!opts.familiar;
    info.blinking = false;
    info.pawWorld = null;
    if (!still) {
      bird.scale.setScalar(1);
      butterfly.scale.setScalar(1);
      lizard.scale.setScalar(1);
      squirrel.scale.setScalar(1);
    }
    if (kind === 'cat') {
      paws[0].position.set(-0.181, -0.2, 0.249);
      paws[1].position.set(0.181, -0.2, 0.249);
      eyes.forEach(e => { e.scale.y = 1; });
      if (duration >= 20) {
        const s = age;
        if (s < 3) {
          info.phase = 'ears';
          face.position.y = lerp(-0.46, -0.04, smooth(0.2, 2.8, s));
          face.rotation.z = 0;
          face.rotation.y = 0.08;
        } else if (s < 6) {
          info.phase = 'ear_cue';
          face.position.y = lerp(-0.04, 0.06, smooth(3.0, 5.8, s));
          face.rotation.z = motion * 0.07 * Math.sin((s - 3) * 1.6);
          face.rotation.y = 0.08;
        } else if (s < 12) {
          info.phase = 'climb';
          paws[0].position.y = lerp(-0.20, 0.04, smooth(6.2, 8.5, s));
          paws[1].position.y = lerp(-0.20, 0.04, smooth(7.2, 9.4, s));
          face.position.y = lerp(0.06, 0.38, smooth(6.5, 11.2, s));
          face.rotation.z = motion * 0.12 * smooth(8.5, 11.5, s);
          face.rotation.y = 0.08 + motion * 0.04 * smooth(8.5, 11.5, s);
        } else if (s < 20) {
          info.phase = 'blink';
          face.position.y = 0.38;
          paws[0].position.y = 0.04;
          paws[1].position.y = 0.04;
          face.rotation.z = motion * 0.12 * (1 - smooth(17.5, 19.5, s));
          face.rotation.y = 0.12;
          const blink = smooth(14.5, 15.1, s) * (1 - smooth(16.0, 17.0, s));
          eyes.forEach(eye => { eye.scale.y = 1 - 0.92 * blink; });
          info.blinking = blink > 0.35;
        } else if (s < 26) {
          info.phase = 'paw';
          face.position.y = 0.38;
          paws[0].position.y = 0.04;
          face.rotation.y = 0.12;
          if (opts.familiar) {
            const k = smooth(20.2, 21.3, s) * (1 - smooth(24.7, 25.8, s));
            paws[1].position.set(lerp(0.181, 0.25, k), lerp(0.04, 0.25, k), lerp(0.249, 0.34, k));
            face.rotation.z = motion * -0.06 * k;
            if (k > 0.35) {
              paws[1].getWorldPosition(pawVec);
              info.pawWorld = pawVec;
            }
          } else {
            paws[1].position.y = 0.04;
            face.rotation.z = motion * -0.1 * smooth(20.5, 22, s);
          }
        } else {
          info.phase = 'leave';
          face.position.y = lerp(0.38, -0.46, smooth(26.2, 30.8, s));
          const down = smooth(27.0, 31.5, s);
          paws[0].position.y = lerp(0.04, -0.20, down);
          paws[1].position.y = lerp(0.04, -0.20, down);
          face.rotation.z = 0;
          face.rotation.y = lerp(0.12, 0.08, down);
        }
      } else {
        const peek = smooth(.09,.32,u) * (1-smooth(.74,.93,u));
        face.position.y = lerp(-.42,.326,peek);
        face.rotation.z = motion * .19 * (smooth(.32,.44,u) - smooth(.64,.73,u));
        face.rotation.y = .12 + motion*.16*Math.sin(7*u);
        const blink = smooth(.47,.51,u) - smooth(.54,.61,u);
        eyes.forEach(eye => { eye.scale.y = 1 - .95*blink; });
        paws.forEach((paw,i) => {
          const k = smooth(i*.04,.12+i*.04,u) * (1-smooth(.86-i*.04,1-i*.04,u));
          paw.position.y = lerp(-.19,.034,k);
        });
        info.phase = u < 0.25 ? 'ears' : u < 0.75 ? 'blink' : 'leave';
        info.blinking = blink > 0.35;
      }
      face.getWorldPosition(focusVec);
      focusVec.y = Math.max(focusVec.y, 1.24);
      return null;
    } else if (kind === 'squirrel') {
      if (still) {
        bough.getPoint(2 / 3, squirrel.position);
        squirrel.position.y += 0.043;
        squirrel.rotation.y = 0.25;
        squirrel.scale.setScalar(smooth(0, 0.8, Math.min(age, left)));
        plume.rotation.z = 0;
        snout.rotation.z = 0;
      } else {
        const arrive = smooth(0,.22,u), leave = smooth(.76,1,u);
        const run = 1-arrive+leave;
        bough.getPoint((2/3)*(1-run), squirrel.position);
        squirrel.position.y += .043 + motion*.105*Math.abs(Math.sin(run*3*Math.PI));
        squirrel.rotation.y = .25 + (Math.PI-.5)*smooth(.68,.77,u);
        plume.rotation.z = motion*(.12*Math.sin(age*3)+.33*Math.sin(run*12));
        snout.rotation.z = motion*.21*(.5+.5*Math.sin(14*age));
      }
      info.phase = u < 0.22 ? 'arrive' : u > 0.76 ? 'leave' : 'stay';
      squirrel.getWorldPosition(focusVec);
      return null;
    } else if (kind === 'lizard') {
      if (still) {
        const climb = 0.48;
        lizard.position.set(.04 + .088 * Math.sin(climb * 8), .79 + 3.55 * climb, back - .16);
        lizard.rotation.z = -.16 * Math.cos(climb * 8);
        lizard.scale.setScalar(smooth(0, 0.8, Math.min(age, left)));
        chin.rotation.z = 0;
        whip.rotation.z = 0;
        toes.forEach((leg) => { leg.rotation.z = 0; });
      } else {
        const climb = .23*smooth(0,.21,u) + .24*smooth(.33,.42,u) + .53*smooth(.71,1,u);
        const stride = motion*Math.sin(climb*52);
        lizard.position.set(.04+.088*Math.sin(climb*8), .79+3.55*climb, back-.16);
        lizard.rotation.z = -.16*Math.cos(climb*8);
        chin.rotation.z = motion*.47*(smooth(.46,.51,u)-smooth(.61,.66,u));
        whip.rotation.z = .24*stride;
        toes.forEach((leg,i) => { leg.rotation.z = (i%2 ? 1 : -1)*.37*stride; });
      }
      info.phase = u < 0.21 ? 'arrive' : u > 0.71 ? 'leave' : 'stay';
      lizard.getWorldPosition(focusVec);
      return null;
    } else if (kind === 'lights') {
      sparks.forEach((dot, i) => {
        const k = motion * age * .74 + i * 2.3;
        dot.position.set(-2.45 + .58*Math.cos(k), .06 + .32*Math.sin(k*1.6) + i*.22, -.3 + .23*Math.sin(k));
        dot.scale.setScalar(.021 * smooth(0,2,Math.min(age,left)) * (.53 + .47*Math.sin((still ? .45*age : 0) + 2*k)));
      });
      info.phase = age < 2 ? 'arrive' : left < 2 ? 'leave' : 'stay';
      sparks[0].getWorldPosition(focusVec);
      return null;
    } else if (kind === 'butterfly') {
      if (still) {
        butterfly.position.set(-1.1, 0.85, 0.36);
        butterfly.rotation.set(0.55, 1.14, 0);
        butterfly.scale.setScalar(smooth(0, 0.8, Math.min(age, left)));
        panels.forEach((p, i) => { p.rotation.z = (i ? 1 : -1) * 0.42; });
      } else {
        butterfly.position.set(-4.6 + 5.7*u, .68 + .28*Math.sin(12*u) + .094*Math.sin(34*u), .36 + .16*Math.sin(9*u));
        butterfly.rotation.set(.55, 1.14 + .35*Math.sin(9*u), 0);
        panels.forEach((p,i) => { p.rotation.z = (i ? 1 : -1) * (.68 + .61*Math.sin(age*26)); });
      }
      info.phase = u < 0.2 ? 'arrive' : u > 0.8 ? 'leave' : 'stay';
      butterfly.getWorldPosition(focusVec);
      return null;
    } else {
      const approach = motion * (1 - clamp(age / 1.35)), exit = motion * (1 - clamp(left / 1.65));
      bird.scale.setScalar(still ? smooth(0, .8, Math.min(age, left)) : 1);
      const flight = approach + exit;
      bird.position.copy(seat);
      bird.position.x += 2.7*approach**2 - 4.1*exit**2;
      bird.position.y += .197 + flight*.94;
      bird.position.z -= 1.4*flight**2;
      bird.rotation.y = -1.09 - .48*approach - .95*exit;
      head.rotation.y = still
        ? .22 * smooth(1.9, 2.5, age) * (1 - smooth(4.5, 5.2, age))
        : .55*smooth(1.9,2.3,age) - .74*smooth(4.5,4.8,age) + .17*Math.sin(age*2);
      head.rotation.z = still ? 0 : .33*(smooth(2.5,2.7,age) - smooth(3.4,3.7,age));
      tail.rotation.x = still ? -.26 : -.26 + .14*Math.sin(age*3);
      const open = smooth(0,.17,flight);
      wings.forEach((w,i) => {
        w.rotation.y = (i ? -1 : 1)*open*1.45;
        w.rotation.x = open*Math.sin(age*32)*1.13;
      });
      info.phase = approach > 0 ? 'arrive' : exit > 0 ? 'leave' : 'perch';
      bird.getWorldPosition(focusVec);
      if (!flight && Math.min(age, left) > .8) return bird.getWorldPosition(target);
    }
    return null;
  }
  return {
    branch,
    bird,
    guests,
    animate,
    info,
    clearInfo() {
      info.kind = null;
      info.visible = false;
      info.phase = 'idle';
      info.blinking = false;
      info.pawWorld = null;
    },
  };
}

// One roll per encounter, never per frame.
export function pickVisitor(day, still, roll = Math.random()) {
  if (day < .1) return 'lights';
  if (still || roll < .41) return 'bird';
  if (roll < .705) return 'butterfly';
  return roll < .885 ? 'lizard' : 'squirrel';
}

export function visitorClock(garden, sound, still, opts = {}) {
  const {
    mode = 'v2',
    rand = Math.random,
    catChance = 0.15,
    isBusy = () => false,
    witnessedCats = 0,
  } = opts;
  const rr = (a, b) => a + rand() * (b - a);
  const HOUR = 3600, MIN_GAP = 180;
  const CAPS = { bird: 3, butterfly: 2, lizard: 1, squirrel: 1, lights: 3, cat: 1 };
  const stats = {
    hours: 0,
    catOpportunities: 0,
    catVisible: 0,
    visitsByKind: { bird: 0, butterfly: 0, lizard: 0, squirrel: 0, lights: 0, cat: 0 },
  };
  let witnessed = Math.max(0, witnessedCats | 0);
  let visitSeq = 0, activeVisitId = 0;
  let duration = 0, called = false, activeFamiliar = false;

  const catPhase = (age) => (
    age < 3 ? 'ears' :
    age < 6 ? 'ear_cue' :
    age < 12 ? 'climb' :
    age < 20 ? 'blink' :
    age < 26 ? 'paw' : 'leave'
  );

  function buildActive(kind, age, dur, familiar) {
    if (garden.info?.visible) {
      return { ...garden.info, visitId: activeVisitId };
    }
    return {
      kind,
      focus: null,
      visible: true,
      phase: kind === 'cat' ? catPhase(age) : 'stay',
      age,
      duration: dur,
      familiar,
      blinking: kind === 'cat' && age >= 14.5 && age <= 17.0,
      pawWorld: null,
      visitId: activeVisitId,
    };
  }

  const state = {
    mode,
    next: 0,
    stay: 0,
    kind: null,
    active: null,
    stats,
    get witnessedCats() { return witnessed; },
    set witnessedCats(v) { witnessed = Math.max(0, v | 0); },
    recordCatWitness() {
      witnessed++;
      return witnessed;
    },
    stageCatForTest,
    update,
  };

  function hideActive() {
    if (state.kind) {
      garden.guests[state.kind].visible = false;
      state.kind = null;
      state.stay = 0;
      state.active = null;
      garden.clearInfo?.();
    }
  }

  function stageCatForTest({ familiar = false, age = 0 } = {}) {
    hideActive();
    for (const g of Object.values(garden.guests)) {
      if (g) g.visible = false;
    }
    garden.guests.cat.visible = true;
    state.kind = 'cat';
    duration = 32;
    const clampedAge = clamp(age, 0, 31.5);
    state.stay = 32 - clampedAge;
    activeFamiliar = !!familiar;
    activeVisitId = ++visitSeq;
    called = false;
    garden.animate('cat', clampedAge, state.stay, duration, still, { familiar: activeFamiliar });
    state.active = buildActive('cat', clampedAge, duration, activeFamiliar);
    return state.active;
  }

  // Legacy mode preserves pre-Stage-5 scheduling for regression compatibility.
  const catTime = () => rr(12 * 60, 48 * 60);
  let legacyElapsed = 0, due = catTime();
  if (mode === 'legacy') {
    state.next = rr(85, 200);
    stats.hours = 1;
    stats.catOpportunities = 1;
  }

  function updateLegacy(dt, day, weather) {
    legacyElapsed += dt;
    if (legacyElapsed >= HOUR) {
      legacyElapsed -= HOUR;
      due = catTime();
      stats.hours++;
      stats.catOpportunities++;
    }
    const dry = !weather.wet && (weather.now?.snow ?? 0) < .1 && (weather.now?.storm ?? 0) < .2;
    if (!state.kind) {
      if ((state.next -= dt) > 0) return null;
      if (!dry || (day <= .4 && day >= .1)) {
        state.next = rr(35, 75);
        return null;
      }
      if (legacyElapsed >= due) {
        state.kind = 'cat';
        due = Infinity;
      } else state.kind = pickVisitor(day, still, rand());
      state.stay = duration = state.kind === 'bird' ? rr(9, 15) : rr(7, 12);
      stats.visitsByKind[state.kind]++;
      if (state.kind === 'cat') stats.catVisible++;
      activeFamiliar = state.kind === 'cat' ? witnessed >= 1 : false;
      activeVisitId = ++visitSeq;
      garden.guests[state.kind].visible = true;
      called = false;
    }
    const { kind } = state;
    state.stay -= dt;
    if (state.stay <= 0) {
      hideActive();
      state.next = rr(210, 420);
      return null;
    }
    const age = duration - state.stay;
    if (kind === 'bird' && !called && age > 1.6) {
      called = true;
      if (rand() < .65) sound.play('tweet', .65);
    }
    const res = garden.animate(kind, age, state.stay, duration, still, { familiar: activeFamiliar });
    state.active = buildActive(kind, age, duration, activeFamiliar);
    return kind === 'bird' ? res : null;
  }

  // Stage 5A/5B/5C v2 hourly-budgeted cadence.
  let hourIdx = 0, elapsed = 0, lastSlotTime = -MIN_GAP, slots = [], hourCounts = null;

  function planHour(idx, carryMinStart) {
    stats.hours++;
    const budget = 4 + Math.min(3, Math.floor(rand() * 4));
    const hasCat = rand() < catChance;
    if (hasCat) stats.catOpportunities++;
    const firstMin = idx === 0 ? rr(85, 200) : Math.max(90, carryMinStart);
    const maxEnd = 3420;
    const m = budget - 1;
    const slack = Math.max(0, (maxEnd - firstMin) - m * MIN_GAP);
    const times = [firstMin];
    const cuts = Array.from({ length: m }, () => rand()).sort((a, b) => a - b);
    for (let i = 0; i < m; i++) {
      times.push(firstMin + (i + 1) * MIN_GAP + cuts[i] * slack);
    }
    let catSlotIdx = -1;
    if (hasCat) {
      const eligible = [];
      for (let i = 0; i < times.length; i++) {
        if (times[i] >= 720 && times[i] <= 2880) eligible.push(i);
      }
      if (eligible.length) {
        catSlotIdx = eligible[Math.floor(rand() * eligible.length)];
      } else {
        catSlotIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < times.length; i++) {
          const d = Math.abs(times[i] - 1800);
          if (d < bestDist) {
            bestDist = d;
            catSlotIdx = i;
          }
        }
        const lo = Math.max(720, catSlotIdx > 0 ? times[catSlotIdx - 1] + MIN_GAP : 720);
        const hi = Math.min(2880, catSlotIdx < times.length - 1 ? times[catSlotIdx + 1] - MIN_GAP : 2880);
        times[catSlotIdx] = lo <= hi ? lo + rand() * (hi - lo) : clamp(1800, 720, 2880);
      }
    }
    slots = times.map((time, i) => ({ time, done: false, reservedCat: i === catSlotIdx }));
    hourCounts = { bird: 0, butterfly: 0, lizard: 0, squirrel: 0, lights: 0, cat: 0 };
  }

  function pickDayKind() {
    const choices = [
      ['bird', 0.46],
      ['butterfly', 0.26],
      ['lizard', 0.14],
      ['squirrel', 0.14],
    ].filter(([k]) => hourCounts[k] < CAPS[k]);
    if (!choices.length) return null;
    const total = choices.reduce((sum, [, w]) => sum + w, 0);
    let r = rand() * total;
    for (const [k, w] of choices) {
      r -= w;
      if (r <= 0) return k;
    }
    return choices[choices.length - 1][0];
  }

  function updateNext() {
    const nextSlot = slots.find((s) => !s.done);
    state.next = nextSlot ? Math.max(0, nextSlot.time - elapsed) : Math.max(0, HOUR - elapsed);
  }

  if (mode !== 'legacy') {
    planHour(0, 0);
    updateNext();
  }

  function update(dt, day, weather) {
    if (mode === 'legacy') return updateLegacy(dt, day, weather);
    if (dt > 60) {
      hideActive();
      elapsed += dt;
      while (elapsed >= HOUR) {
        const carry = Math.max(0, lastSlotTime + MIN_GAP - HOUR);
        elapsed -= HOUR;
        hourIdx++;
        lastSlotTime -= HOUR;
        planHour(hourIdx, carry);
      }
      for (const slot of slots) {
        if (slot.time <= elapsed + 90) slot.done = true;
      }
      updateNext();
      return null;
    }

    elapsed += dt;
    while (elapsed >= HOUR) {
      const carry = Math.max(0, lastSlotTime + MIN_GAP - HOUR);
      elapsed -= HOUR;
      hourIdx++;
      lastSlotTime -= HOUR;
      planHour(hourIdx, carry);
    }

    const dry = !weather.wet && (weather.now?.snow ?? 0) < 0.1 && (weather.now?.storm ?? 0) < 0.2;
    const twilight = day >= 0.1 && day <= 0.4;

    if (!state.kind) {
      const slot = slots.find((s) => !s.done && s.time <= elapsed);
      if (!slot) {
        updateNext();
        return null;
      }
      slot.done = true;
      if (!dry || twilight || isBusy()) {
        updateNext();
        return null;
      }
      let kind = null;
      if (slot.reservedCat) {
        kind = hourCounts.cat < 1 ? 'cat' : null;
      } else if (day < 0.1) {
        kind = hourCounts.lights < CAPS.lights ? 'lights' : null;
      } else {
        kind = pickDayKind();
      }
      if (!kind || elapsed - lastSlotTime < MIN_GAP) {
        updateNext();
        return null;
      }
      lastSlotTime = elapsed;
      hourCounts[kind]++;
      stats.visitsByKind[kind]++;
      if (kind === 'cat') stats.catVisible++;
      state.kind = kind;
      duration = kind === 'cat' ? 32 : kind === 'bird' ? rr(9, 15) : kind === 'lights' ? rr(10, 15) : rr(8, 13);
      state.stay = duration;
      activeFamiliar = kind === 'cat' ? witnessed >= 1 : false;
      activeVisitId = ++visitSeq;
      garden.guests[kind].visible = true;
      called = false;
      state.next = 0;
    }

    if (state.kind) {
      if (!dry && state.stay > 1.5) {
        state.stay = state.kind === 'cat' ? Math.min(state.stay, 0.01) : 1.5;
      }
      state.stay -= dt;
      if (state.stay <= 0) {
        hideActive();
        updateNext();
        return null;
      }
      const age = duration - state.stay;
      if (state.kind === 'bird' && !called && age > 1.6) {
        called = true;
        if (rand() < 0.65) sound.play('tweet', 0.65);
      }
      const birdPos = garden.animate(state.kind, age, state.stay, duration, still, { familiar: activeFamiliar });
      state.active = buildActive(state.kind, age, duration, activeFamiliar);
      return state.kind === 'bird' ? birdPos : null;
    }
    updateNext();
    return null;
  }

  return state;
}
