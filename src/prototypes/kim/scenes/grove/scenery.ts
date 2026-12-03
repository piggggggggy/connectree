/**
 * v7: 숲을 채우는 것들. 꽃, 덤불, 돌은 시즌 자리마다 심고 나무가 자라면 둘레부터 돋는다(풀과 같은 방식).
 * 떨어지는 잎과 나비는 카메라가 보는 나무 둘레를 따라다닌다.
 * 모두 인스턴스로 그려 그리기 호출을 몇 번으로 묶고, 좁은 화면에서는 수를 줄인다.
 */
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../../../scripts/scene';
import type { Layout } from './ring';
import { mulberry, type Palette } from './util';

interface Plant {
  site: number;
  dx: number;
  dz: number;
  /** 나무에서 떨어진 거리(가까운 것부터 돋는다) */
  r: number;
  size: number;
  turn: number;
}

export function createScenery(opts: {
  scene: THREE.Scene;
  layout: Layout;
  palette: Palette;
  compact: boolean;
  /** 동화풍: 덩어리를 더 둥글고 크게 */
  round: boolean;
  material(color?: THREE.Color): THREE.Material;
  /** v10: 나무 밑동 앞에 책이 늘어선다. 그 앞을 가리는 덤불·돌·꽃을 나무 뒤로 보낸다 */
  clearFront?: boolean;
}) {
  const { scene, layout, palette, compact, round } = opts;
  const { paper, paperDeep, leaf, inkSoft } = palette;
  const N = layout.count;
  const rand = mulberry(51);
  const tmp = new THREE.Object3D();
  const color = new THREE.Color();

  function plants(perSite: number, near: number, far: number) {
    const list: Plant[] = [];
    for (let site = 0; site < N; site++) {
      for (let k = 0; k < perSite; k++) {
        const r = near + Math.sqrt(rand()) * (far - near);
        const a = rand() * Math.PI * 2;
        // 카메라와 나무 사이(앞쪽)는 비워 나무와 책을 가리지 않는다
        let dz = Math.min(Math.sin(a) * r * 0.8, 42);
        const dx = Math.cos(a) * r;
        // 책이 서는 자리와 카메라 사이에 들면 같은 거리만큼 나무 뒤쪽으로 옮긴다
        if (opts.clearFront && dz > 4 && Math.abs(dx) < 62) dz = -dz - 8;
        list.push({ site, dx, dz, r, size: 0.7 + rand() * 0.6, turn: rand() * Math.PI * 2 });
      }
    }
    return list;
  }

  function instanced(geometry: THREE.BufferGeometry, list: Plant[], tint: (p: Plant, i: number) => THREE.Color) {
    const mesh = new THREE.InstancedMesh(geometry, opts.material(), list.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    list.forEach((p, i) => mesh.setColorAt(i, tint(p, i)));
    scene.add(mesh);
    return mesh;
  }

  // 꽃: 줄기와 꽃머리. 꽃 색은 풀색의 색조를 옮겨 만든다
  const flowers = plants(compact ? 12 : 26, 14, 92);
  const petals = [paper.clone(), leaf.clone().offsetHSL(-0.27, 0.25, 0.32), leaf.clone().offsetHSL(-0.4, 0.2, 0.36), leaf.clone().offsetHSL(0.22, 0.1, 0.34)];
  const stemGeo = new THREE.CylinderGeometry(0.1, 0.14, 1, 4).translate(0, 0.5, 0);
  const headGeo = new THREE.IcosahedronGeometry(1, round ? 1 : 0).scale(1, 0.6, 1);
  const stems = instanced(stemGeo, flowers, () => color.copy(leaf).lerp(paper, 0.2).clone());
  const heads = instanced(headGeo, flowers, (_p, i) => petals[i % petals.length]);
  stems.castShadow = false;

  const bushes = plants(compact ? 3 : 5, 34, 96);
  const bushGeo = new THREE.IcosahedronGeometry(1, round ? 2 : 1).scale(1, 0.72, 1).translate(0, 0.6, 0);
  const bushMesh = instanced(bushGeo, bushes, () => color.copy(leaf).lerp(paper, rand() * 0.25).offsetHSL((rand() - 0.5) * 0.06, 0, 0).clone());

  const rocks = plants(compact ? 2 : 4, 22, 96);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0).scale(1, 0.55, 0.8).translate(0, 0.3, 0);
  const rockMesh = instanced(rockGeo, rocks, () => color.copy(paperDeep).lerp(inkSoft, 0.25 + rand() * 0.2).clone());

  /** 나무가 자란 만큼 둘레부터 돋는다 */
  function place(mesh: THREE.InstancedMesh, list: Plant[], growth: number[], base: number, lift = 0) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const k = smooth(clamp((lerp(0, 105, smooth(growth[p.site])) - p.r) / 16));
      const here = layout.here[p.site];
      const s = Math.max(0.0001, base * p.size * k * (round ? 1.3 : 1));
      tmp.position.set(here.x + p.dx, lift * s, here.z + p.dz);
      tmp.rotation.set(0, p.turn, 0);
      tmp.scale.setScalar(s);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // 떨어지는 잎: 지금 보는 나무 둘레에서 계속 내린다
  const fallen = Array.from({ length: compact ? 16 : 34 }, () => ({
    x: (rand() - 0.5) * 170,
    z: (rand() - 0.5) * 80 - 6,
    phase: rand() * 100,
    speed: 7 + rand() * 7,
    spin: 1 + rand() * 2,
  }));
  const leafMat = opts.material() as THREE.Material & { side: THREE.Side };
  leafMat.side = THREE.DoubleSide;
  const falling = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 1.3), leafMat, fallen.length);
  fallen.forEach((_f, i) => falling.setColorAt(i, color.copy(leaf).offsetHSL(-rand() * 0.14, 0.1, rand() * 0.2).clone()));
  falling.frustumCulled = false;
  scene.add(falling);

  // 나비: 날개 두 장이 접혔다 펴진다
  const wingGeo = new THREE.PlaneGeometry(2.6, 3.2).translate(1.3, 0, 0);
  const butterflies = [0, 1, 2].slice(0, compact ? 2 : 3).map((k) => {
    const mat = new THREE.MeshBasicMaterial({ color: petals[(k + 1) % petals.length].clone(), side: THREE.DoubleSide });
    const body = new THREE.Group();
    const left = new THREE.Mesh(wingGeo, mat);
    const right = new THREE.Mesh(wingGeo, mat);
    right.scale.x = -1;
    body.add(left, right);
    body.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(body);
    scene.add(holder);
    return { holder, left, right, k };
  });

  return {
    update(growth: number[]) {
      place(stems, flowers, growth, 3.4);
      place(heads, flowers, growth, 1.0, 3.4);
      place(bushMesh, bushes, growth, 8);
      place(rockMesh, rocks, growth, 4.5);
    },
    /**
     * 매 프레임 움직이는 것들.
     * @param amount 보이는 정도(항공뷰에서는 0)
     */
    animate(elapsed: number, focus: THREE.Vector3, amount: number) {
      falling.visible = amount > 0.01;
      if (falling.visible) {
        for (let i = 0; i < fallen.length; i++) {
          const f = fallen[i];
          const y = 105 - ((elapsed * f.speed + f.phase) % 105);
          tmp.position.set(focus.x + f.x + Math.sin(elapsed * 1.3 + f.phase) * 5, y, focus.z - 30 + f.z);
          tmp.rotation.set(elapsed * f.spin, f.phase, Math.sin(elapsed * f.spin + f.phase));
          // 땅에 닿기 직전에 사라진다
          tmp.scale.setScalar(Math.max(0.0001, amount * smooth(clamp(y / 12))));
          tmp.updateMatrix();
          falling.setMatrixAt(i, tmp.matrix);
        }
        falling.instanceMatrix.needsUpdate = true;
      }
      for (const b of butterflies) {
        const t = elapsed * 0.45 + b.k * 2.1;
        b.holder.visible = amount > 0.01;
        b.holder.position.set(focus.x + Math.sin(t) * 52, 16 + Math.sin(t * 1.7 + b.k) * 9 - 22, focus.z + 18 + Math.cos(t * 0.8) * 22);
        b.holder.rotation.y = Math.atan2(Math.cos(t) * 52, -Math.sin(t * 0.8) * 22 * 0.8);
        const flap = Math.sin(elapsed * 16 + b.k) * 0.9;
        b.left.rotation.y = flap;
        b.right.rotation.y = -flap;
        b.holder.scale.setScalar(Math.max(0.0001, amount));
      }
    },
  };
}

export type Scenery = ReturnType<typeof createScenery>;
