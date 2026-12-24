// Photographs everybody in cast.py for the box art and the collection. With the dev server up:
//   NODE_PATH=$(npm root -g) node portraits.cjs     (needs Playwright)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const LIST = 'sip:14 hug:8 flip:0 nap:0 mug:8 read:18 chin:16 serrana:-14 poblana:-10 cayenne:-14 habanera:12 cactus:8 rocket:20 jack:-16 gold:10'.split(' '), S = 280;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: S * 5, height: S * 3 } });
  p.on('pageerror', (e) => console.log(e.message)); await p.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><canvas id=c></canvas>' })); await p.goto('http://localhost:4321/blank');
  const url = await p.evaluate(async ([list, S]) => {
    const T = await import('/src/scripts/theo/three.js'), { makeVinyl } = await import('/src/scripts/theo/vinyl.js'), gl = new T.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setSize(S * 5 * 2, S * 3 * 2); gl.autoClear = false; gl.setClearColor(0, 0); gl.clear(); gl.setScissorTest(true);
    const v = makeVinyl(gl), s = new T.Scene(), cam = new T.PerspectiveCamera(18, 1, 0.1, 50), k = new T.DirectionalLight(0xfff0dc, 2.4); k.position.set(-2, 3, 3); s.add(k, new T.HemisphereLight(0xb8c8e8, 0x8a6a5a, 1.5));
    for (let i = 0; i < list.length; i++) {
      const [id, yaw] = list[i].split(':'), g = await v.load(id, 'hi'); g.rotation.y = (yaw * Math.PI) / 180; g.updateMatrixWorld(true); s.add(g);
      const box = new T.Box3().setFromObject(g, true), c = box.getCenter(new T.Vector3()), z = box.getSize(new T.Vector3()), d = Math.max(z.x, z.y) * 0.56 / Math.tan((9 * Math.PI) / 180) + z.z / 2; cam.position.set(c.x, c.y + d * 0.07, c.z + d); cam.lookAt(c);
      const x = (i % 5) * S * 2, y = (2 - Math.floor(i / 5)) * S * 2; gl.setViewport(x / gl.getPixelRatio(), y, S * 2, S * 2); gl.setScissor(x, y, S * 2, S * 2); gl.render(s, cam); s.remove(g);
    }
    const o = document.createElement('canvas'); o.width = S * 5; o.height = S * 3; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(gl.domElement, 0, 0, o.width, o.height); return o.toDataURL('image/webp', 0.88);
  }, [LIST, S]);
  fs.writeFileSync(path.join(__dirname, '../../../public/theo/figures/cast.webp'), Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
