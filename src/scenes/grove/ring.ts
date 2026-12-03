/**
 * 시즌 나무의 자리.
 *
 * 걷는 동안에는 숲길(sites)에 한 줄로 서 있고, 마지막 항공뷰로 오르면 첫 화면 배경처럼
 * 둥근 숲(ringSites)으로 모인다. 12시 방향의 시즌 1부터 시계 방향이다
 * (카메라는 +z 쪽에서 내려다보므로 화면 위 = -z).
 * gather(0~1)로 두 자리 사이를 옮기고, 나무마다 바깥을 보는 방향(facing)도 함께 돌린다.
 */
import * as THREE from 'three';

export const SPACING = 150;
export const RING_R = 92;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

export function createLayout(count: number) {
  const sites = Array.from({ length: count }, (_, i) => new THREE.Vector3(i * SPACING, 0, i % 2 ? -26 : 12));
  const center = new THREE.Vector3(SPACING * (count - 1) * 0.5, 0, -10);
  const ringSites = sites.map((_, i) => {
    const th = (i / count) * Math.PI * 2;
    return center.clone().add(new THREE.Vector3(Math.sin(th) * RING_R, 0, -Math.cos(th) * RING_R));
  });
  // 둥근 숲에서 각 나무가 바깥을 보는 방향(카메라와 책장이 바깥쪽에 선다)
  const ringYaw = ringSites.map((s) => Math.atan2(s.x - center.x, s.z - center.z));

  const here = sites.map((s) => s.clone());
  const facing = sites.map(() => 0);
  let gather = 0;

  return {
    count,
    sites,
    ringSites,
    center,
    here,
    facing,
    get gather() {
      return gather;
    },
    /** 숲길(0) ↔ 둥근 숲(1) 사이의 자리를 정한다 */
    setGather(g: number) {
      gather = g;
      for (let i = 0; i < count; i++) {
        here[i].copy(sites[i]).lerp(ringSites[i], g);
        facing[i] = ringYaw[i] * g;
      }
    },
    /** 나무 i가 보는 방향으로 돌린 벡터(오프셋을 나무 기준으로 둘 때) */
    turned(v: THREE.Vector3, i: number) {
      return v.clone().applyAxisAngle(Y_AXIS, facing[i]);
    },
  };
}

export type Layout = ReturnType<typeof createLayout>;
