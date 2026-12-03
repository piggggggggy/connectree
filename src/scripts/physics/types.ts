/**
 * 물리 엔진과 렌더러의 교체 지점.
 *
 * 장면 코드는 이 파일의 타입과 `./index.ts`의 팩토리만 쓴다.
 * Matter.js나 Canvas API를 장면에서 직접 부르지 않는다.
 * 그래야 나중에 Rapier(물리)나 PixiJS(렌더러)로 바꿀 때 장면을 고치지 않는다.
 */

export interface Vec {
  x: number;
  y: number;
}

export interface BodySpec {
  id: string;
  shape: 'rect' | 'circle';
  x: number;
  y: number;
  /** rect 전용 */
  w?: number;
  h?: number;
  /** circle 전용 */
  r?: number;
  angle?: number;
  isStatic?: boolean;
  /** 튀는 정도 0~1 */
  restitution?: number;
  friction?: number;
  /** 공기 저항. 클수록 빨리 멈춘다. */
  frictionAir?: number;
  density?: number;
  /** 다른 물체와 부딪히지 않고 통과한다. */
  sensor?: boolean;
}

/** 매 스텝 뒤 갱신되는 물체 상태. 객체는 재사용되므로 보관하지 말고 읽기만 한다. */
export interface BodyState {
  readonly id: string;
  readonly shape: 'rect' | 'circle';
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
  r: number;
  vx: number;
  vy: number;
}

export interface LinkState {
  readonly id: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface LinkOptions {
  /** 실의 기본 길이(px). 생략하면 연결 시점의 거리. */
  length?: number;
  /** 0~1. 작을수록 고무줄처럼 늘어난다. */
  stiffness?: number;
  damping?: number;
}

export interface PhysicsWorld {
  add(spec: BodySpec): void;
  remove(id: string): void;
  get(id: string): BodyState | undefined;
  /** 모든 물체. 배열과 원소는 재사용된다. */
  all(): readonly BodyState[];

  /** 화면 크기에 맞춰 보이지 않는 벽을 세운다. */
  setBounds(
    width: number,
    height: number,
    sides?: { floor?: boolean; ceiling?: boolean; walls?: boolean },
  ): void;
  setGravity(x: number, y: number): void;

  setStatic(id: string, value: boolean): void;
  setSensor(id: string, value: boolean): void;
  setPosition(id: string, x: number, y: number, angle?: number): void;
  setVelocity(id: string, vx: number, vy: number): void;
  /** 순간적인 힘을 준다(질량에 비례). */
  push(id: string, fx: number, fy: number): void;
  /** 목표를 향해 끌어당기는 힘. 다른 물체와 부딪히며 모인다. */
  pull(id: string, tx: number, ty: number, strength?: number): void;
  /** 목표 위치·각도로 부드럽게 옮긴다(연출용, 충돌에 밀리지 않음). */
  steer(id: string, tx: number, ty: number, ease?: number, angle?: number): void;

  link(a: string, b: string, options?: LinkOptions): string;
  unlink(linkId: string): void;
  links(): readonly LinkState[];

  /** 그 지점의 물체를 잡는다. 잡았으면 id를 돌려준다. */
  grab(x: number, y: number): string | null;
  dragTo(x: number, y: number): void;
  release(): void;
  /** 지금 잡고 있는 물체 id */
  held(): string | null;

  step(dtMs: number): void;
  destroy(): void;
}

export interface ShapeStyle {
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  radius?: number;
  alpha?: number;
}

export interface LineStyle {
  stroke: string;
  lineWidth?: number;
  alpha?: number;
}

export interface TextStyle {
  /** CSS font 축약형. 예: '600 16px "Pretendard Variable"' */
  font: string;
  fill: string;
  alpha?: number;
  align?: CanvasTextAlign;
}

export interface Renderer {
  /** CSS px 기준 크기 */
  readonly width: number;
  readonly height: number;
  clear(): void;
  rect(x: number, y: number, w: number, h: number, angle: number, style: ShapeStyle): void;
  circle(x: number, y: number, r: number, style: ShapeStyle): void;
  /** 점들을 잇는 선 */
  path(points: readonly Vec[], style: LineStyle): void;
  text(value: string, x: number, y: number, angle: number, style: TextStyle): void;
  /** 미리 그려 둔 그림(스프라이트)을 찍는다. w·h는 CSS px. */
  image(
    source: CanvasImageSource,
    x: number,
    y: number,
    w: number,
    h: number,
    angle: number,
    alpha?: number,
  ): void;
  measure(value: string, font: string): number;
  /** 크기를 지금 다시 잰다. 바뀌었으면 onResize 콜백이 불린다. */
  refresh(): void;
  onResize(callback: (width: number, height: number) => void): void;
  destroy(): void;
}

/** 미리 그려 둔 글자 라벨. Renderer.image()로 찍는다. */
export interface LabelSprite {
  source: CanvasImageSource;
  /** 찍을 크기(CSS px). 흐림이 번질 여백이 포함되어 있다. */
  width: number;
  height: number;
}

export interface LabelSpriteOptions {
  font: string;
  color: string;
  /** 라벨 상자 크기(CSS px) */
  width: number;
  height: number;
  /** 흐림 반경(px). 0이면 또렷하다. */
  blur?: number;
  /** 상자 배경색. 생략하면 글자만 그린다. */
  background?: string;
  border?: string;
  radius?: number;
}
