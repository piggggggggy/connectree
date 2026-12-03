/**
 * 가지 위의 책이 놓이는 시점.
 *
 * 3D 장면(perch)과 페이지의 순서 띠(BookRail)가 같은 식을 써야 책이 놓이는 순간과
 * 띠의 표지가 선명해지는 순간이 맞는다. 페이지가 three.js를 끌어오지 않도록 여기에 따로 둔다.
 */
import { range } from '../../../scripts/scene';

/** 시즌 구간 안의 진행 t(0~1)에서 책이 놓인 정도. 나무가 먼저 자라고 그 뒤에 책이 내려온다 */
export const landingAt = (t: number) => range(t, 0.58, 0.93);

/** n권 중 k번째(0부터) 책이 놓인 정도(0~1). 한 권씩 차례로 내려온다 */
export function bookShown(landing: number, k: number, n: number) {
  const at = k / Math.max(1, n);
  return range(landing, at * 0.8, at * 0.8 + 0.2);
}
