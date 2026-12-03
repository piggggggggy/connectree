import type {
  LabelSprite,
  LabelSpriteOptions,
  LineStyle,
  Renderer,
  ShapeStyle,
  TextStyle,
  Vec,
} from './types';

/** 고해상도 화면에서 픽셀 수가 폭증하지 않도록 배율을 제한한다. */
const MAX_DPR = 2;

export function createCanvasRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!;
  const listeners: Array<(w: number, h: number) => void> = [];
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (w === width && h === height && nextDpr === dpr) return;
    width = w;
    height = h;
    dpr = nextDpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    for (const fn of listeners) fn(width, height);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function place(x: number, y: number, angle: number) {
    const cos = Math.cos(angle) * dpr;
    const sin = Math.sin(angle) * dpr;
    ctx.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
  }

  function paint(style: ShapeStyle) {
    ctx.globalAlpha = style.alpha ?? 1;
    if (style.fill) {
      ctx.fillStyle = style.fill;
      ctx.fill();
    }
    if (style.stroke) {
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.lineWidth ?? 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return {
    get width() {
      return width;
    },
    get height() {
      return height;
    },

    clear() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },

    rect(x, y, w, h, angle, style) {
      place(x, y, angle);
      ctx.beginPath();
      if (style.radius && ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, style.radius);
      else ctx.rect(-w / 2, -h / 2, w, h);
      paint(style);
    },

    circle(x, y, r, style) {
      place(x, y, 0);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0, r), 0, Math.PI * 2);
      paint(style);
    },

    path(points: readonly Vec[], style: LineStyle) {
      if (points.length < 2) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      ctx.moveTo(points[0]!.x, points[0]!.y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]!.x, points[i]!.y);
      ctx.globalAlpha = style.alpha ?? 1;
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.lineWidth ?? 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;
    },

    text(value, x, y, angle, style: TextStyle) {
      place(x, y, angle);
      ctx.globalAlpha = style.alpha ?? 1;
      ctx.font = style.font;
      ctx.fillStyle = style.fill;
      ctx.textAlign = style.align ?? 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value, 0, 0);
      ctx.globalAlpha = 1;
    },

    image(source, x, y, w, h, angle, alpha = 1) {
      if (alpha <= 0.003) return;
      place(x, y, angle);
      ctx.globalAlpha = alpha;
      ctx.drawImage(source, -w / 2, -h / 2, w, h);
      ctx.globalAlpha = 1;
    },

    measure(value, font) {
      ctx.font = font;
      return ctx.measureText(value).width;
    },

    refresh: resize,

    onResize(callback) {
      listeners.push(callback);
    },

    destroy() {
      observer.disconnect();
      listeners.length = 0;
    },
  };
}

/**
 * 화면에 보일 때만 도는 프레임 루프.
 * 장면이 화면 밖이거나 탭이 가려지면 멈춰서 배터리와 CPU를 쓰지 않는다.
 */
export function createLoop(target: Element, frame: (dtMs: number) => void) {
  let visible = false;
  let raf = 0;
  let last = 0;

  function tick(now: number) {
    const dt = last ? now - last : 16;
    last = now;
    frame(Math.min(dt, 50));
    raf = requestAnimationFrame(tick);
  }

  function update() {
    const shouldRun = visible && document.visibilityState === 'visible';
    if (shouldRun && !raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    } else if (!shouldRun && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1]!.isIntersecting;
    update();
  });
  io.observe(target);
  document.addEventListener('visibilitychange', update);

  return {
    stop() {
      io.disconnect();
      document.removeEventListener('visibilitychange', update);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

/**
 * 글자 라벨을 미리 그려 둔다.
 * 흐림(blur)은 계산이 비싸서 매 프레임 하지 않고, 만들 때 한 번만 한다.
 */
export function createLabelSprite(text: string, options: LabelSpriteOptions): LabelSprite {
  const { width, height, blur = 0, radius = 0 } = options;
  const scale = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const margin = Math.ceil(blur * 2.5);
  const fullWidth = width + margin * 2;
  const fullHeight = height + margin * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(fullWidth * scale);
  canvas.height = Math.ceil(fullHeight * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(margin, margin);
  ctx.font = options.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const draw = (dx: number, dy: number) => {
    if (options.background || options.border) {
      ctx.beginPath();
      if (radius && ctx.roundRect) ctx.roundRect(dx + 0.5, dy + 0.5, width - 1, height - 1, radius);
      else ctx.rect(dx + 0.5, dy + 0.5, width - 1, height - 1);
      if (options.background) {
        ctx.fillStyle = options.background;
        ctx.fill();
      }
      if (options.border) {
        ctx.strokeStyle = options.border;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.fillStyle = options.color;
    ctx.fillText(text, dx + width / 2, dy + height / 2 + 1);
  };

  if (!blur) {
    draw(0, 0);
  } else if ('filter' in ctx) {
    ctx.filter = `blur(${blur}px)`;
    draw(0, 0);
  } else {
    // canvas filter가 없는 브라우저: 여러 번 어긋나게 겹쳐 흐림을 흉내 낸다.
    const c = ctx as CanvasRenderingContext2D;
    c.globalAlpha = 0.09;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const distance = blur * (i % 2 ? 1 : 0.5);
      draw(Math.cos(angle) * distance, Math.sin(angle) * distance);
    }
  }

  return { source: canvas, width: fullWidth, height: fullHeight };
}
