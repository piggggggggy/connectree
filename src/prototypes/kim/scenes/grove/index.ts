/**
 * 시즌 숲길 장면.
 *
 * 스크롤하면 카메라가 숲길을 따라 다음 시즌 자리로 옮겨 가고, 그 자리에서 나무가
 * 묘목 → 어린 나무 → 큰 나무로 자란다. 끝에서는 하늘로 올라가며 시즌 나무들이 둥근 숲으로
 * 모이고, 나무(또는 번호)를 누르면 그 나무로 내려간다.
 *
 * 파일 나눔
 *   ring.ts    나무 자리(숲길 ↔ 둥근 숲)
 *   trees.ts   시즌별 3단계 나무
 *   camera.ts  카메라 자리(나무 앞, 항공뷰, 나무 위)
 *   ../grass.ts 풀
 *
 * 프로토타입 전용. three와 EZ-Tree는 개발 의존성이다.
 */
import * as THREE from 'three';
import { createLoop } from '../../../../scripts/physics';
import { pinProgress, prefersReducedMotion } from '../../../../scripts/scroll';
import { clamp, lerp, range, smooth } from '../../../../scripts/scene';
import { bladeMatrix, createBladeGeometry, createGrassMaterial, tuft } from '../grass';
import type { Blade } from '../grass';
import { landingAt } from '../../scripts/landing';
import { SHELF_FRAME, TAN, UP, blendInto, createViews, type View } from './camera';
import { createLand } from './land';
import { createTale } from './look';
import { createMood } from './mood';
import type { Perches } from './perch';
import { SPACING, RING_R, createLayout } from './ring';
import { createScenery } from './scenery';
import { createTrees } from './trees';
import type { GroveOptions } from './types';
import { mulberry, readPalette } from './util';

export type { GroveBook, GroveOptions, GroveSeason } from './types';
export type { Frame } from './camera';

