/**
 * v7: 시즌마다 다른 분위기.
 *
 * 시즌별로 잎의 색조, 해의 방향과 높이, 하늘의 따뜻함을 표로 두고, 걷는 동안 이웃한 두 시즌 값을 섞는다.
 * 색은 DESIGN.md 토큰에서 색조만 옮겨 만든다(색 코드를 직접 쓰지 않는다).
 */
import * as THREE from 'three';
import type { Tree } from '@dgreenheck/ez-tree';
import { lerp, smooth } from '../../../../scripts/scene';
import type { Palette } from './util';

interface Mood {
  /** 잎 색조 이동(음수: 노란 쪽, 양수: 푸른 쪽) */
  hue: number;
  /** 하늘의 온도(-1 서늘함 ~ 1 따뜻함) */
  warm: number;
  /** 해의 방위(도)와 높이(도) */
  az: number;
  el: number;
}

const MOODS: Mood[] = [
  { hue: -0.05, warm: 0.2, az: -60, el: 35 },
  { hue: 0.03, warm: 0, az: -30, el: 50 },
  { hue: -0.02, warm: 0.5, az: 10, el: 62 },
  { hue: 0.06, warm: -0.3, az: 40, el: 48 },
  { hue: 0.09, warm: -0.5, az: 70, el: 30 },
  { hue: -0.07, warm: 0.7, az: -70, el: 26 },
  { hue: 0, warm: 0.1, az: -20, el: 55 },
  { hue: -0.09, warm: 0.9, az: 30, el: 22 },
  { hue: 0.04, warm: -0.2, az: 60, el: 40 },
  { hue: 0.08, warm: 0.3, az: -40, el: 58 },
];

export interface MoodNow {
  sky: THREE.Color;
  sun: THREE.Color;
  /** 초점에서 해 쪽으로 가는 방향(길이 1) */
  dir: THREE.Vector3;
}

export function createMood(palette: Palette, strength = 1) {
  const hsl = { h: 0, s: 0, l: 0 };
  palette.paper.getHSL(hsl);
  // 서늘한 하늘은 종이색의 밝기를 유지한 채 물빛 쪽으로, 따뜻한 하늘은 채도를 올린다
  const cool = new THREE.Color().setHSL(0.55, 0.3, hsl.l);
  const warmSky = new THREE.Color().setHSL(hsl.h - 0.02, Math.min(1, hsl.s + 0.3), hsl.l - 0.03);
  const warmSun = new THREE.Color().setHSL(0.09, 0.9, 0.78);
  const white = new THREE.Color(1, 1, 1);
  const now: MoodNow = { sky: new THREE.Color(), sun: new THREE.Color(), dir: new THREE.Vector3() };
  const at = (i: number) => MOODS[Math.max(0, Math.min(MOODS.length - 1, i)) % MOODS.length];

  return {
    /** 나무를 만든 직후 그 시즌의 잎 색조를 입힌다 */
    tintTree(season: number, tree: Tree) {
      const m = tree.leavesMesh.material as THREE.MeshPhongMaterial;
      m.color.offsetHSL(at(season).hue * strength, 0.04, 0);
    },
    /** 시즌 단위 진행 u에서의 하늘과 해 */
    at(u: number): MoodNow {
      const i = Math.floor(u);
      const t = smooth(u - i);
      const a = at(i);
      const b = at(i + 1);
      const warm = lerp(a.warm, b.warm, t) * strength;
      const az = THREE.MathUtils.degToRad(lerp(a.az, b.az, t));
      const el = THREE.MathUtils.degToRad(lerp(a.el, b.el, t));
      now.sky.copy(palette.paper).lerp(warm >= 0 ? warmSky : cool, Math.abs(warm) * 0.55);
      // 해가 낮을수록, 하늘이 따뜻할수록 빛이 노랗다
      now.sun.copy(white).lerp(warmSun, Math.min(1, Math.max(0, warm) * 0.5 + (1 - el / 1.1) * 0.35));
      now.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el) * 0.6 + 0.35).normalize();
      return now;
    },
  };
}

export type MoodMaker = ReturnType<typeof createMood>;
