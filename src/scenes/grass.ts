/**
 * 3D 프로토타입이 함께 쓰는 풀.
 *
 * 곧은 삼각형 한 장이면 송곳처럼 보여서, 잎을 휘게 만들고 뿌리는 진하게·끝은 밝게 칠한 뒤
 * 여러 장을 한 포기로 모아 심는다. 포기 안에서 잎마다 방향·길이·휨이 다르다.
 */
import * as THREE from 'three';

/** 휘어진 잎 한 장. 아래가 넓고 끝으로 갈수록 좁아지며, 앞으로 숙는다. */
export function createBladeGeometry() {
  const SEG = 5;
  const g = new THREE.PlaneGeometry(1, 1, 1, SEG);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position;
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    // 폭: 아래 0.5 → 끝 0.02 (끝을 둥글게 줄인다)
    const w = 0.5 * Math.pow(1 - y, 0.8) + 0.02;
    pos.setX(i, x * w);
    // 휨: 위로 갈수록 앞으로 숙는다
    pos.setZ(i, y * y * 0.55);
    pos.setY(i, y * (1 - y * 0.15));
    // 뿌리 쪽은 그늘처럼 어둡게, 끝은 빛을 받은 것처럼 밝게
    const shade = 0.45 + 0.75 * y;
    colors.push(shade, shade, shade);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export interface Blade {
  x: number;
  z: number;
  /** 바라보는 방향 */
  rot: number;
  /** 숙는 정도 */
  lean: number;
  /** 길이 배율 */
  h: number;
  /** 폭 배율 */
  w: number;
}

/** 한 포기(여러 장의 잎)를 cx, cz 둘레에 만든다 */
export function tuft(cx: number, cz: number, rand: () => number, out: Blade[], count = 5 + Math.floor(rand() * 5)) {
  const base = rand() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 0.9;
    out.push({
      x: cx + Math.cos(a) * r,
      z: cz + Math.sin(a) * r,
      // 포기 바깥쪽을 향해 벌어진다
      rot: base + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.8,
      lean: 0.1 + rand() * 0.45,
      h: 0.55 + rand() * 0.7,
      w: 0.7 + rand() * 0.8,
    });
  }
}

/** 풀 재질: 정점 색(뿌리→끝 명암)과 포기별 색을 곱한다 */
export function createGrassMaterial() {
  return new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
}

/** 잎 하나의 행렬을 만든다. height는 키(0이면 숨김) */
export function bladeMatrix(tmp: THREE.Object3D, b: Blade, height: number) {
  tmp.position.set(b.x, 0, b.z);
  tmp.rotation.set(0, b.rot, 0);
  tmp.rotateX(b.lean * 0.6);
  const s = Math.max(0.0001, height * b.h);
  tmp.scale.set(b.w * Math.max(0.35, Math.min(1, s / 2)), s, s * 0.9);
  tmp.updateMatrix();
  return tmp.matrix;
}
