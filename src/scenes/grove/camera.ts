/**
 * 카메라가 설 자리들: 시즌 나무 앞(stop), 둥근 숲 항공뷰(aerial), 나무 바로 위(above).
 * 두 자리 사이는 blend로 섞는다.
 */
import * as THREE from 'three';
import { RING_R, type Layout } from './ring';

export interface View {
  pos: THREE.Vector3;
  focus: THREE.Vector3;
  up: THREE.Vector3;
}

/**
 * 시즌 나무를 화면 어디에 둘지.
 * x, y: 나무 밑동 기준 초점 오프셋(초점을 낮추면 나무가 화면 위로 간다)
 * dist: 카메라 거리 배율
 */
export interface Frame {
  x: number;
  y: number;
  dist: number;
}

/** v4(책장)의 기본 구도: 나무와 오른쪽 책장이 함께 보인다 */
export const SHELF_FRAME: Frame = { x: 16, y: 40, dist: 1 };

export const TAN = Math.tan(THREE.MathUtils.degToRad(19));
export const UP = new THREE.Vector3(0, 1, 0);

export function createViews(layout: Layout, frame: Frame, aspect: () => number, wide = false) {
  return {
    /** 시즌 i 나무 앞. 둥근 숲에서는 나무가 보는 바깥쪽에 선다 */
    stop(i: number): View {
      const a = aspect();
      const focus = layout.here[i].clone().add(layout.turned(new THREE.Vector3(frame.x, frame.y, 8), i));
      // 좁은 화면에서는 나무(와 책장)가 다 들어오도록 더 물러난다
      const fit = 100 / (2 * TAN * a);
      const dist = Math.max(195, fit) * frame.dist;
      const pos = focus.clone().add(layout.turned(new THREE.Vector3(frame === SHELF_FRAME ? -10 : 0, 6, dist), i));
      return { focus, pos, up: UP };
    },

    /**
     * 둥근 숲 전체를 높이서 비스듬히 내려다보는 자리. 바로 위에서 보면 잎(평면)이 옆면만 보여
     * 나무가 앙상해 보이므로 60도쯤 기울인다. 숲이 둥글어서 가로·세로 화면 모두 같은 방향이다.
     */
    aerial() {
      const a = aspect();
      // wide(v7): 둘레의 흙길과 물가까지 들어오게 더 멀리서, 더 낮은 각도로 본다
      // 세로 화면은 폭이 좁아 같은 배율이면 나무가 누르기 어렵게 작아진다
      const span = (RING_R + 120) * 2 * (wide ? (a < 1 ? 1.05 : 1.5) : 1);
      const alt = Math.max(span / (2 * TAN * a), span / (2 * TAN));
      const focus = layout.center.clone().add(new THREE.Vector3(0, 20, 0));
      const lift = wide ? new THREE.Vector3(0, alt * 0.74, alt * 0.68) : new THREE.Vector3(0, alt * 0.9, alt * 0.5);
      return { focus, pos: focus.clone().add(lift), up: UP, alt };
    },

    /**
     * v8 숲길 파노라마의 카메라 거리.
     * 세로 화면은 한 그루와 양옆 나무가 살짝, 가로 화면은 세 그루쯤 들어온다.
     */
    walkDist() {
      const a = aspect();
      const fit = 100 / (2 * TAN * a);
      return a < 1 ? Math.max(195, fit) * frame.dist * 1.12 : THREE.MathUtils.clamp(537 / a, 195 * frame.dist, 330);
    },

    /**
     * v8: 숲길을 옆으로 걷는 눈높이 자리. x는 시즌 단위(0 = 시즌 1 앞, count-1 = 마지막 시즌 앞).
     * 나무가 숲길에 한 줄로 서 있을 때의 자리(sites)를 기준으로 한다.
     */
    walk(x: number): View {
      const i = THREE.MathUtils.clamp(Math.floor(x), 0, layout.count - 2);
      const f = x - i;
      const a = layout.sites[i];
      const b = layout.sites[i + 1];
      // 나무가 앞뒤로 엇갈려 서 있다. 깊이는 부드럽게 이어 나무마다 카메라가 꺾이지 않게 한다
      const s = THREE.MathUtils.clamp(f, 0, 1);
      const z = a.z + (b.z - a.z) * s * s * (3 - 2 * s);
      const focus = new THREE.Vector3(a.x + (b.x - a.x) * f + frame.x, frame.y, z + 8);
      return { focus, pos: focus.clone().add(new THREE.Vector3(0, 6, this.walkDist())), up: UP };
    },

    /** 나무 바로 위, 수관 속으로 내려가기 직전 자리 */
    above(i: number): View {
      const focus = layout.here[i].clone().add(new THREE.Vector3(0, 40, 0));
      return { focus, pos: focus.clone().add(layout.turned(new THREE.Vector3(0, 150, 45), i)), up: UP };
    },
  };
}

export function blendInto(out: View, a: View, b: View, t: number) {
  out.pos.copy(a.pos).lerp(b.pos, t);
  out.focus.copy(a.focus).lerp(b.focus, t);
  out.up.copy(a.up).lerp(b.up, t).normalize();
}
