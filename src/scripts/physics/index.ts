/**
 * 장면 코드가 물리·렌더링을 쓰는 유일한 입구.
 * 엔진이나 렌더러를 바꿀 때는 아래 두 줄만 다른 구현으로 바꾼다.
 */
export { createMatterWorld as createWorld } from './matter-world';
export { createCanvasRenderer as createRenderer, createLabelSprite, createLoop } from './canvas-renderer';

export { trackPointer } from './pointer';
export type { PointerState } from './pointer';
export type * from './types';