export function mountSeasonGrove(opts: GroveOptions) {
  const { root, canvas, seasons, onProgress, onHoverTree, onDive, onMarkers, onPick, onStroll, onTreePick } = opts;
  // v8: 끝에서 눈높이 숲길로 내려와 좌우로 둘러본다. 꺼져 있으면 아래의 walk 값이 늘 0이라 전과 똑같이 돈다
  const strollOn = !!opts.stroll;
  const showcase = opts.showcase ?? 'perch';
  const frame = opts.frame ?? SHELF_FRAME;
  // 'external': 페이지가 보통 스크롤로 흐르고, 진행률만 밖에서 받는다(고정하지 않는다)
  const external = opts.drive === 'external';
  const N = seasons.length;
  const reduced = prefersReducedMotion();
  const compact = Math.min(window.innerWidth, window.innerHeight) < 640;
  const palette = readPalette();
  const { paper, paperDeep, leaf } = palette;
  // v7: 풍성한 숲(소품, 시즌 분위기, 넓은 뷰)과 동화풍 표현
  const rich = !!opts.rich;
  const tale = opts.look === 'tale' ? createTale(palette) : null;
  const mood = rich ? createMood(palette, tale?.moodStrength ?? 1) : null;
  const material = (color?: THREE.Color) => (tale ? tale.toon(color ?? new THREE.Color(1, 1, 1)) : new THREE.MeshLambertMaterial({ color }));

  // ── 렌더러와 장면 ──
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // 휴대폰은 화면 배율을 1.5배까지만(그림 품질 차이는 작고 GPU 부담은 크게 준다)
  renderer.setPixelRatio(Math.min(compact ? 1.5 : 2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = paper.clone();
  scene.fog = new THREE.Fog(paper.clone(), 220, 620);
  // 넓은 뷰는 세로 화면에서 아주 높이 올라간다
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, rich ? 8000 : 2000);

  const hemi = new THREE.HemisphereLight(paper.clone(), paperDeep.clone().lerp(leaf, 0.3), 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.castShadow = true;
  // 휴대폰은 그림자 지도를 작게(부드러운 그림자라 차이가 작다)
  sun.shadow.mapSize.set(compact ? 512 : 2048, compact ? 512 : 2048);
  Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, far: 500 });
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(SPACING * (N + 30), 6000),
    new THREE.MeshLambertMaterial({ color: tale ? tale.ground.clone() : paperDeep.clone().lerp(leaf, 0.12) }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.x = SPACING * (N - 1) * 0.5;
  ground.receiveShadow = true;
  scene.add(ground);
  const groundColor = (ground.material as THREE.MeshLambertMaterial).color.clone().multiplyScalar(0.92);

  const layout = createLayout(N);
  const trees = createTrees(
    scene,
    layout,
    (i, tree, stage) => {
      if (stage > 0) mood?.tintTree(i, tree);
      tale?.tree(i, tree, stage);
    },
    { seasonal: opts.canopy === 'seasonal', compact },
  );
  const scenery = rich ? createScenery({ scene, layout, palette, compact, round: !!tale, material, clearFront: !!opts.perch?.display }) : null;
  const land = rich ? createLand({ scene, layout, palette, material }) : null;

  // ── 풀: 시즌 자리마다 포기로 심고, 그 나무가 자라면 둘레부터 돋아난다 ──
  const rand = mulberry(11);
  const blades: (Blade & { site: number; r: number; tone: number; dx: number; dz: number })[] = [];
  const TUFTS_PER_SITE = compact ? 120 : 420;
  for (let site = 0; site < N; site++) {
    for (let t = 0; t < TUFTS_PER_SITE; t++) {
      const r = Math.sqrt(rand()) * 95 + 4;
      const a = rand() * Math.PI * 2;
      const tone = rand();
      const start = blades.length;
      // 시즌 자리 기준 상대 위치(나무가 둥근 숲으로 옮겨 가면 풀도 따라간다)
      tuft(Math.cos(a) * r, Math.sin(a) * r * 0.8, rand, blades as Blade[]);
      for (let k = start; k < blades.length; k++) Object.assign(blades[k], { site, r, tone, dx: blades[k].x, dz: blades[k].z });
    }
  }
  const grass = new THREE.InstancedMesh(createBladeGeometry(), createGrassMaterial(), blades.length);
  grass.receiveShadow = true;
  const color = new THREE.Color();
  blades.forEach((b, i) => {
    color.copy(leaf).lerp(paper, 0.1 + b.tone * 0.3).lerp(paperDeep, rand() * 0.25);
    grass.setColorAt(i, color);
  });
  scene.add(grass);
  const tmp = new THREE.Object3D();
  function updateGrass(growth: number[]) {
    for (let i = 0; i < blades.length; i++) {
      const b = blades[i];
      const g = growth[b.site];
      let k = clamp((lerp(0, 100, smooth(g)) - b.r) / 14);
      b.x = layout.here[b.site].x + b.dx;
      b.z = layout.here[b.site].z + b.dz;
      // 나무가 둥글게 모이면 가운데는 물가다. 물 위로 풀이 돋지 않게 한다
      if (land && layout.gather > 0 && Math.hypot(b.x - layout.center.x, b.z - layout.center.z) < land.pondRadius) k *= 1 - layout.gather;
      grass.setMatrixAt(i, bladeMatrix(tmp, b, lerp(2.2, 5, g) * k));
    }
    grass.instanceMatrix.needsUpdate = true;
  }

  // ── v7 가지 위의 책(필요할 때만 불러온다) ──
  let perches: Perches | null = null;
  if (showcase === 'perch') {
    import('./perch').then(({ createPerches }) => {
      perches = createPerches({ scene, seasons, palette, layout, trees, onBook: tale?.book, size: opts.perch?.size, arrange: opts.perch?.arrange, display: opts.perch?.display });
    });
  }

  // ── 고르기: 광선 ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function aim(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster;
  }

  // 항공뷰에서 시즌 나무를 누를 수 있게 보이지 않는 구를 수관 자리에 둔다
  const proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const proxies = layout.sites.map((_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(42, 12, 8), proxyMat);
    m.userData.season = i;
    scene.add(m);
    return m;
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(46, 52, 64),
    new THREE.MeshBasicMaterial({ color: leaf.clone(), transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);

  // 둘레 숲: 항공뷰로 오를 때 차오른다. 시즌 나무(큰 나무)를 복제해 형상을 공유한다
  // home: 둥근 숲 둘레의 제자리. away: 파노라마에서 숲길 뒤로 물러난 자리(길 위나 카메라 앞에 서는 나무만)
  const fillers: { tree: THREE.Object3D; at: number; home: THREE.Vector3; moves: boolean; away: THREE.Vector3 | null }[] = [];
  function buildFillers() {
    if (fillers.length) return;
    const r = mulberry(77);
    let tries = 0;
    const count = compact ? 50 : 90;
    while (fillers.length < count && tries < 4000) {
      tries++;
      const a = r() * Math.PI * 2;
      const d = RING_R + 78 + Math.sqrt(r()) * 340;
      const x = layout.center.x + Math.sin(a) * d;
      const z = layout.center.z - Math.cos(a) * d;
      if (fillers.some((f) => Math.hypot(f.tree.position.x - x, f.tree.position.z - z) < 44)) continue;
      const t = trees.stagesFor(Math.floor(r() * N))[2].clone();
      t.position.set(x, 0, z);
      t.rotation.y = r() * Math.PI * 2;
      t.userData.size = 0.8 + r() * 0.45;
      t.scale.setScalar(0.0001);
      t.visible = false;
      scene.add(t);
      fillers.push({ tree: t, at: r() * 0.5, home: new THREE.Vector3(x, 0, z), moves: false, away: null });
    }
    if (!strollOn) return;
    // 숲길에 한 줄로 서면 둘레 나무의 절반쯤이 길 위나 카메라 앞에 선다. 그런 나무는 길 뒤쪽에 새 자리를 준다
    // 시즌 나무 바로 뒤에 서면 한 줄로 선 나무와 헷갈린다. 안개에 옅어질 만큼 뒤로 물린다
    const taken = fillers.filter((f) => f.home.z <= -170).map((f) => f.home);
    for (const f of fillers) {
      if (f.home.z <= -170) continue;
      f.moves = true;
      for (let k = 0; k < 60 && !f.away; k++) {
        const spot = new THREE.Vector3(-260 + r() * (SPACING * (N - 1) + 520), 0, -190 - r() * 300);
        if (taken.every((p) => Math.hypot(p.x - spot.x, p.z - spot.z) >= 44)) f.away = spot;
      }
      if (f.away) taken.push(f.away);
    }
  }

  let overview = 0;
  let hoverTree = -1;
  let dive: { i: number; t: number; dir: 1 | -1; target: number } | null = null;
  // v8 숲길 파노라마: walk는 내려온 정도(0 항공뷰 ~ 1 숲길), sx는 숲길 위 카메라 자리(시즌 단위)
  let walkTarget = 0;
  let walkK = 0;
  const sx = { x: 0, to: 0, held: false };
  let strolled = 0;
  const canPickTree = () => overview > 0.95 && !dive && walkK < 0.05 && flockTarget < 0.02;
  // 내려오는 동안에는 책을 고르지 않는다(카메라가 움직이는 중이라 엉뚱한 책이 눌린다)
  const canPickBook = () => walkK <= 0.05 || walkK >= 0.9;
  /** 화면에서 시즌 한 칸이 몇 px인가. 끌 때 손가락과 나무가 같이 움직이게 한다 */
  const pxPerSeason = () => (SPACING * (canvas.clientHeight || 1)) / (2 * TAN * views.walkDist());

  function pickTree(x: number, y: number) {
    const hit = aim(x, y).intersectObjects(proxies, false)[0];
    return hit ? (hit.object.userData.season as number) : -1;
  }

  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      if (canPickTree()) {
        const t = pickTree(e.clientX, e.clientY);
        if (t !== hoverTree) {
          hoverTree = t;
          onHoverTree?.(t + 1);
        }
        canvas.style.cursor = t >= 0 ? 'pointer' : '';
        return;
      }
      if (perches) {
        const book = canPickBook() ? perches.pick(aim(e.clientX, e.clientY)) : null;
        perches.hover(book);
        if (!pan?.active) canvas.style.cursor = book ? 'pointer' : '';
        return;
      }
      canvas.style.cursor = '';
    },
    { passive: true },
  );
  canvas.addEventListener('pointerleave', () => {
    perches?.hover(null);
    if (hoverTree >= 0) {
      hoverTree = -1;
      onHoverTree?.(0);
    }
  });

  // 누른 자리와 뗀 자리가 거의 같을 때만 "누름"(터치로 스크롤할 때는 열리지 않게)
  let down: { x: number; y: number } | null = null;

  // ── v8: 숲길을 좌우로 끌기 ──
  // 캔버스는 touch-action: pan-y 라서 세로로 시작한 쓸기는 브라우저가 페이지를 스크롤하고 pointercancel을 보낸다.
  // 가로로 시작한 쓸기만 여기로 온다. 그래서 기본 동작을 막을 필요가 없다(모두 passive).
  let pan: { id: number; x0: number; y0: number; from: number; active: boolean; at: number; v: number } | null = null;
  function endPan() {
    if (!pan) return;
    if (pan.active) {
      const moved = sx.x - pan.from;
      // 놓을 때의 빠르기만큼 더 가서 가장 가까운 나무 앞에 선다. 조금이라도 끌었으면 한 그루는 넘어간다
      let to = Math.round(sx.x + clamp(pan.v * 0.22, -1.2, 1.2));
      if (Math.abs(moved) > 0.12 && to === Math.round(pan.from)) to += Math.sign(moved);
      // v10: 놓은 빠르기만큼 미끄러져 간다. 가로 화면은 나무 사이 어디에나 멈추고, 세로 화면은 한 그루 앞에 선다
      if (displayOn) {
        const glide = sx.x + clamp(pan.v * 0.34, -3, 3);
        to = aspect < 1 ? Math.round(glide) : glide;
        if (aspect < 1 && Math.abs(moved) > 0.12 && to === Math.round(pan.from)) to += Math.sign(moved);
      }
      sx.to = clamp(to, 0, N - 1);
      sx.held = false;
      canvas.style.cursor = '';
    }
    pan = null;
  }
  if (strollOn) {
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!pan || e.pointerId !== pan.id) return;
        const dx = e.clientX - pan.x0;
        const dy = e.clientY - pan.y0;
        if (!pan.active) {
          // 가로가 더 큰 움직임일 때 끌기로 본다. 누름 판정(8px)과 같은 문턱이라 끌면 책이 열리지 않는다
          if (!(Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy)) && Math.hypot(dx, dy) <= 24) return;
          pan.active = true;
          pan.x0 = e.clientX;
          pan.from = sx.x;
          pan.at = performance.now();
          sx.held = true;
          // 마우스는 캔버스 밖으로 나가도 끌기가 이어지게 잡아 둔다(터치는 브라우저가 이미 잡고 있다)
          if (e.pointerType !== 'touch') canvas.setPointerCapture(e.pointerId);
          canvas.style.cursor = 'grabbing';
          return;
        }
        const now = performance.now();
        const next = clamp(pan.from - (e.clientX - pan.x0) / pxPerSeason(), -0.2, N - 0.8);
        const v = ((next - sx.x) / Math.max(1, now - pan.at)) * 1000;
        pan.v += (v - pan.v) * 0.4;
        pan.at = now;
        sx.x = next;
      },
      { passive: true },
    );
    canvas.addEventListener('lostpointercapture', endPan);
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      down = { x: e.clientX, y: e.clientY };
      if (strollOn && walkK > 0.9 && e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0)) {
        pan = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: sx.x, active: false, at: 0, v: 0 };
      }
    },
    { passive: true },
  );
  canvas.addEventListener('pointercancel', () => {
    down = null;
    endPan();
  });
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const dragged = !!pan?.active;
      endPan();
      if (!down || dragged || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
      if (canPickTree()) {
        const t = pickTree(e.clientX, e.clientY);
        // v8은 나무로 내려가지 않는다. 페이지가 그 시즌의 숲길로 데려간다
        if (t >= 0 && strollOn) onTreePick?.(t + 1);
        else if (t >= 0) diveInto(t);
        return;
      }
      if (perches) {
        if (!canPickBook()) return;
        const picked = perches.pick(aim(e.clientX, e.clientY));
        if (picked) {
          const { season, index } = perches.open(picked);
          onPick?.(season, index);
        }
        return;
      }
    },
    { passive: true },
  );

  // ── 크기 ──
  let aspect = 1;
  function resize() {
    const w = canvas.clientWidth || root.clientWidth;
    const h = canvas.clientHeight || root.clientHeight;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const views = createViews(layout, frame, () => aspect, rich);

  // ── 스크롤 → 시즌 ──
  const END = 1.2; // 마지막 항공뷰 구간(시즌 단위)
  let target = reduced && !external ? 1 : 0;
  let p = target;
  if (!reduced && !external) pinProgress(root, N * 1.6 + 2, (v) => (target = v));
  // 장면이 손가락을 따라오는 시간. 길면 떠다니는 느낌이 나고, 0이면 휠 한 칸마다 튄다
  const lag = external ? 70 : 90;
  // 카메라가 옮겨 가는 동안에도 싹이 보이도록 일찍 자라기 시작한다
  const growFrom = external ? 0.1 : 0.2;

  function diveInto(i: number) {
    dive = { i, t: 0, dir: 1, target };
    hoverTree = -1;
    onHoverTree?.(0);
    onDive?.(i + 1);
  }
  function climbOut() {
    if (!dive || dive.dir === -1) return;
    dive.dir = -1;
    onDive?.(0);
  }

  const growth = new Array(N).fill(0);
  // 가지 위의 책이 놓인 정도. 나무가 먼저 자라고(구간의 60%까지) 그 뒤에 책이 내려온다
  const landing = new Array(N).fill(0);
  // v10: 책이 밑동 앞에 늘어선 정도. 늘어설 시간을 벌려고 책이 조금 일찍 놓인다
  const displayOn = !!opts.perch?.display;
  const shows = new Array(N).fill(0);
  // v11: 책이 나무를 떠나 가운데로 모인 정도(0~1). 페이지가 setFlock으로 넘긴다
  let flockTarget = 0;
  let flock = 0;
  const perched = showcase === 'perch';
  const skyNow = paper.clone();
  const cam: View = { pos: new THREE.Vector3(), focus: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  let elapsed = 0;
  let reported = '';
  let markerKey = '';
  let grassKey = '';
  let paused = false;
  let shadowReach = 140;
  let wheelFrom = 0;
  let wheelSum = 0;
  let wheelTimer = 0;
  const moodSky = new THREE.Color();
  const moodSun = new THREE.Color();
  const moodDir = new THREE.Vector3();

  createLoop(root, (dt) => {
    // 책 대화상자가 열려 있는 동안은 그리지 않는다(가려져 있으므로)
    if (paused) return;
    elapsed += dt / 1000;
    p += (target - p) * Math.min(1, dt / lag);
    const u = p * (N + END);

    flock = reduced ? flockTarget : flock + (flockTarget - flock) * Math.min(1, dt / lag);
    if (flockTarget === 0 && flock < 0.0005) flock = 0;
    // 숲길로 내려온 정도와 숲길 위의 자리. 꺼져 있거나 항공뷰에 있으면 정확히 0이다
    walkK = reduced ? walkTarget : walkK + (walkTarget - walkK) * Math.min(1, dt / lag);
    if (walkTarget === 0 && walkK < 0.0005) walkK = 0;
    if (!sx.held) {
      sx.x += (sx.to - sx.x) * Math.min(1, dt / (displayOn ? 280 : 160));
      if (reduced || Math.abs(sx.to - sx.x) < 0.0005) sx.x = sx.to;
    }
    const walked = smooth(walkK);
    // 내려오는 앞쪽 절반 동안 둥근 숲이 풀려 숲길로 돌아간다
    const stay = 1 - smooth(range(walkK, 0, 0.6));
    const near = Math.round(clamp(sx.x, 0, N - 1));

    for (let i = 0; i < N; i++) {
      growth[i] = range(u - i, growFrom, perched ? 0.6 : 0.95);
      landing[i] = displayOn ? range(u - i, 0.44, 0.68) : landingAt(u - i);
    }

    const seg = Math.min(N - 1, Math.floor(u));
    const local = u - seg;
    overview = u < N ? 0 : smooth(range(u - N, 0, END * 0.85));
    // 하늘로 오르는 동안 시즌 나무들이 둥근 숲으로 모인다(내려가 있는 동안은 그대로)
    if (!dive) layout.setGather(smooth(range(overview, 0.1, 0.75)) * stay);
    if (strollOn && hoverTree >= 0 && !canPickTree()) {
      // 항공뷰를 떠나면 나무에 올려 둔 표시와 말풍선을 지운다
      hoverTree = -1;
      onHoverTree?.(0);
      canvas.style.cursor = '';
    }
    for (let i = 0; i < N; i++) proxies[i].position.copy(layout.here[i]).add(new THREE.Vector3(0, 45, 0));

    const air = views.aerial();
    if (u < N) {
      const from = views.stop(Math.max(0, seg - 1));
      const to = views.stop(seg);
      blendInto(cam, from, to, seg === 0 ? 1 : smooth(range(local, 0, 0.32)));
      // 자라는 동안 천천히 다가간다
      cam.pos.lerp(to.focus, 0.08 * smooth(range(local, 0.3, 1)));
    } else {
      // 마지막 나무 앞에서 솟은 뒤, 숲 가운데 위로 옮겨 가며 고개를 숙인다
      const last = views.stop(N - 1);
      const rise: View = { pos: last.pos.clone().add(new THREE.Vector3(0, air.alt * 0.35, 0)), focus: last.focus, up: UP };
      if (overview < 0.4) blendInto(cam, last, rise, smooth(overview / 0.4));
      else blendInto(cam, rise, air, smooth((overview - 0.4) / 0.6));
    }

    // 나무로 내려가기: 항공뷰 → 나무 위 → 땅 높이의 나무 앞. 스크롤을 움직이면 숲으로 돌아온다
    if (dive) {
      if (dive.dir === 1 && Math.abs(target - dive.target) > 0.004) climbOut();
      dive.t = clamp(dive.t + (dive.dir * dt) / 2200);
      const t = dive.t;
      if (t < 0.45) blendInto(cam, air, views.above(dive.i), smooth(t / 0.45));
      else blendInto(cam, views.above(dive.i), views.stop(dive.i), smooth((t - 0.45) / 0.55));
      if (dive.dir === -1 && t <= 0) dive = null;
    }

    // v8: 항공뷰에서 눈높이 숲길로 내려온다
    const walkDist = walkK > 0 ? views.walkDist() : 0;
    if (walkK > 0) blendInto(cam, cam, views.walk(sx.x), walked);

    camera.position.copy(cam.pos);
    camera.up.copy(cam.up);
    camera.lookAt(cam.focus);
    if (mood) {
      // 시즌마다 해의 자리와 빛, 하늘색이 달라진다
      // mood.at은 같은 객체를 돌려준다. 두 번 부르기 전에 옮겨 둔다
      const m = mood.at(Math.min(u, N - 1));
      moodSky.copy(m.sky);
      moodSun.copy(m.sun);
      moodDir.copy(m.dir);
      if (walkK > 0) {
        // 숲길에서는 지금 앞에 선 시즌의 빛으로
        const here = mood.at(clamp(sx.x, 0, N - 1));
        moodSky.lerp(here.sky, walked);
        moodSun.lerp(here.sun, walked);
        moodDir.lerp(here.dir, walked).normalize();
      }
      // 숲길에서는 양옆 나무까지 그림자가 닿게 해를 더 멀리 둔다
      sun.position.copy(cam.focus).addScaledVector(moodDir, 165 + 150 * walkK);
      sun.color.copy(moodSun);
      hemi.color.copy(moodSky);
      skyNow.copy(moodSky);
    } else {
      sun.position.copy(cam.focus).add(new THREE.Vector3(-70, 130, 60));
    }
    sun.target.position.copy(cam.focus);
    if (strollOn) {
      // 가로 화면의 숲길은 세 그루가 한 화면에 든다. 그림자 범위를 그만큼 넓힌다(값이 바뀔 때만 다시 계산)
      const reach = aspect > 1 ? Math.round(lerp(140, clamp(TAN * aspect * walkDist + 60, 140, 260), walkK)) : 140;
      if (reach !== shadowReach) {
        shadowReach = reach;
        Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 500 + (reach - 140) * 2.1 });
        sun.shadow.camera.updateProjectionMatrix();
      }
    }

    // 높이 오를수록 안개를 밀어 숲 전체를 보이게 하고, 하늘을 땅색으로 물들여 지평선 띠를 없앤다
    const fog = scene.fog as THREE.Fog;
    const airK = (dive ? overview * (1 - smooth(clamp(dive.t / 0.6))) : overview) * (1 - walked);
    (scene.background as THREE.Color).copy(skyNow).lerp(groundColor, airK);
    fog.color.copy(scene.background as THREE.Color);
    // 숲길에서는 걸을 때보다 멀리서 본다. 그만큼 안개를 밀어 가운데 나무가 뿌옇지 않게 한다
    const haze = walkK * Math.max(0, walkDist - 180);
    fog.near = lerp(220, air.alt, airK) + haze;
    fog.far = lerp(620, air.alt * 1.9, airK) + haze;

    // 나무: 지금 시즌과 다음 시즌 것까지만 미리 만든다
    const nearest = Math.min(N - 1, Math.round(u));
    for (let i = 0; i < N; i++) {
      if (i > nearest + 1 && !trees.has(i)) continue;
      trees.update(i, growth[i], elapsed);
    }

    if (overview > 0) buildFillers();
    for (const f of fillers) {
      let g = smooth(range(overview, f.at * 0.6, f.at * 0.6 + 0.4));
      if (f.moves) {
        // 길을 막는 나무: 내려오는 동안 줄어들었다가 숲길 뒤쪽 자리에서 다시 자란다
        const back = walkK > 0.5 && f.away;
        g *= back ? smooth(range(walkK, 0.55, 0.95)) : 1 - smooth(range(walkK, 0.1, 0.45));
        f.tree.position.copy(back ? f.away! : f.home);
      }
      f.tree.visible = g > 0.001;
      f.tree.scale.setScalar(Math.max(0.0001, g * (f.tree.userData.size as number)));
    }

    const ringOn = canPickTree() && hoverTree >= 0;
    if (hoverTree >= 0) ring.position.set(layout.here[hoverTree].x, 0.3, layout.here[hoverTree].z);
    const rm = ring.material as THREE.MeshBasicMaterial;
    rm.opacity += ((ringOn ? 0.55 : 0) - rm.opacity) * Math.min(1, dt / 120);

    if (displayOn) {
      // 걷는 동안에는 그 시즌 구간의 끝에서 늘어서고, 하늘로 오르면 나무로 돌아간다. 숲길에서는 열 그루 모두 늘어선다
      const fold = 1 - smooth(range(overview, 0, 0.25));
      const lined = smooth(range(walkK, 0.7, 1));
      for (let i = 0; i < N; i++) shows[i] = Math.max(range(u - i, 0.72, 0.9) * fold, lined);
    }
    perches?.update(dt, elapsed, landing, camera, dive ? dive.i : walkK > 0.5 ? near : u < N ? seg : -1, displayOn ? shows : undefined, aspect, flock);
    scenery?.animate(elapsed, cam.focus, 1 - airK);
    land?.update(elapsed, overview, layout.gather, stay);

    const key = growth.map((g) => g.toFixed(2)).join() + layout.gather.toFixed(3);
    if (key !== grassKey) {
      updateGrass(growth);
      scenery?.update(growth);
      grassKey = key;
    }

    // 바깥에 알리기: 내려간 나무 > 걷는 중인 시즌 > 항공뷰(0)
    const season = dive && dive.t > 0.5 ? dive.i + 1 : walkK > 0.5 ? near + 1 : u < N ? seg + 1 : 0;
    const strolling = walkK > 0.5 ? near + 1 : 0;
    if (strollOn && strolling !== strolled) {
      strolled = strolling;
      onStroll?.(strolling);
    }
    const grown = season > 0 ? growth[season - 1] : 1;
    const msg = `${season}:${grown.toFixed(2)}`;
    if (msg !== reported) {
      reported = msg;
      onProgress?.(season, grown);
    }

    if (canPickTree()) {
      const rect = canvas.getBoundingClientRect();
      const v = new THREE.Vector3();
      const pts = layout.here.map((site) => {
        v.copy(site).add(new THREE.Vector3(0, 100, 0)).project(camera);
        return { x: Math.round(((v.x + 1) / 2) * rect.width), y: Math.round(((1 - v.y) / 2) * rect.height) };
      });
      const k = pts.map((q) => `${q.x},${q.y}`).join();
      if (k !== markerKey) {
        markerKey = k;
        onMarkers?.(pts);
      }
    } else if (markerKey) {
      markerKey = '';
      onMarkers?.(null);
    }

    renderer.render(scene, camera);
  });

  return {
    /** 진행률 한 단위 = 시즌 하나. 0 ~ span */
    span: N + END,
    /** drive:'external'에서 페이지가 진행률(0~1)을 넘긴다 */
    setProgress(v: number) {
      target = clamp(v);
      if (reduced) p = target;
    },
    /** v7: 펼친 책을 덮으면 책을 가지로 돌려보낸다. 마지막으로 본 책도 읽은 책으로 표시한다 */
    closeBook(season?: number, index?: number) {
      perches?.close(season, index);
    },
    /** 항공뷰에서 시즌 나무로 내려가기(번호·키보드) */
    diveInto(season: number) {
      if (overview > 0.95) diveInto(season - 1);
    },
    climbOut,
    /** v11: 숲의 책이 화면 가운데로 모인 정도(0~1). 페이지가 스크롤 위치로 넘긴다 */
    setFlock(v: number) {
      flockTarget = clamp(v);
    },
    /** v8: 숲길로 내려온 정도(0 항공뷰 ~ 1 숲길). 페이지가 스크롤 위치로 넘긴다 */
    setWalk(v: number) {
      walkTarget = strollOn ? clamp(v) : 0;
    },
    /** v8: 숲길에서 시즌(1부터) 나무 앞으로 간다. 아직 내려오기 전이면 그 나무 앞으로 바로 내려오게 자리를 옮겨 둔다 */
    strollTo(season: number) {
      sx.to = clamp(Math.round(season) - 1, 0, N - 1);
      sx.held = false;
      if (reduced || walkK < 0.05) sx.x = sx.to;
    },
    /** v8: 옆 나무로(d = -1 왼쪽, 1 오른쪽) */
    strollBy(d: number) {
      this.strollTo(sx.to + 1 + d);
    },
    /** v8: 가로 휠·트랙패드로 민 만큼(px) 옮긴다. 손을 떼면 가장 가까운 나무 앞에 선다 */
    panBy(px: number) {
      if (walkK < 0.9) return;
      if (!sx.held) {
        wheelFrom = sx.x;
        wheelSum = 0;
      }
      sx.held = true;
      wheelSum += px;
      sx.x = clamp(sx.x + px / pxPerSeason(), -0.2, N - 0.8);
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        // 휠 한 칸처럼 짧게 밀어도 한 그루는 넘어간다
        let to = Math.round(sx.x);
        if (Math.abs(wheelSum) > 30 && to === Math.round(wheelFrom)) to += Math.sign(wheelSum);
        // v10 가로 화면: 민 자리에 그대로 멈춘다
        if (displayOn && aspect >= 1) to = sx.x;
        sx.to = clamp(to, 0, N - 1);
        sx.held = false;
      }, 140);
    },
    /** v8: 순서 띠에서 가리킨 책을 나무 위에서 살짝 든다(season 0이면 내려놓는다) */
    hoverBook(season: number, index = 0) {
      perches?.point(season, index);
    },
    /** v8: 순서 띠에서 고른 책을 가지에서 들어 온다. 아직 놓이지 않은 책이면 false */
    openBook(season: number, index: number) {
      return perches?.openAt(season, index) ?? false;
    },
    /** 화면을 가리는 대화상자가 열려 있는 동안 렌더를 멈춘다 */
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
  };
}
