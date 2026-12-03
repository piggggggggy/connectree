/**
 * v7-B 동화풍: 같은 장면을 그림책처럼 보이게 한다.
 *
 * 줄기와 책은 단계진 명암(만화 명암)으로 칠하고 먹색 윤곽선을 두른다. 윤곽선은 겉면을 뒤집어
 * 조금 부풀려 그리는 방식이라 화면 전체 후처리가 필요 없다(휴대폰에서도 가볍다).
 * 잎은 바람에 흔들리는 원래 재질을 두고, 그늘을 옅게 해 납작한 색면처럼 보이게 한다.
 * 종이 결과 가장자리 어둠은 캔버스 위의 CSS 층이 맡는다.
 */
import * as THREE from 'three';
import type { Tree } from '@dgreenheck/ez-tree';
import type { Palette } from './util';

export function createTale(palette: Palette) {
  const { paper, paperDeep, leaf, ink } = palette;

  // 명암을 세 단계로 끊는 띠
  const steps = new Uint8Array([110, 110, 110, 255, 185, 185, 185, 255, 255, 255, 255, 255]);
  const gradient = new THREE.DataTexture(steps, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;

  const toon = (color: THREE.Color) => new THREE.MeshToonMaterial({ color, gradientMap: gradient });
  const bark = paperDeep.clone().lerp(ink, 0.5).offsetHSL(0.02, 0.22, 0.04);

  // 겉면을 법선 방향으로 부풀려 뒷면만 그린다
  const outline = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uInk: { value: ink.clone() }, uThick: { value: 0.55 } },
    vertexShader: /* glsl */ `
      uniform float uThick;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uThick, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main() {
        gl_FragColor = vec4(uInk, 1.0);
      }`,
  });

  function outlined(mesh: THREE.Mesh) {
    const hull = new THREE.Mesh(mesh.geometry, outline);
    hull.raycast = () => {};
    mesh.add(hull);
  }

  return {
    toon,
    /** 풀밭: 종이색 바닥 대신 연한 풀색 */
    ground: leaf.clone().lerp(paper, 0.6).offsetHSL(-0.03, 0.12, 0.04),
    /** 하늘을 물들이는 정도(시즌 분위기를 더 진하게) */
    moodStrength: 1.5,
    tree(_season: number, tree: Tree, stage: number) {
      tree.branchesMesh.material = toon(bark.clone());
      outlined(tree.branchesMesh);
      if (stage === 0) return;
      const m = tree.leavesMesh.material as THREE.MeshPhongMaterial;
      m.color.offsetHSL(0, 0.18, 0.04);
      // 스스로 조금 빛나게 해 그늘을 옅게 한다(색면처럼 보인다)
      m.emissive = m.color.clone().multiplyScalar(0.32);
      m.shininess = 0;
    },
    book(mesh: THREE.Mesh) {
      outlined(mesh);
    },
  };
}

export type Tale = ReturnType<typeof createTale>;
