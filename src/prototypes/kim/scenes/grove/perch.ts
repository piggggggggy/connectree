/**
 * v7: 시즌 나무의 가지 위에 놓이는 책.
 *
 * 나무가 다 자랄 무렵 그 시즌 책이 한 권씩 위에서 내려와 가지에 놓인다. 표지가 카메라 쪽을 본다.
 * 책을 누르면 가지에서 들려 카메라 앞으로 오고, 페이지가 펼친 책(DOM)을 연다.
 * 놓일 자리는 큰 나무 가지 형상의 꼭짓점에서 고르고, 나무가 자라는 배율을 따라 움직인다.
 *
 * v8(arrange:'row'): 책을 작게 줄이고 수관 앞면에 왼쪽부터 모임 순서대로 놓는다.
 * 가지 자리는 읽은 순서와 상관이 없고 잎에 묻혀서, 순서가 한눈에 보이도록 줄을 세운다.
 *
 * v10(arrange:'crown', display): 책은 열매처럼 수관 겉에 고르게 달렸다가, 나무 밑동 앞으로 내려와
 * 읽은 순서대로 크게 늘어선다. 나무에 달린 책은 작아서 읽을 수 없고, 띠나 상자를 따로 두면
 * 숲과 따로 논다. 그래서 같은 책이 나무에서 내려와 눈앞에 펼쳐지게 한다.
 */
import * as THREE from 'three';
import { clamp, lerp, range, smooth } from '../../../../scripts/scene';
import { bookShown } from '../../scripts/landing';
import { TAN } from './camera';
import { createCoverArt } from './covers';
import { SPACING, type Layout } from './ring';
import type { Trees } from './trees';
import type { GroveBook, GroveSeason } from './types';
import { mulberry, type Palette } from './util';

/** 책 크기 배율의 기본값. 나무에 비해 실제보다 크게 그려야 휴대폰에서 누를 수 있다 */
const BASE_SIZE = 1.7;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

interface Perched {
  mesh: THREE.Mesh;
  proxy: THREE.Mesh;
  mark: THREE.Mesh;
  season: number;
  /** 시즌 안에서 몇 번째 책인가(0부터) */
  index: number;
  count: number;
  /** 큰 나무 기준 자리(나무가 도는 만큼 이미 돌려 둔 값) */
  seat: THREE.Vector3;
  height: number;
  yaw: number;
  lean: number;
  shown: number;
  hover: number;
  open: number;
  read: boolean;
}

