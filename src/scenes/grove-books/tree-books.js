/* 나무에 놓인 책(v15): 수관의 잎 사이에 책만 놓여 있다. 떨어지지 않는다.
   책은 나무의 자식이라 나무를 돌리면 같이 돌지만, 표지는 늘 보는 사람 쪽을 향한다(돌려도 책등만 보이지 않게).
   가지에 달린 것처럼 도는 속도만큼 조금 늦게 기울었다가 스프링으로 제자리에 선다.
   누르면 카메라 앞으로 날아와 펼쳐지고, 덮으면 제자리로 돌아간다 */
import * as THREE from 'three';

const CONFIG = {
  size: { w: 0.122, t: 0.02 },                              // 나무 로컬 단위 (나무 키 = 1). 높이는 표지 비율(library.ratio)을 따른다
  /* 놓인 자세: 표지는 보는 쪽을 향하되 납작한 딱지처럼 보이지 않게 조금씩 다르게 놓는다
     face = 달린 쪽으로 벌어지는 정도(rad, 좌우 끝의 책 기준), lean = 뒤로 기댄 각, tilt = 달린 높이만큼 더 눕는 정도, yaw·roll = 책마다 삐뚤어지는 폭(rad) */
  rest: { face: 0.26, lean: 0.08, tilt: 0.22, yaw: 0.14, roll: 0.16 },
  /* 돌릴 때: gain = 나무가 도는 빠르기(rad/s)가 책을 기울이는 정도, max = 가장 많이 기우는 각(rad),
     stiff·damp = 제자리로 돌아오는 스프링(덜 감쇠되어 한두 번 흔들린다), yaw = 기울 때 함께 틀어지는 비율 */
  sway: { gain: 0.11, max: 0.5, stiff: 70, damp: 7.5, yaw: 0.45 },
  hover: { tau: 0.09, lift: 0.025, grow: 0.06 },
  nudge: { every: 1.8, span: 0.5, roll: 0.07 },
  open: { tau: 0.17, dist: 0.95, arrive: 0.97 },
  pages: '#F4ECD8',
};

