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
  const target = new T.Vector3();
  function animate(kind, age, left, duration, still) {
    const u = age / duration;
    const motion = still ? 0 : 1;
    if (kind === 'cat') {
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
    } else if (kind === 'squirrel') {
      const arrive = smooth(0,.22,u), leave = smooth(.76,1,u);
      const run = 1-arrive+leave;
      bough.getPoint((2/3)*(1-run), squirrel.position);
      squirrel.position.y += .043 + motion*.105*Math.abs(Math.sin(run*3*Math.PI));
      squirrel.rotation.y = .25 + (Math.PI-.5)*smooth(.68,.77,u);
      plume.rotation.z = motion*(.12*Math.sin(age*3)+.33*Math.sin(run*12));
      snout.rotation.z = motion*.21*(.5+.5*Math.sin(14*age));
    } else if (kind === 'lizard') {
      const climb = .23*smooth(0,.21,u) + .24*smooth(.33,.42,u) + .53*smooth(.71,1,u);
      const stride = motion*Math.sin(climb*52);
      lizard.position.set(.04+.088*Math.sin(climb*8), .79+3.55*climb, back-.16);
      lizard.rotation.z = -.16*Math.cos(climb*8);
      chin.rotation.z = motion*.47*(smooth(.46,.51,u)-smooth(.61,.66,u));
      whip.rotation.z = .24*stride;
      toes.forEach((leg,i) => { leg.rotation.z = (i%2 ? 1 : -1)*.37*stride; });
    } else if (kind === 'lights') {
      sparks.forEach((dot, i) => {
        const k = motion * age * .74 + i * 2.3;
        dot.position.set(-2.45 + .58*Math.cos(k), .06 + .32*Math.sin(k*1.6) + i*.22, -.3 + .23*Math.sin(k));
        dot.scale.setScalar(.021 * smooth(0,2,Math.min(age,left)) * (.53 + .47*Math.sin((still ? .45*age : 0) + 2*k)));
      });
    } else if (kind === 'butterfly') {
      butterfly.position.set(-4.6 + 5.7*u, .68 + .28*Math.sin(12*u) + .094*Math.sin(34*u), .36 + .16*Math.sin(9*u));
      butterfly.rotation.set(.55, 1.14 + .35*Math.sin(9*u), 0);
      panels.forEach((p,i) => { p.rotation.z = (i ? 1 : -1) * (.68 + .61*Math.sin(age*26)); });
    } else {
      const approach = motion * (1 - clamp(age / 1.35)), exit = motion * (1 - clamp(left / 1.65));
      bird.scale.setScalar(still ? smooth(0, .8, Math.min(age, left)) : 1);
      const flight = approach + exit;
      bird.position.copy(seat);
      bird.position.x += 2.7*approach**2 - 4.1*exit**2;
      bird.position.y += .197 + flight*.94;
      bird.position.z -= 1.4*flight**2;
      bird.rotation.y = -1.09 - .48*approach - .95*exit;
      head.rotation.y = .55*smooth(1.9,2.3,age) - .74*smooth(4.5,4.8,age) + .17*Math.sin(age*2);
      head.rotation.z = .33*(smooth(2.5,2.7,age) - smooth(3.4,3.7,age));
      tail.rotation.x = -.26 + .14*Math.sin(age*3);
      const open = smooth(0,.17,flight);
      wings.forEach((w,i) => {
        w.rotation.y = (i ? -1 : 1)*open*1.45;
        w.rotation.x = open*Math.sin(age*32)*1.13;
      });
      if (!flight && Math.min(age, left) > .8) return bird.getWorldPosition(target);
    }
    return null;
  }
  return { branch, bird, guests, animate };
}

// One roll per encounter, never per frame.
export function pickVisitor(day, still, roll = Math.random()) {
  if (day < .1) return 'lights';
  if (still || roll < .41) return 'bird';
  if (roll < .705) return 'butterfly';
  return roll < .885 ? 'lizard' : 'squirrel';
}

export function visitorClock(garden, sound, still) {
  const state = { next: rnd(85, 200), stay: 0, kind: null, update };
  // Reserve one ordinary visitor slot per active hour. Leave room for
  // the full cooldown before the hour ends. Missed visits never queue up.
  const catTime = () => rnd(12 * 60, 48 * 60);
  let elapsed = 0, due = catTime();
  let duration, called;
  function update(dt, day, weather) {
    elapsed += dt;
    if (elapsed >= 3600) {
      elapsed -= 3600;
      due = catTime();
    }
    const dry = !weather.wet && weather.now.snow < .1 && weather.now.storm < .2;
    if (!state.kind) {
      if ((state.next -= dt) > 0) return null;
      if (!dry || (day <= .4 && day >= .1)) {
        state.next = rnd(35,75);
        return null;
      }
      if (elapsed >= due) {
        state.kind = 'cat';
        due = Infinity;
      } else state.kind = pickVisitor(day, still);
      state.stay = duration = state.kind === 'bird' ? rnd(9,15) : rnd(7,12);
      garden.guests[state.kind].visible = true;
      called = false;
    }
    const { kind } = state;
    state.stay -= dt;
    if (state.stay <= 0) {
      garden.guests[kind].visible = false;
      state.kind = null;
      state.stay = 0;
      state.next = rnd(210,420);
      return null;
    }
    const age = duration - state.stay;
    if (kind === 'bird' && !called && age > 1.6) {
      called = true;
      if (Math.random() < .65) sound.play('tweet', .65);
    }
    return garden.animate(kind, age, state.stay, duration, still);
  }
  return state;
}
