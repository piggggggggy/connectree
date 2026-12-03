/**
 * v7: 넓은 뷰의 땅. 끝에서 카메라가 올라가면 열 그루 둘레로 흙길, 물가, 풀밭이 드러난다.
 *
 *   걸어온 흙길  숲길을 따라 걷는 동안 보이고, 나무가 둥글게 모이면 옅어진다
 *   둥근 흙길    모인 열 그루를 잇는 길
 *   물가         숲 가운데 연못과 바깥으로 흘러 나가는 개울(잔물결)
 *   풀밭 얼룩    바닥 색을 군데군데 다르게
 * 바닥에 붙은 납작한 면들이라 깊이 다툼이 나지 않게 조금씩 띄우고 깊이 기록을 끈다.
 */
import * as THREE from 'three';
import { smooth } from '../../../../scripts/scene';
import { RING_R, type Layout } from './ring';
import { mulberry, type Palette } from './util';

/** 점들을 잇는 납작한 띠 */
function ribbon(points: THREE.Vector3[], width: (t: number) => number) {
  const pos: number[] = [];
  const index: number[] = [];
  const side = new THREE.Vector3();
  const dir = new THREE.Vector3();
  points.forEach((p, i) => {
    dir.copy(points[Math.min(points.length - 1, i + 1)]).sub(points[Math.max(0, i - 1)]).normalize();
    side.set(-dir.z, 0, dir.x).multiplyScalar(width(i / (points.length - 1)) / 2);
    pos.push(p.x + side.x, 0, p.z + side.z, p.x - side.x, 0, p.z - side.z);
    if (i < points.length - 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function createLand(opts: { scene: THREE.Scene; layout: Layout; palette: Palette; material(color?: THREE.Color): THREE.Material }) {
  const { scene, layout, palette } = opts;
  const { paper, paperDeep, leaf } = palette;
  const c = layout.center;
  const rand = mulberry(303);
  const soil = paperDeep.clone().offsetHSL(-0.03, 0.14, -0.2);
  const water = leaf.clone().offsetHSL(0.15, -0.12, 0.24);
  let order = 1;

  /** 바닥에 붙는 면: 살짝 띄우고, 뒤에 만든 것이 위에 그려진다 */
  function decal(geometry: THREE.BufferGeometry, color: THREE.Color, flat = true) {
    const m = opts.material(color.clone()) as THREE.Material & { opacity: number };
    m.transparent = true;
    m.side = THREE.DoubleSide;
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -order * 2;
    m.polygonOffsetUnits = -order * 2;
    const mesh = new THREE.Mesh(geometry, m);
    if (flat) mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.05 * order;
    mesh.renderOrder = order++;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesh, material: m };
  }

  // 풀밭 얼룩
  const patches = Array.from({ length: 9 }, () => {
    const a = rand() * Math.PI * 2;
    const d = 60 + rand() * 300;
    const p = decal(new THREE.CircleGeometry(70 + rand() * 90, 28), leaf.clone().lerp(paper, 0.35 + rand() * 0.35).offsetHSL((rand() - 0.5) * 0.08, 0, 0));
    p.mesh.position.x = c.x + Math.sin(a) * d;
    p.mesh.position.z = c.z + Math.cos(a) * d;
    p.mesh.scale.set(1, 0.6 + rand() * 0.5, 1);
    p.mesh.rotation.z = rand() * Math.PI;
    return p;
  });

  // 걸어온 흙길: 시즌 자리를 차례로 잇는다(조금 구불구불하게)
  const walked = new THREE.CatmullRomCurve3([
    layout.sites[0].clone().add(new THREE.Vector3(-170, 0, 30)),
    ...layout.sites.map((s) => s.clone().add(new THREE.Vector3(0, 0, 34))),
    layout.sites[layout.count - 1].clone().add(new THREE.Vector3(170, 0, 30)),
  ]);
  const path = decal(ribbon(walked.getPoints(layout.count * 14), () => 15), soil, false);

  // 둥근 흙길과, 숲 밖에서 들어오는 길
  const round = decal(new THREE.RingGeometry(RING_R - 9, RING_R + 9, 72), soil);
  round.mesh.position.x = c.x;
  round.mesh.position.z = c.z;
  const lane = new THREE.CatmullRomCurve3([
    c.clone().add(new THREE.Vector3(40, 0, 520)),
    c.clone().add(new THREE.Vector3(-30, 0, 330)),
    c.clone().add(new THREE.Vector3(26, 0, 190)),
    c.clone().add(new THREE.Vector3(0, 0, RING_R + 4)),
  ]);
  const entry = decal(ribbon(lane.getPoints(40), (t) => 22 - t * 8), soil, false);

  // 물가: 연못과 개울
  const pond = decal(new THREE.CircleGeometry(46, 40), water);
  pond.mesh.position.x = c.x;
  pond.mesh.position.z = c.z;
  pond.mesh.scale.set(1, 0.78, 1);
  const brook = new THREE.CatmullRomCurve3([
    c.clone().add(new THREE.Vector3(-30, 0, -20)),
    c.clone().add(new THREE.Vector3(-150, 0, -90)),
    c.clone().add(new THREE.Vector3(-260, 0, -40)),
    c.clone().add(new THREE.Vector3(-400, 0, -150)),
    c.clone().add(new THREE.Vector3(-620, 0, -110)),
  ]);
  const stream = decal(ribbon(brook.getPoints(60), (t) => 20 - t * 6), water, false);

  // 잔물결: 연못 가운데에서 퍼지는 고리
  const ripples = [0, 1, 2].map((k) => {
    const r = decal(new THREE.RingGeometry(0.86, 1, 40), paper);
    r.mesh.position.x = c.x + (k - 1) * 9;
    r.mesh.position.z = c.z + (k % 2 ? 6 : -5);
    return { ...r, k };
  });

  // 둥근 숲에만 있는 것들. 나무가 숲길로 돌아가면(v8 파노라마) 길 위에 남지 않게 따로 옅게 한다
  const ringOnly = [round, entry, pond, stream];

  return {
    /** 연못 반지름(풀이 물 위로 돋지 않게 장면이 쓴다) */
    pondRadius: 50,
    /**
     * @param overview 하늘로 오른 정도(0~1)
     * @param gather 나무가 둥글게 모인 정도(0~1)
     * @param ring 둥근 길과 물가를 보일 정도(0~1). v8 파노라마로 내려오면 0
     */
    update(elapsed: number, overview: number, gather: number, ring = 1) {
      const wide = smooth(overview);
      const ringed = wide * ring;
      path.material.opacity = 1 - smooth(gather);
      path.mesh.visible = path.material.opacity > 0.01;
      for (const p of patches) {
        p.material.opacity = wide;
        p.mesh.visible = wide > 0.01;
      }
      for (const p of ringOnly) {
        p.material.opacity = ringed;
        p.mesh.visible = ringed > 0.01;
      }
      for (const r of ripples) {
        const t = (elapsed * 0.22 + r.k / 3) % 1;
        r.mesh.visible = ringed > 0.01;
        r.mesh.scale.set(4 + t * 30, (4 + t * 30) * 0.78, 1);
        r.material.opacity = ringed * (1 - t) * 0.55;
      }
    },
  };
}

export type Land = ReturnType<typeof createLand>;