export function createPerches(opts: {
  scene: THREE.Scene;
  seasons: GroveSeason[];
  palette: Palette;
  layout: Layout;
  trees: Trees;
  /** 책을 만든 직후 겉모습을 손볼 기회(동화풍 윤곽선) */
  onBook?(mesh: THREE.Mesh): void;
  /** 책 크기 배율(기본 1.7) */
  size?: number;
  /** 'row': 수관 앞면에 왼쪽부터 순서대로(v8). 'crown': 수관 겉에 고르게(v10). 기본은 가지 위 서로 먼 자리 */
  arrange?: 'branch' | 'row' | 'crown';
  /** v10: 나무 밑동 앞에 크게 늘어서는 자리를 쓴다(update의 shows로 펼친 정도를 넘긴다) */
  display?: boolean;
}) {
  const { scene, seasons, palette, layout, trees } = opts;
  const SIZE = opts.size ?? BASE_SIZE;
  const row = opts.arrange === 'row' || opts.arrange === 'crown';
  const display = !!opts.display;
  // 늘어설 때 책 크기를 정하는 기준 치수(책마다 조금씩 다른 크기의 가운데 값)
  const H0 = 9.9 * SIZE;
  const W0 = 6.7 * SIZE;
  // 책을 줄여도 누르는 상자와 펼친 크기는 그대로 두려고 곱한다
  const keep = BASE_SIZE / SIZE;
  const art = createCoverArt(palette);
  const pages = new THREE.MeshStandardMaterial({ color: palette.paper.clone(), roughness: 0.95 });
  const proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const markMat = new THREE.MeshStandardMaterial({ color: palette.leaf.clone(), roughness: 0.8 });
  const loader = new THREE.TextureLoader();
  const built: (Perched[] | undefined)[] = [];
  const all: Perched[] = [];
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const rest = new THREE.Quaternion();
  const face = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const look = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const stand = new THREE.Quaternion();
  const heart = new THREE.Vector3();
  const side = new THREE.Vector3();
  const rise = new THREE.Vector3();

  /** 가지 위에서 서로 떨어진 자리 n곳. 카메라가 보는 앞쪽(+z)을 먼저 고른다 */
  function seats(i: number, n: number) {
    const tree = trees.stagesFor(i)[2];
    const pos = tree.branchesMesh.geometry.attributes.position;
    const tall = trees.largeHeight(i);
    const candidates: THREE.Vector3[] = [];
    const step = Math.max(1, Math.floor(pos.count / 1500));
    for (let k = 0; k < pos.count; k += step) {
      v.fromBufferAttribute(pos, k).applyAxisAngle(Y_AXIS, tree.rotation.y);
      const reach = Math.hypot(v.x, v.z);
      // 줄기와 가지 끝은 피한다. 뒤쪽 가지는 잎에 가려 보이지 않는다
      if (v.y < tall * 0.3 || v.y > tall * 0.72) continue;
      if (reach < tall * 0.07 || reach > tall * 0.32 || v.z < -tall * 0.04) continue;
      // 잎에 묻히지 않게 카메라 쪽으로 조금 내어 놓는다
      candidates.push(v.clone().add(new THREE.Vector3(0, 0, tall * 0.05)));
    }
    if (!candidates.length) candidates.push(new THREE.Vector3(0, tall * 0.5, tall * 0.1));
    // 가장 먼 점을 차례로 골라 책끼리 겹치지 않게 한다
    const picked = [candidates.reduce((a, b) => (b.z > a.z ? b : a))];
    while (picked.length < n) {
      let best = candidates[0];
      let far = -1;
      for (const c of candidates) {
        const d = Math.min(...picked.map((p) => p.distanceToSquared(c)));
        if (d > far) {
          far = d;
          best = c;
        }
      }
      picked.push(best);
    }
    // 낮은 가지부터 차례로 놓인다
    return picked.sort((a, b) => a.y - b.y);
  }

  /**
   * v8: 수관 앞면에 왼쪽부터 차례로 놓는 자리.
   * 수관 폭은 수종마다 크게 달라서(참나무는 넓고 사시나무·소나무는 좁다) 잎 꼭짓점으로 잰다.
   * 책마다 그 자리의 가장 앞쪽 잎보다 조금 앞에 두어 잎에 가리지 않게 한다.
   */
  function seatsRow(i: number, sizes: { thick: number; height: number; depth: number }[]) {
    const n = sizes.length;
    const tree = trees.stagesFor(i)[2];
    const tall = trees.largeHeight(i);
    const pos = tree.leavesMesh.geometry.attributes.position;
    const leaves: THREE.Vector3[] = [];
    for (let k = 0; k < pos.count; k++) leaves.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyAxisAngle(Y_AXIS, tree.rotation.y));

    // 수관 폭: 가운데 높이의 잎 x에서 양 끝 6%를 버린다(삐져나온 가지 하나에 끌려가지 않게)
    const xs = leaves.filter((p) => p.y > tall * 0.35 && p.y < tall * 0.7).map((p) => p.x).sort((a, b) => a - b);
    const lo = xs.length ? xs[Math.floor(xs.length * 0.06)] : -tall * 0.25;
    const hi = xs.length ? xs[Math.floor(xs.length * 0.94)] : tall * 0.25;
    const mid = (lo + hi) / 2;
    // 책끼리 겹치지 않을 만큼은 벌리고, 세로 화면 밖으로 나가지 않게 막는다
    const half = n > 1 ? clamp(((hi - lo) / 2) * 0.82, 4.7 * SIZE * (n - 1), 31) : 0;
    const pitch = n > 1 ? (half * 2) / (n - 1) : 20;

    const spots = sizes.map((b, k) => {
      const x = n > 1 ? mid - half + pitch * k : mid;
      // 가운데가 조금 높은 낮은 호
      const y = tall * (0.47 + 0.07 * Math.sin(n > 1 ? (Math.PI * k) / (n - 1) : Math.PI / 2));
      let front = -Infinity;
      for (const p of leaves) {
        if (Math.abs(p.x - x) > b.depth / 2 + 5 || p.y < y - 5 || p.y > y + b.height + 5) continue;
        if (p.z > front) front = p.z;
      }
      // 수관 밖으로 나간 자리는 줄기 앞에 둔다
      if (front === -Infinity) front = tall * 0.06;
      // 잎이 바람에 흔들려도 표지를 덮지 않을 만큼 띄운다
      return new THREE.Vector3(x, y, front + b.thick / 2 + 1.2);
    });
    return { spots, pitch };
  }

  /**
   * v10: 수관 겉면에 고르게 흩은 자리. 잎이 있는 곳만 고르므로 좁은 나무(사시나무, 소나무)에서도
   * 책이 허공에 뜨지 않는다. 읽은 순서는 밑동에 늘어설 때 보이므로 여기서는 왼쪽부터만 맞춘다.
   */
  function seatsCrown(i: number, sizes: { thick: number; height: number; depth: number }[]) {
    const n = sizes.length;
    const tree = trees.stagesFor(i)[2];
    const tall = trees.largeHeight(i);
    const pos = tree.leavesMesh.geometry.attributes.position;
    // 수관을 정면에서 본 칸(6×6)마다 가장 앞쪽 잎을 찾는다
    const cells = new Map<string, { x: number; y: number; z: number; count: number }>();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyAxisAngle(Y_AXIS, tree.rotation.y);
      if (v.y < tall * 0.36 || v.y > tall * 0.8) continue;
      const cx = Math.round(v.x / 6);
      const cy = Math.round(v.y / 6);
      const key = `${cx},${cy}`;
      const c = cells.get(key);
      if (!c) cells.set(key, { x: cx * 6, y: cy * 6, z: v.z, count: 1 });
      else {
        c.z = Math.max(c.z, v.z);
        c.count++;
      }
    }
    // 잎이 넉넉한 칸만(가장자리의 성긴 칸은 책이 반쯤 허공에 걸린다)
    const dense = [...cells.values()].filter((c) => c.count >= 10);
    if (dense.length < n) return seatsRow(i, sizes);
    const midX = dense.reduce((s, c) => s + c.x, 0) / dense.length;
    const picked = [dense.reduce((a, b) => (Math.hypot(b.x - midX, b.y - tall * 0.56) < Math.hypot(a.x - midX, a.y - tall * 0.56) ? b : a))];
    while (picked.length < n) {
      let best = dense[0];
      let far = -1;
      for (const c of dense) {
        const d = Math.min(...picked.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
        if (d > far) {
          far = d;
          best = c;
        }
      }
      picked.push(best);
    }
    picked.sort((a, b) => a.x - b.x);
    let pitch = 40;
    for (const a of picked) for (const b of picked) if (a !== b) pitch = Math.min(pitch, Math.hypot(a.x - b.x, a.y - b.y));
    return { spots: picked.map((c, k) => new THREE.Vector3(c.x, c.y - sizes[k].height / 2, c.z + sizes[k].thick / 2 + 1.2)), pitch };
  }

  function build(i: number) {
    const cached = built[i];
    if (cached) return cached;
    const s = seasons[i];
    const r = mulberry(900 + i);
    // 크기와 기울기를 먼저 정한다(줄 세우는 자리는 책 크기를 알아야 잡을 수 있다)
    const sizes = s.books.map(() => ({
      thick: (2.0 + r() * 0.9) * SIZE,
      height: (9.0 + r() * 1.8) * SIZE,
      depth: (6.2 + r() * 1.0) * SIZE,
      // 줄 세울 때는 표지가 거의 정면을 보게 덜 돌린다
      yaw: (r() - 0.5) * (row ? 0.2 : 0.7),
      lean: (r() - 0.5) * (row ? 0.12 : 0.3),
    }));
    const lined = opts.arrange === 'crown' ? seatsCrown(i, sizes) : row ? seatsRow(i, sizes) : null;
    const spots = lined ? lined.spots : seats(i, s.books.length);
    const list = s.books.map((b: GroveBook, k) => {
      const { thick, height, depth, yaw, lean } = sizes[k];
      const tone = art.tones[(i * 3 + k) % art.tones.length];
      const coverTex = new THREE.CanvasTexture(art.drawCover(b, tone));
      coverTex.colorSpace = THREE.SRGBColorSpace;
      const plain = new THREE.MeshStandardMaterial({ color: tone.clone(), roughness: 0.7 });
      // 상자 면 순서: +x 앞표지, -x 뒤표지, +y 윗면, -y 아랫면, +z 책등, -z 책배
      const mats = [
        // 늘어섰을 때는 해가 어디 있든 표지가 읽히게 표지 그림으로 스스로 조금 빛난다(emissiveIntensity는 update가 정한다)
        new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.6, emissive: display ? 0xffffff : 0x000000, emissiveMap: display ? coverTex : null, emissiveIntensity: 0 }),
        plain,
        pages,
        pages,
        new THREE.MeshStandardMaterial({ map: art.drawSpine(b, tone, thick, height), roughness: 0.6 }),
        pages,
      ];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, height, depth), mats);
      mesh.castShadow = true;
      mesh.visible = false;
      opts.onBook?.(mesh);

      // 손가락으로 누르기 쉽게 책보다 큰 보이지 않는 상자로 고른다
      // 줄 세운 책은 옆 책의 상자와 겹치지 않게 표지 방향 폭을 책 간격 안으로 막는다
      const reach = lined ? Math.min(depth * 1.7 * keep, lined.pitch * 0.96) : depth * 1.7 * keep;
      // 늘어선 책은 책이 커지면 상자도 같이 커진다. 옆 책과 겹치지 않게 표지 크기에 맞춘다
      const proxy = new THREE.Mesh(
        display ? new THREE.BoxGeometry(thick * 2.4, height * 1.08, depth * 1.1) : new THREE.BoxGeometry(thick * 3.2 * keep, height * 1.35 * keep, reach),
        proxyMat,
      );
      mesh.add(proxy);
      // 읽은 책에 끼우는 책갈피
      const mark = new THREE.Mesh(new THREE.BoxGeometry(thick * 0.18, height * 0.3, depth * 0.16), markMat);
      mark.position.set(0, height * 0.5, depth * 0.2);
      mark.visible = false;
      mesh.add(mark);
      scene.add(mesh);

      if (b.isbn) {
        loader.load(`/covers/${b.isbn}.jpg`, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          (mats[0] as THREE.MeshStandardMaterial).map = tex;
          if (display) (mats[0] as THREE.MeshStandardMaterial).emissiveMap = tex;
          (mats[0] as THREE.MeshStandardMaterial).needsUpdate = true;
          const avg = art.averageColor(tex.image as HTMLImageElement);
          if (avg) {
            plain.color.copy(avg);
            (mats[4] as THREE.MeshStandardMaterial).map = art.drawSpine(b, avg, thick, height);
            (mats[4] as THREE.MeshStandardMaterial).needsUpdate = true;
          }
        });
      }

      const item: Perched = {
        mesh,
        proxy,
        mark,
        season: i,
        index: k,
        count: s.books.length,
        seat: spots[k],
        height,
        yaw,
        lean,
        shown: 0,
        hover: 0,
        open: 0,
        read: false,
      };
      proxy.userData.item = item;
      all.push(item);
      return item;
    });
    built[i] = list;
    return list;
  }

  let hovered: Perched | null = null;
  // 순서 띠에서 가리킨 책. 캔버스의 마우스 움직임이 hovered를 지우므로 따로 둔다
  let pointed: Perched | null = null;
  let opened: Perched | null = null;

  return {
    /** 화면 좌표의 광선이 맞힌 책(없으면 null). 다 놓인 책만 고를 수 있다 */
    pick(raycaster: THREE.Raycaster) {
      const hit = raycaster.intersectObjects(all.filter((b) => b.shown > 0.9).map((b) => b.proxy), false)[0];
      return hit ? (hit.object.userData.item as Perched) : null;
    },
    hover(item: Perched | null) {
      hovered = item;
    },
    /** 책을 가지에서 들어 카메라 앞으로 가져온다 */
    open(item: Perched) {
      opened = item;
      item.read = true;
      return { season: item.season + 1, index: item.index };
    },
    /** v8: 순서 띠에서 가리킨 책을 살짝 든다(season은 1부터, 없으면 0) */
    point(season: number, index = 0) {
      pointed = season > 0 ? (built[season - 1]?.[index] ?? null) : null;
    },
    /** v8: 순서 띠에서 고른 책을 연다. 아직 가지에 놓이지 않았으면 false(날아올 책이 없다) */
    openAt(season: number, index: number) {
      const b = built[season - 1]?.[index];
      if (!b || b.shown < 0.9) return false;
      opened = b;
      b.read = true;
      return true;
    },
    /** 펼친 책이 다른 책으로 넘어갔거나 덮였을 때. 넘겨 본 책도 읽은 책이다 */
    close(season?: number, index?: number) {
      opened = null;
      if (season === undefined) return;
      const b = built[season - 1]?.[index ?? -1];
      if (b) b.read = true;
    },
    markRead(season: number, index: number) {
      const b = built[season - 1]?.[index];
      if (b) b.read = true;
    },
    /**
     * 매 프레임.
     * @param landing 시즌별 책이 놓인 정도(0~1)
     * @param hint 지금 보고 있는 시즌(없으면 -1). 그 시즌의 안 읽은 책이 번갈아 들썩인다
     */
    update(dt: number, elapsed: number, landing: number[], camera: THREE.Camera, hint: number, shows?: number[], aspect = 1, flock = 0) {
      // v11: 숲의 모든 책이 나무를 떠나 화면 가운데로 모여든다(그 자리에서 책 그리드가 펼쳐진다)
      if (flock > 0.001) {
        camera.updateMatrixWorld();
        camera.getWorldDirection(heart).multiplyScalar(150).add(camera.position);
        side.setFromMatrixColumn(camera.matrixWorld, 0);
        rise.setFromMatrixColumn(camera.matrixWorld, 1);
      }
      for (let i = 0; i < seasons.length; i++) {
        // 나무가 만들어진 시즌만(나무를 미리 만들지 않는다)
        if (!trees.has(i) || (landing[i] <= 0 && !built[i])) continue;
        const scale = trees.largeScale(i);
        const list = build(i);
        const unread = list.filter((b) => !b.read);
        const turn = unread.length ? unread[Math.floor(elapsed / 1.8) % unread.length] : null;
        for (const b of list) {
          const show = bookShown(landing[i], b.index, b.count);
          b.shown = show;
          b.hover += ((b === hovered || b === pointed ? 1 : 0) - b.hover) * Math.min(1, dt / 90);
          b.open += ((b === opened ? 1 : 0) - b.open) * Math.min(1, dt / 170);
          const m = b.mesh;
          m.visible = show > 0.001 && scale > 0;
          if (!m.visible) continue;

          // 가지 위 자리: 위에서 내려와 살짝 튕기며 놓인다
          const fall = 1 - show;
          const bounce = show < 1 ? Math.abs(Math.sin(show * Math.PI * 2.5)) * (1 - show) * 6 : 0;
          m.position.copy(b.seat).multiplyScalar(scale).add(layout.here[i]);
          m.position.y += b.height * 0.5 + fall * fall * 46 + bounce + b.hover * 1.6;
          // 들썩임: 지금 시즌의 안 읽은 책 한 권씩
          const nudge = i === hint && b === turn && !opened ? Math.sin(elapsed * 9) * 0.07 * smooth(range((elapsed % 1.8) / 1.8, 0, 0.25)) * smooth(1 - range((elapsed % 1.8) / 1.8, 0.45, 0.7)) : 0;
          // 줄 세운 책은 나무가 둥글게 모여도 돌리지 않는다(표지가 늘 카메라가 있는 +z를 본다)
          euler.set(0, -Math.PI / 2 + b.yaw + (row ? 0 : layout.facing[i]), b.lean + nudge + fall * 0.9);
          rest.setFromEuler(euler);
          m.scale.setScalar(lerp(0.4, 1, smooth(clamp(show * 2))) * (1 + b.hover * 0.08));
          m.quaternion.copy(rest);

          // v10 늘어서기: 수관에서 내려와 밑동 앞에 읽은 순서대로 선다
          const shown = display ? (shows?.[i] ?? 0) : 0;
          let stood = 0;
          if (shown > 0.001) {
            const n = b.count;
            const lag = n > 1 ? (0.35 * b.index) / (n - 1) : 0;
            stood = smooth(range(shown, lag, lag + 0.65));
            // 화면에서 늘 비슷한 크기로 보이게 카메라와의 거리로 배율을 정한다(가로·세로 화면, 옆 나무와의 간격 안에서)
            spot.copy(layout.here[i]);
            spot.z += 16;
            spot.y += 14;
            const d = camera.position.distanceTo(spot);
            const big = Math.min(((aspect < 1 ? 0.23 : 0.2) * 2 * d * TAN) / H0, (0.94 * 2 * d * TAN * aspect) / (n * W0 * 1.14), (SPACING * 0.8) / (n * W0 * 1.14));
            const pitch = W0 * big * 1.14;
            spot.set(layout.here[i].x + (b.index - (n - 1) / 2) * pitch, (b.height * big) / 2 + 1 + b.hover * 2.5, layout.here[i].z + 16 + (b.index % 2 ? 0 : 1.6));
            // 가는 길은 위로 살짝 휜다
            m.position.lerp(spot, stood);
            m.position.y += Math.sin(stood * Math.PI) * 9;
            // 표지가 카메라를 보고, 세워 둔 책처럼 조금 뒤로 기댄다
            euler.set(0, -Math.PI / 2 + b.yaw * 0.25, 0.1 + nudge);
            m.quaternion.slerp(stand.setFromEuler(euler), stood);
            m.scale.setScalar(lerp(m.scale.x, big * (1 + b.hover * 0.06), stood));
          }
          if (flock > 0.001) {
            // 시즌 순서대로 조금씩 늦게 떠나, 소용돌이를 그리며 가운데로 빨려 든다
            const order = (i + b.index / b.count) / seasons.length;
            const g = smooth(range(flock, order * 0.45, order * 0.45 + 0.55));
            const turn = order * 14 + g * 5;
            const wide = (1 - g) * (1 - g) * 70 + 3 * (1 - g);
            spot.copy(heart).addScaledVector(side, Math.cos(turn) * wide).addScaledVector(rise, Math.sin(turn) * wide * 0.7);
            m.position.lerp(spot, g);
            m.rotateY(g * 3);
            m.scale.multiplyScalar(lerp(1, 0.25, g * g));
            m.castShadow = g < 0.2;
          }
          if (display) {
            (m.material as THREE.MeshStandardMaterial[])[0].emissiveIntensity = Math.max(stood, smooth(b.open)) * 0.32;
            // 늘어선 큰 책의 그림자가 서로를 덮지 않게 한다
            m.castShadow = stood < 0.5;
          }

          // 펼치기: 카메라 앞으로 와서 표지가 정면을 본다
          if (b.open > 0.001) {
            const t = smooth(b.open);
            camera.getWorldDirection(v);
            v.multiplyScalar(52).add(camera.position);
            m.position.lerp(v, t);
            look.lookAt(camera.position, m.position, camera.up);
            // 앞표지(+x)가 카메라를 보게: 카메라를 보는 방향(+z)에서 90도 돌린다
            face.setFromRotationMatrix(look).multiply(q.setFromAxisAngle(Y_AXIS, -Math.PI / 2));
            m.quaternion.slerp(face, t);
            m.scale.setScalar(lerp(m.scale.x, 1.25 * keep, t));
          }
          b.mark.visible = b.read;
        }
      }
    },
  };
}

export type Perches = ReturnType<typeof createPerches>;
export type PerchedBook = NonNullable<ReturnType<Perches['pick']>>;