const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = seed => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// material = 책 재질에 입힐 것. 잎 사이에 놓이므로 잎이 책을 얼마나 덮을지(깊이 여유)를 장면 쪽에서 넘겨받는다
export function createTreeBooks({ cam, treeScale, reduce, library, material = m => m, openSize, onArrive }) {
  const { w, t } = CONFIG.size, h = w * library.ratio, geo = new THREE.BoxGeometry(w, h, t);
  const list = [], pos = new THREE.Vector3(), v = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qo = new THREE.Quaternion();
  let opened = null;

  // 열매 fruit의 자리에 책을 놓는다. az·el = 그 자리가 보는 쪽에서 벗어난 방위와 높이(rad), k = 그 나무에서 몇 번째 책인가, n = 그 나무의 책 수
  function attach(tree, fruit, book, az, el, k, n) {
    const R = CONFIG.rest, cover = library.cover(book), tex = new THREE.CanvasTexture(cover.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    cover.ready.then(() => { tex.needsUpdate = true; });
    const tint = new THREE.Color(book.tint), basic = o => material(new THREE.MeshBasicMaterial({ ...o, fog: false })), pages = basic({ color: CONFIG.pages });
    const mats = [pages, basic({ color: tint.clone().multiplyScalar(0.72) }), pages, pages, basic({ map: tex }), basic({ color: tint.clone().multiplyScalar(0.86) })];      // +x 쪽 묶음, -x 책등, 위, 아래, +z 앞표지, -z 뒤표지
    const mesh = new THREE.Mesh(geo, mats); mesh.visible = false; mesh.layers.set(tree.userData.layer || 0);
    fruit.add(mesh);
    const b = { tree, fruit, mesh, mats, book, k, n,
      yaw: clamp(az, -1, 1) * R.face + (rand(book.index + 7) - 0.5) * R.yaw,      // 보는 쪽을 향하되 달린 쪽으로 조금 벌어진다
      pitch: -(R.lean + el * R.tilt), roll: (rand(book.index + 1) - 0.5) * R.roll,
      rot: tree.rotation.y, sway: 0, swayV: 0,
      hover: 0, open: 0, hidden: false, arrived: false, rest: true };
    fruit.userData.book = b; list.push(b);
    return b;
  }

  function reset(b) { b.fruit.position.copy(b.fruit.userData.home); b.mesh.visible = false; b.rest = true; b.sway = b.swayV = 0; b.rot = b.tree.rotation.y; }

  // 다 나타난 책만 만질 수 있다. 열매의 보이기(userData.vis)와 크기는 장면이 정한다
  const ready = fruit => !!fruit.userData.book && fruit.userData.vis > 0.9;

  function update(dt, time, season, hoverFruit) {
    const O = CONFIG.open, N = CONFIG.nudge, S = CONFIG.sway;
    const beat = time / N.every, tick = (beat % 1) * N.every / N.span;      // 차례가 온 한 권이 살짝 들썩인다 (누를 수 있다는 신호)
    if (opened && opened.book.season !== season) close();
    for (const b of list) {
      b.open = reduce ? +(b === opened) : b.open + ((b === opened ? 1 : 0) - b.open) * Math.min(1, dt / O.tau);
      if (b.fruit.scale.x < 0.01 && b.open < 0.001) { if (!b.rest) reset(b); continue; }
      b.rest = false;
      const on = ready(b.fruit);
      b.hover += ((b.fruit === hoverFruit && on && !opened ? 1 : 0) - b.hover) * (reduce ? 1 : Math.min(1, dt / CONFIG.hover.tau));

      // 나무가 도는 빠르기 → 책이 진행 반대쪽으로 기운다. 멈추면 스프링이 되돌린다
      const rot = b.tree.rotation.y, spin = dt > 0 ? (rot - b.rot) / dt : 0; b.rot = rot;
      if (reduce) b.sway = 0;
      else { b.swayV += ((clamp(-spin * S.gain, -S.max, S.max) - b.sway) * S.stiff - b.swayV * S.damp) * dt; b.sway += b.swayV * dt; }

      // 제자리: 열매가 달린 수관 자리. 책의 크기는 열매의 크기를 따라가므로 여기서는 1이다
      pos.copy(b.fruit.userData.home); pos.y += b.hover * CONFIG.hover.lift;
      const nudge = on && Math.floor(beat) % b.n === b.k && tick < 1 && !reduce ? Math.sin(tick * Math.PI) * N.roll : 0;
      // 나무가 어느 쪽으로 돌아 있든 표지가 카메라를 향하게 한 뒤(q2), 책마다의 삐뚤어짐과 흔들림을 얹는다
      b.tree.getWorldQuaternion(q2).invert().multiply(cam.quaternion);
      euler.set(b.pitch, b.yaw + b.sway * S.yaw, b.roll + nudge + b.sway);
      q.copy(q2).multiply(qo.setFromEuler(euler));
      let scale = 1 + b.hover * CONFIG.hover.grow;

      // 꺼내기: 카메라 앞으로 와서 표지가 정면을 본다. 크기는 펼친 책의 닫힌 크기에 맞춘다
      const far = b.open > 0.001;
      if (far) {
        const s = smooth(b.open), fs = Math.max(0.05, b.fruit.scale.x), tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
        cam.getWorldDirection(v).multiplyScalar(O.dist).add(cam.position); b.tree.worldToLocal(v);
        pos.lerp(v, s);
        q.slerp(q2, s);
        scale = lerp(scale, openSize().h / innerHeight * 2 * O.dist * tan / (h * treeScale * fs), s);
        if (b === opened && b.open > O.arrive && !b.arrived) { b.arrived = true; onArrive(b); }
      }
      if (b.far !== far) { b.far = far; b.mesh.renderOrder = far ? 10 : 0; for (const m of b.mats) { m.depthTest = !far; m.transparent = far; m.needsUpdate = true; } }      // 날아오는 동안에는 잎과 발밑 땅 겹에 가리지 않게 맨 나중에 그린다
      b.fruit.position.copy(pos); b.mesh.quaternion.copy(q); b.mesh.scale.setScalar(scale);
      b.mesh.visible = !b.hidden;
    }
  }

  function open(fruit) {
    const b = fruit.userData.book;
    if (!b || opened || !ready(fruit)) return false;
    opened = b; b.arrived = false;
    return true;
  }
  function close() { if (opened) { opened.hidden = false; opened = null; } }
  // 펼친 책에 넘겨줄 출발 자리: 3D 책은 카메라 정면에 와 있으므로 화면 가운데다
  const source = b => ({ rect: () => ({ x: innerWidth / 2, y: innerHeight / 2, w: openSize().w }), hide: () => { b.hidden = true; }, show: () => { b.hidden = false; }, done: close });
  /* 펼친 채로 같은 시즌의 다른 책으로 넘겼을 때: 꺼내 온 책을 그 책으로 바꾼다.
     바꾸지 않으면 덮을 때 처음 꺼낸 책이 수관으로 돌아가서, 방금 덮은 책과 다른 책이 날아간다.
     처음 책은 어두운 막 뒤에서 제자리로 돌아가고, 넘긴 책은 날아오는 과정 없이 이미 카메라 앞에 와 있는 것으로 둔다(펼친 책이 가리고 있다) */
  function swap(book) {
    const to = list.find(b => b.book === book);
    if (!opened || !to || to === opened || to.tree !== opened.tree) return null;
    opened.hidden = false;
    opened = to; to.open = 1; to.arrived = true; to.hidden = true;
    return source(to);
  }

  return {
    attach, update, open, close, ready, swap, source,
    get busy() { return !!opened; },
    get opened() { return opened ? opened.book : null; },      // 지금 꺼내 온 책
  };
}
