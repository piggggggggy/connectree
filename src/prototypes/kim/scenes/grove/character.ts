/**
 * 시즌 나무의 성격: 시즌마다 수종, 잎 색, 잎의 양을 다르게 한다.
 *
 * 열 그루가 모두 비슷한 초록이면 어느 시즌 앞에 서 있는지 나무만 봐서는 알 수 없다.
 * 모임이 열린 계절을 따라 색을 정했다(시즌 날짜는 src/data/seasons.ts).
 *   가을·겨울에 시작한 시즌(1, 4, 7, 10): 단풍과 서리
 *   봄에 시작한 시즌(2, 5, 8): 꽃과 새잎
 *   여름에 시작한 시즌(3, 6, 9): 짙은 초록
 *
 * 나무 생성기(EZ-Tree)의 잎 그림은 모두 초록이라, 색을 곱하기만 하면 분홍이나 주홍이 탁해진다.
 * 그래서 잎 그림의 밝기만 남기고 색은 여기서 정한 두 색으로 입힌다(셰이더에서 한 번에 처리해 비용이 없다).
 * 두 색은 수관 안에서 얼룩지듯 섞여, 한 가지 색으로 칠한 것처럼 납작해 보이지 않게 한다.
 */
import * as THREE from 'three';

export interface TreeCharacter {
  /** EZ-Tree 수종 */
  species: 'Oak' | 'Ash' | 'Aspen' | 'Pine';
  /** 잎의 두 색 [색조, 채도, 밝기](0~1). 수관 안에서 서로 섞인다 */
  leaf: [number, number, number];
  glow: [number, number, number];
  /** 잎의 양과 크기 배율(1이면 생성기 기본값) */
  count: number;
  size: number;
}

export const CHARACTERS: TreeCharacter[] = [
  // 1 가을: 주홍빛 단풍이 든 참나무
  { species: 'Oak', leaf: [0.035, 0.78, 0.47], glow: [0.1, 0.9, 0.56], count: 1.7, size: 1.1 },
  // 2 봄: 벚꽃처럼 분홍으로 덮인 물푸레
  { species: 'Ash', leaf: [0.945, 0.62, 0.76], glow: [0.985, 0.8, 0.88], count: 1.9, size: 1.1 },
  // 3 여름: 잎이 가장 빽빽한 짙은 초록 참나무
  { species: 'Oak', leaf: [0.37, 0.56, 0.27], glow: [0.29, 0.58, 0.42], count: 1.9, size: 1.15 },
  // 4 가을: 금빛으로 물든 사시나무
  { species: 'Aspen', leaf: [0.125, 0.9, 0.53], glow: [0.16, 0.95, 0.64], count: 1.5, size: 1.2 },
  // 5 봄: 갓 돋은 연둣빛 새잎
  { species: 'Oak', leaf: [0.23, 0.66, 0.5], glow: [0.17, 0.78, 0.62], count: 1.6, size: 1.05 },
  // 6 여름: 청록빛 소나무
  { species: 'Pine', leaf: [0.46, 0.46, 0.26], glow: [0.4, 0.42, 0.4], count: 1.4, size: 1.12 },
  // 7 가을: 붉은 갈색으로 깊어진 물푸레
  { species: 'Ash', leaf: [0.985, 0.6, 0.34], glow: [0.055, 0.75, 0.46], count: 1.7, size: 1.12 },
  // 8 봄: 라일락빛 사시나무
  { species: 'Aspen', leaf: [0.76, 0.42, 0.64], glow: [0.83, 0.52, 0.8], count: 1.6, size: 1.2 },
  // 9 여름: 옥빛 물푸레
  { species: 'Ash', leaf: [0.47, 0.5, 0.42], glow: [0.42, 0.52, 0.6], count: 1.8, size: 1.15 },
  // 10 늦가을에서 겨울로: 서리가 앉은 은녹색 사시나무
  { species: 'Aspen', leaf: [0.33, 0.2, 0.62], glow: [0.2, 0.34, 0.78], count: 1.5, size: 1.25 },
];

/**
 * 잎 재질에 성격의 색을 입힌다.
 * EZ-Tree가 바람에 흔들리게 하려고 이미 셰이더를 고쳐 쓰고 있으므로, 그 뒤에 이어서 고친다.
 */
export function colorLeaves(material: THREE.Material, character: TreeCharacter) {
  const leaf = new THREE.Color().setHSL(...character.leaf);
  const glow = new THREE.Color().setHSL(...character.glow);
  const sway = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    sway.call(material, shader, renderer);
    shader.uniforms.uLeaf = { value: leaf };
    shader.uniforms.uGlow = { value: glow };
    // 수관 안의 자리에 따라 두 색이 얼룩지게(가까운 잎끼리는 비슷한 색)
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      `varying float vTone;
      void main() {
        vTone = 0.5 + 0.5 * sin(position.x * 0.19 + position.y * 0.23) * cos(position.z * 0.17 - position.y * 0.11);`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `uniform vec3 uLeaf;
        uniform vec3 uGlow;
        varying float vTone;
        void main() {`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // 잎 그림에서는 밝기(잎맥과 가장자리의 결)만 쓰고, 색은 시즌의 두 색으로 입힌다
        float leafLight = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(uLeaf, uGlow, smoothstep(0.25, 0.8, vTone)) * (0.62 + leafLight * 1.7);`,
      );
  };
  // 같은 셰이더 코드를 쓰는 재질끼리만 프로그램을 나눠 쓰게 한다(색은 재질마다 따로 넘긴다)
  material.customProgramCacheKey = () => 'grove-leaf-character';
  material.needsUpdate = true;
}
