/** Everything that never moves, poured into as few pieces as possible, so there is less to draw every frame. */
import * as T from './three.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Plain paint, no pattern: these can share one material and carry their colour in the corners. */
const plain = (m) => m.isMeshToonMaterial && !m.map && !m.alphaMap && !m.transparent && !m.alphaTest && m.emissive.getHex() === 0 && m.side === T.FrontSide;

/** Fuses what is under `root`. Whatever is in `keep` moves, or gets asked for by name, and is left as it is. */
export function fuse(root, keep = []) {
  const kept = new Set(keep), piles = new Map(), home = new T.Matrix4(), to = new T.Matrix4(); root.updateWorldMatrix(true, true); home.copy(root.matrixWorld).invert();
  (function walk(o) {
    for (const c of o.children) {
      if (kept.has(c) || !c.visible) continue; walk(c); const m = c.material; if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || Array.isArray(m) || m.transparent || !c.geometry.index || c.children.length) continue;
      const a = Object.keys(c.geometry.attributes).sort().join(); if (a !== 'normal,position,uv' || c.matrixWorld.determinant() < 0) continue;
      const k = [plain(m) ? 'plain' : m.uuid, c.castShadow, c.receiveShadow, c.renderOrder].join(); (piles.get(k) ?? piles.set(k, []).get(k)).push(c);
    }
  })(root);
  for (const l of piles.values()) {
    if (l.length < 2) continue; const first = l[0], one = l.every((c) => c.material === first.material);
    const geo = mergeGeometries(l.map((c) => {
      const q = c.geometry.clone().applyMatrix4(to.multiplyMatrices(home, c.matrixWorld)); if (one) return q;
      const n = q.attributes.position.count, a = new Float32Array(n * 3), { r, g, b } = c.material.color; for (let i = 0; i < n; i++) a.set([r, g, b], i * 3); return q.setAttribute('color', new T.BufferAttribute(a, 3));
    }));
    const m = one ? first.material : new T.MeshToonMaterial({ gradientMap: first.material.gradientMap, vertexColors: true }), k = new T.Mesh(geo, m); Object.assign(k, { castShadow: first.castShadow, receiveShadow: first.receiveShadow, renderOrder: first.renderOrder }); root.add(k); for (const c of l) c.removeFromParent();
  }
}
