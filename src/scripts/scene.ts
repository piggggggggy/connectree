import { createLoop, createRenderer, createWorld, trackPointer } from './physics';
import type { PhysicsWorld, PointerState, Renderer } from './physics';
import { pinProgress, prefersReducedMotion } from './scroll';

/** 장면이 쓰는 도구 묶음 */
export interface Scene {
  root: HTMLElement;
  world: PhysicsWorld;
  r: Renderer;
  pointer: PointerState;
  /** 움직임 줄이기 설정이 켜져 있는가 */
  reduced: boolean;
  /** 좁은 화면인가(물체 수와 크기를 줄일 때 쓴다) */
  compact: boolean;
  /** DESIGN.md 색 토큰. 예: color('leaf') */
  color(name: string): string;
  /** 캔버스용 글꼴 문자열 */
  font(weight: number, sizePx: number): string;
}

export interface SceneDef {
  /** 고정된 채 스크롤되는 길이(뷰포트 높이의 배수). 기본 3 */
  length?: number;
  /** 캔버스에 그릴 글자. 해당 글꼴 조각을 미리 불러온다. */
  preloadText?: string;
  /** 보이지 않는 벽 구성. 기본은 바닥 + 옆벽 */
  bounds?: { floor?: boolean; ceiling?: boolean; walls?: boolean };
  setup(scene: Scene): void;
  /** 매 프레임. p는 부드럽게 따라오는 스크롤 진행률(0~1) */
  frame(scene: Scene, p: number, dtMs: number): void;
  resize?(scene: Scene): void;
  /** 끌기 시작 여부. 생략하면 그 지점의 물체를 잡는다. */
  claim?(scene: Scene, x: number, y: number): boolean;
  move?(scene: Scene, x: number, y: number): void;
  up?(scene: Scene): void;
}

const FONT_FAMILY = '"Pretendard Variable", Pretendard, system-ui, sans-serif';

/**
 * 물리 장면 하나를 화면에 올린다.
 *
 * 마크업 약속:
 *   <section class="scene" data-scene="이름">
 *     <div class="scene__copy"><p data-step>문장</p>…</div>
 *     <canvas class="scene__canvas" data-canvas></canvas>
 *   </section>
 *
 * 스크롤 진행률에 따라 [data-step] 문장이 하나씩 켜진다.
 */
export async function mountScene(root: HTMLElement, def: SceneDef) {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-canvas]');
  if (!canvas) return;
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const reduced = prefersReducedMotion();

  const r = createRenderer(canvas);
  const world = await createWorld();

  // 캔버스 글자는 글꼴이 준비된 뒤에 재야 크기가 맞는다.
  try {
    await Promise.race([
      document.fonts.load(`600 16px ${FONT_FAMILY}`, def.preloadText ?? '가'),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    /* 글꼴을 못 불러와도 시스템 글꼴로 진행한다. */
  }

  const css = getComputedStyle(document.documentElement);
  const colors = new Map<string, string>();

  const scene: Scene = {
    root,
    world,
    r,
    reduced,
    pointer: { x: 0, y: 0, inside: false, dragging: false },
    get compact() {
      return r.width < 640;
    },
    color(name) {
      let value = colors.get(name);
      if (!value) {
        value = css.getPropertyValue(`--color-${name}`).trim() || '#000';
        colors.set(name, value);
      }
      return value;
    },
    font: (weight, size) => `${weight} ${size}px ${FONT_FAMILY}`,
  };

  const tracker = trackPointer(canvas, {
    claim: (x, y) => (def.claim ? def.claim(scene, x, y) : world.grab(x, y) !== null),
    move: (x, y) => (def.move ? def.move(scene, x, y) : world.dragTo(x, y)),
    up: () => (def.up ? def.up(scene) : world.release()),
  });
  scene.pointer = tracker.state;

  // 스타일이 늦게 적용되면 캔버스가 기본 크기(300x150)로 잡혀 있을 수 있다. 시작 직전에 다시 잰다.
  r.refresh();
  world.setBounds(r.width, r.height, def.bounds);
  def.setup(scene);

  r.onResize((w, h) => {
    world.setBounds(w, h, def.bounds);
    def.resize?.(scene);
  });

  // 움직임 줄이기: 고정하지 않고 마지막 상태와 모든 문장을 보여 준다.
  let target = reduced ? 1 : 0;
  let p = target;
  let active = -1;
  if (reduced) root.classList.add('is-static');
  else pinProgress(root, def.length ?? 3, (value) => (target = value));

  createLoop(root, (dt) => {
    p += (target - p) * Math.min(1, dt / 140);
    if (!reduced && steps.length) {
      const index = Math.min(steps.length - 1, Math.floor(p * steps.length));
      if (index !== active) {
        steps[active]?.classList.remove('is-on');
        steps[index]?.classList.add('is-on');
        active = index;
      }
    }
    world.step(dt);
    r.clear();
    def.frame(scene, p, dt);
  });
}

// ── 장면에서 자주 쓰는 계산 ──

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** a→b 구간을 0~1로 바꾼다. */
export const range = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** 같은 입력에 같은 값을 주는 난수(0~1). 창 크기를 바꿔도 배치가 유지된다. */
export function seeded(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
