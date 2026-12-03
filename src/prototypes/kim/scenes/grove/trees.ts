/**
 * 시즌 나무: 시즌마다 세 단계(묘목 → 어린 나무 → 큰 나무)를 EZ-Tree로 만들어 두고
 * 자란 정도(growth)에 맞춰 보여 준다. 처음 필요할 때 만들고 다시 쓴다.
 *
 * 단계를 통째로 바꿔 끼우면 나무가 뚝뚝 커져 보인다. 그래서
 *   1. 나무 키를 자란 정도의 연속 함수로 정하고, 어느 단계든 그 키에 맞춰 배율을 준다.
 *   2. 단계가 바뀌는 앞뒤로 두 단계를 겹쳐 그리고 점점이 섞는다(alphaHash).
 *   3. 잎은 가지보다 조금 늦게 돋는다.
 */
import * as THREE from 'three';
import { Tree, TreePreset } from '@dgreenheck/ez-tree';
import { lerp, range, smooth } from '../../../../scripts/scene';
import { CHARACTERS, colorLeaves } from './character';
import type { Layout } from './ring';

type Json = Record<string, any>;

// 같은 숲에 어울리도록 활엽수 위주로, 두 번만 침엽수를 섞는다.
const SPECIES = ['Oak', 'Ash', 'Aspen', 'Oak', 'Pine', 'Ash', 'Aspen', 'Oak', 'Ash', 'Pine'] as const;
const STAGES = ['Small', 'Medium', 'Large'] as const;

/** 단계가 바뀌는 자란 정도와, 그 앞뒤로 두 단계를 겹치는 폭 */
const CUTS = [0.34, 0.67];
const BLEND = 0.08;

interface Staged {
  trees: Tree[];
  /** 단계별 원래 키 */
  heights: number[];
}

/** 반투명 정렬 문제 없이 섞이도록 점점이 비우는 방식을 쓴다. opacity가 1이면 평소와 같다. */
function fadeable(mesh: THREE.Mesh) {
  const m = mesh.material as THREE.Material;
  m.alphaHash = true;
  m.needsUpdate = true;
}

function setOpacity(mesh: THREE.Mesh, opacity: number) {
  mesh.visible = opacity > 0.002;
  (mesh.material as THREE.Material).opacity = opacity;
  // 겹쳐 있는 동안 그림자가 두 벌 지지 않게 더 진한 쪽만 그림자를 낸다
  mesh.castShadow = opacity >= 0.5;
}

/** 나무를 만든 직후 재질을 손볼 기회(시즌 색조, 동화풍 재질). stage: 0 묘목, 1 어린 나무, 2 큰 나무 */
export type TreeHook = (season: number, tree: Tree, stage: number) => void;

export function createTrees(
  scene: THREE.Scene,
  layout: Layout,
  onBuild?: TreeHook,
  /** seasonal: 시즌마다 수종·잎 색·잎의 양을 다르게(character.ts). compact: 휴대폰에서는 잎을 덜 늘린다 */
  opts: { seasonal?: boolean; compact?: boolean } = {},
) {
  const stages: (Staged | undefined)[] = [];
  // 큰 나무(단계 2)에 지금 걸려 있는 배율. 가지 위의 책이 나무를 따라 움직일 때 쓴다
  const largeScale: number[] = [];
  const box = new THREE.Box3();
  const size = new THREE.Vector3();

  function build(i: number): Staged {
    const cached = stages[i];
    if (cached) return cached;
    const character = opts.seasonal ? CHARACTERS[i % CHARACTERS.length] : null;
    const trees = STAGES.map((stage, s) => {
      const json: Json = structuredClone((TreePreset as Json)[`${character?.species ?? SPECIES[i % SPECIES.length]} ${stage}`]);
      json.seed = 4000 + i * 17;
      if (character && s > 0) {
        // 잎을 더 풍성하게. 휴대폰은 그리는 부담을 줄이려고 덜 늘린다
        const more = opts.compact ? 1 + (character.count - 1) * 0.55 : character.count;
        json.leaves.count = Math.round(json.leaves.count * more);
        json.leaves.size *= character.size;
      }
      if (s === 0) {
        // 묘목: 가지 한 단계, 잎 없음
        json.branch.levels = 1;
        json.branch.length[0] *= 0.55;
        json.branch.radius[0] *= 0.5;
      }
      const t = new Tree();
      t.loadFromJson(json as any);
      if (s === 0) t.leavesMesh.visible = false;
      onBuild?.(i, t, s);
      if (character && s > 0) colorLeaves(t.leavesMesh.material as THREE.Material, character);
      fadeable(t.branchesMesh);
      fadeable(t.leavesMesh);
      t.rotation.y = i * 1.7;
      t.visible = false;
      scene.add(t);
      return t;
    });
    const heights = trees.map((t) => Math.max(1, box.setFromObject(t.branchesMesh).getSize(size).y));
    const made = { trees, heights };
    stages[i] = made;
    return made;
  }

  /** 자란 정도 g에서의 나무 키. 단계가 바뀌는 지점에서도 끊기지 않는다 */
  function tallAt(h: number[], g: number) {
    if (g < 0.2) return lerp(h[0] * 0.25, h[0], smooth(g / 0.2));
    if (g < 0.5) return lerp(h[0], h[1], range(g, 0.2, 0.5));
    return lerp(h[1], h[2], smooth(range(g, 0.5, 1)));
  }

  return {
    stagesFor: (i: number) => build(i).trees,
    has: (i: number) => !!stages[i],
    /** 큰 나무의 지금 배율(아직 싹트지 않았으면 0) */
    largeScale: (i: number) => largeScale[i] ?? 0,
    /** 큰 나무의 원래 키 */
    largeHeight: (i: number) => build(i).heights[2],
    /** 시즌 i 나무를 자란 정도 g(0~1)에 맞춰 보여 준다 */
    update(i: number, g: number, elapsed: number) {
      const { trees, heights } = build(i);
      const up1 = range(g, CUTS[0] - BLEND, CUTS[0] + BLEND);
      const up2 = range(g, CUTS[1] - BLEND, CUTS[1] + BLEND);
      const weight = g <= 0 ? [0, 0, 0] : [1 - up1, up1 * (1 - up2), up2];
      const tall = tallAt(heights, g);
      largeScale[i] = g <= 0 ? 0 : tall / heights[2];
      trees.forEach((t, s) => {
        const w = weight[s];
        t.visible = w > 0.002;
        if (!t.visible) return;
        t.position.copy(layout.here[i]);
        t.scale.setScalar(tall / heights[s]);
        setOpacity(t.branchesMesh, w);
        // 어린 나무의 잎은 가지가 선 뒤에 돋는다
        if (s > 0) setOpacity(t.leavesMesh, s === 1 ? w * range(g, CUTS[0] - BLEND * 0.5, CUTS[0] + BLEND * 1.8) : w);
        t.update(elapsed);
      });
    },
  };
}

export type Trees = ReturnType<typeof createTrees>;
