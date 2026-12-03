/**
 * 덩굴 진행 내비(v15). choi/scripts/vine-nav.ts 를 복사해(2026-12-02, choi 제작) 스크롤 시간표만 장면에서 받아 쓰게 고쳤다.
 * 고친 곳은 맨 위의 시간표 상수와 syncTimeline() 뿐이다. 나머지는 원본과 같다. 아래는 원본의 설명이다.
 * 2026-12-03: 다 차면 덩굴이 네온처럼 켜지고 테두리와 둘레가 빛나는 choi의 뒤 작업(feat/choi-vine-nav)을 다시 받아 왔다.
 *
 * 덩굴 진행 내비 — 힉스필드 시안 18 「다크 모드 반딧불」을 옮긴 것.
 *
 * v15(kim/scenes/grove-books, 「책만 남긴 숲」)의 오른쪽 시즌 점(#dots)을 대신한다. 시즌만이 아니라 페이지 전체 흐름을
 * 숲 입구(0) → 시즌 1~10(1~10) → 위에서 본 숲(11) → 함께 읽은 책(12), 열세 지점으로 보여 주고,
 * 스크롤한 만큼 덩굴이 아래에서 위로 감겨 오른다. 지점은 반딧불처럼 켜진다.
 *
 * 왜 이렇게 했나
 * - 스크롤 위치가 곧 진행률이다(AGENTS.md). 다만 구간마다 스크롤 길이가 달라서(숲 입구는 짧고 시즌은 길다)
 *   전체 비율로 그리면 덩굴 끝이 씨앗에 닿는 순간과 그 시즌에 도착하는 순간이 어긋난다.
 *   그래서 지점은 같은 간격으로 두고, 지점 사이는 그 구간의 스크롤 길이로 나눠 채운다.
 * - 덩굴이 지나가는 자리마다 짙은 원판을 깔고 씨앗을 그 위에 올렸다. 다 차올라도 씨앗이 덩굴에 묻히지 않는다.
 * - 움직이는 것은 transform과 opacity뿐이다. 덩굴은 한 번 다 그려 두고, 바깥 상자를 내리고 안쪽을 그만큼 올려
 *   아래쪽만 드러낸다(stroke-dashoffset은 매번 다시 그려야 해서 쓰지 않았다). 끝의 빛과 지금 지점의 빛은 HTML 요소라 합성만 한다.
 * - 별도 rAF 루프를 돌리지 않는다. 스크롤·크기 변화가 있을 때 한 프레임에 한 번만 고친다.
 * - 다 찼을 때(.vn[data-done])는 띠 자체가 달라진다. 덩굴이 아래에서 위로 네온관처럼 켜지고(시안 53),
 *   마우스가 다가가면 마우스 높이에서 띠 양쪽 테두리가 함께 밝아진다(시안 57을 띠 가운데 세로줄 기준으로 좌우 대칭으로 바꿨다). 띠 둘레에는 빛무리가 번져 천천히 숨 쉰다(시안 59, CSS만).
 *   씨앗에서는 반딧불이 떠올라 띠 둘레를 난다(시안 43).
 *   (띠 밖으로 넘쳐 자라던 잎과 덩굴손(시안 48)은 뺐다.)
 *   켜지고 나는 움직임은 CSS 전환·애니메이션이 맡고, 스크립트는 처음에 자리만 그려 둔다.
 *   반딧불 끌림과 테두리 빛은 루프 없이 마우스가 움직인 프레임에만 고친다(움직이는 것은 transform과 opacity뿐).
 *
 * 합칠 때: kim의 v15에는 이 내비의 예전 판(잎·반딧불이 없는 것)이 kim/components/grove-books/VineNav.astro와
 * kim/scripts/grove-books/vine-nav.ts로 복사되어 있다. 이 판의 잎·반딧불을 그쪽에 옮기면 된다.
 * 이동은 go(i)와 jumpTo()를 직접 부르면 된다.
 */

// 스크롤 시간표(vh 단위). 장면(scenes/grove-books/index.js)이 window.__books.timeline 으로 내어 주는 값을 읽는다.
// 아래 숫자는 장면이 아직 준비되지 않았을 때의 처음 값이고, v15 장면의 값과 같다(choi의 원본은 v12의 값이 적혀 있다)
let T_S0 = 410;
let DESC = 90;
let GROW = 110;
let HOLD = 80;
let LEAVE = 25;
let STEP = DESC + GROW + HOLD + LEAVE;
const d0 = (i: number) => (i === 0 ? T_S0 : T_S0 + DESC + HOLD + LEAVE + (i - 1) * STEP);
const A0 = (i: number) => d0(i) + DESC + (i === 0 ? 0 : GROW);
let T_LAST = A0(9) + HOLD;
/** 마지막 나무를 떠나 올라가는 시점. 이때부터 시즌이 아니라 위에서 본 숲이다(index.js의 si가 -1이 되는 자리) */
let T_RISE = T_LAST + 40;
/** 통계 판이 위쪽 한 줄로 줄고 나무를 고를 수 있게 되는 시점. 「숲으로 보기」(#jTop)는 여기서 40 더 간 자리로 간다 */
let T_MAP = T_LAST + 160 + 110;
let synced = false;
/** 장면의 시간표를 받아 온다. 장면이 준비된 뒤 한 번만 한다 */
function syncTimeline() {
  // 전역 선언은 choi의 원본(choi/scripts/vine-nav.ts)과 같아야 해서 timeline은 여기서만 형을 붙여 읽는다
  const tl = (window.__books as { timeline?: Record<'T_S0' | 'DESC' | 'GROW' | 'HOLD' | 'LEAVE' | 'T_LAST' | 'T_MAP', number> } | undefined)?.timeline;
  if (synced || !tl) return;
  synced = true;
  ({ T_S0, DESC, GROW, HOLD, LEAVE, T_LAST, T_MAP } = tl);
  STEP = DESC + GROW + HOLD + LEAVE;
  T_RISE = T_LAST + 40;
}
/** 책 격자 구역(#lib) 안에서 책이 다 떠오르는 길이, 종이 덮개가 반쯤 덮여 숲이 책 격자로 바뀌는 길이(화면 높이의 %).
 *  kim/scripts/grove-books/book-grid.js의 CONFIG.emerge(0.7)와, 덮개 0.5가 되는 자리(kim의 바로 가기 버튼이 숨는 때) */
const LIB_EMERGE = 70;
const LIB_ENTER = 14;

const SEASONS = 10;
/** 위에서 본 숲 지점 */
const MAP = SEASONS + 1;
/** 지점 번호의 끝. 0 숲 입구, 1~10 시즌, 11 위에서 본 숲, 12 함께 읽은 책 */
const LAST = MAP + 1;

type NodeState = 'ahead' | 'now' | 'past';

interface Geometry {
  w: number;
  h: number;
  pad: number;
  /** 지점 사이 간격(px) */
  gap: number;
  cx: number;
  /** 덩굴이 좌우로 흔들리는 폭(px) */
  amp: number;
  /** 지점 k의 y 좌표 */
  y: (k: number) => number;
}

declare global {
  interface Window {
    /** kim의 index.js가 콘솔용으로 열어 둔 손잡이. 걸림 턱을 건너뛰는 jumpTo가 들어 있다 */
    __books?: { jumpTo?: (y: number) => void };
  }
}

const SVG = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** index.js의 si와 같다. 시즌 구간 밖이면 -1 */
function seasonAt(t: number) {
  if (t < T_S0 || t >= T_RISE) return -1;
  return t < d0(1) ? 0 : Math.min(SEASONS - 1, 1 + Math.floor((t - d0(1)) / STEP));
}

/** 세로 아몬드 모양 씨앗. r은 씨앗을 얹는 원판의 반지름 */
function almond(r: number) {
  const a = r * 0.55;
  const b = r * 0.34;
  return `M0 ${-a}C${b} ${-a * 0.5} ${b} ${a * 0.5} 0 ${a}C${-b} ${a * 0.5} ${-b} ${-a * 0.5} 0 ${-a}Z`;
}

/** 지나간 씨앗에서 돋은 떡잎 두 장 */
function sprout(r: number) {
  const s = r / 6;
  const leaf = (dir: number) =>
    `M0 ${-0.6 * s}C${dir * 0.4 * s} ${-3 * s} ${dir * 3.2 * s} ${-3.4 * s} ${dir * 3.8 * s} ${-1.4 * s}C${dir * 2.4 * s} ${-0.5 * s} ${dir * 0.9 * s} ${-0.4 * s} 0 ${-0.6 * s}Z`;
  return { stem: `M0 ${3.2 * s}V${-0.6 * s}`, leaves: `${leaf(-1)}${leaf(1)}` };
}

/** 덩굴 잎. 붙는 점이 원점이고 위로 뻗는다. 회전은 바깥에서 준다 */
const LEAF = 'M0 0C2.6-1.4 3.6-5 0-8C-3.6-5-2.6-1.4 0 0Z';

/** 반딧불이 제자리 둘레를 맴도는 길 세 가지(VineNav.astro의 @keyframes). 이웃끼리 같은 길을 돌지 않게 번갈아 준다 */
const FLY_KEYS = ['vn-ff-a', 'vn-ff-b', 'vn-ff-c'];
/** 마우스가 이 거리(px) 안으로 오면 반딧불이 끌리고, 많아야 이만큼(px) 옮겨 간다 */
const PULL_R = 160;
const PULL_MAX = 56;
/** 마우스가 띠 테두리에서 이 거리(px) 안으로 오면 테두리가 밝아지기 시작한다. 띠 위에 올라오면 가장 밝다 */
const EDGE_R = 120;
/** 밝아지는 테두리의 두께(px) */
const EDGE_W = 3;
/** 빛 점(지름 72px)의 가운데를 테두리에서 마우스 쪽으로 이만큼 밀어 둔다. 띠 폭(30px)보다 빛 점이 커서, 그대로 두면 반대쪽 테두리까지 비친다 */
const SPOT_OUT = 10;

/** 같은 수에는 늘 같은 0~1 값. 다시 그려도 반딧불 자리가 바뀌지 않게 Math.random 대신 쓴다 */
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

interface Fly {
  /** 띠 왼쪽 위 모서리에서 잰 제자리(px) */
  x: number;
  y: number;
  /** 마우스 쪽으로 끌리는 겹 */
  pull: HTMLElement;
}

export function mountVineNav(root: HTMLElement) {
  const rail = root.querySelector<HTMLElement>('[data-vn-rail]');
  const back = root.querySelector<SVGSVGElement>('[data-vn-back]');
  const grow = root.querySelector<HTMLElement>('[data-vn-grow]');
  const growIn = root.querySelector<HTMLElement>('[data-vn-grow-in]');
  const vineSvg = root.querySelector<SVGSVGElement>('[data-vn-vine]');
  const front = root.querySelector<SVGSVGElement>('[data-vn-front]');
  const tip = root.querySelector<HTMLElement>('[data-vn-tip]');
  const halo = root.querySelector<HTMLElement>('[data-vn-halo]');
  const flies = root.querySelector<HTMLElement>('[data-vn-flies]');
  const neon = root.querySelector<SVGSVGElement>('[data-vn-neon]');
  const edge = root.querySelector<HTMLElement>('[data-vn-edge]');
  // 테두리 빛은 마우스 쪽과 그 맞은편, 두 개씩이다(띠 가운데 세로줄을 기준으로 좌우 대칭)
  const spots = [...root.querySelectorAll<HTMLElement>('[data-vn-spot]')];
  const spills = [...root.querySelectorAll<HTMLElement>('[data-vn-spill]')];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-vn-k]')];
  if (!rail || !back || !grow || !growIn || !vineSvg || !front || !tip || !halo || !flies || !neon || !edge || spots.length !== 2 || spills.length !== 2 || buttons.length !== LAST + 1) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  let geo: Geometry | null = null;
  let nodes: SVGGElement[] = [];
  let states: NodeState[] = [];
  let nowK = -1;
  let wasDone = false;
  let labelsDone = false;
  let raf = 0;
  /** 책 격자 구역이 시작하는 스크롤 위치(vh). 크기가 바뀔 때만 다시 잰다 */
  let libT = Infinity;
  /** 페이지 끝 스크롤 위치(vh) */
  let endT = Infinity;
  let flyList: Fly[] = [];
  let pointer: { x: number; y: number } | null = null;
  let pullRaf = 0;

  function measure() {
    const vh = innerHeight / 100;
    const lib = document.getElementById('lib');
    endT = (document.documentElement.scrollHeight - innerHeight) / vh;
    libT = lib ? lib.offsetTop / vh : endT;
  }

  /* ---------- 그리기: 크기가 바뀔 때만 ---------- */
  function build() {
    // 화면에 보이는 크기(getBoundingClientRect)가 아니라 레이아웃 크기를 쓴다. 바깥에 크기 변환(scale)이 걸려도 그림이 어긋나지 않는다
    const cs = getComputedStyle(rail!);
    const w = parseFloat(cs.width);
    const h = parseFloat(cs.height);
    if (!(w >= 1 && h >= 1)) return;
    const compact = w < 28;
    const pad = compact ? 12 : 14;
    const gap = (h - 2 * pad) / LAST;
    const cx = w / 2;
    const amp = Math.min(4.5, w * 0.17);
    const r = compact ? 5 : 6;
    const y = (k: number) => h - pad - k * gap;
    geo = { w, h, pad, gap, cx, amp, y };

    for (const el of [back!, vineSvg!, neon!, front!]) {
      el.setAttribute('viewBox', `0 0 ${w} ${h}`);
      el.setAttribute('width', String(w));
      el.setAttribute('height', String(h));
      el.replaceChildren();
    }

    // 뒤: 아직 덩굴이 오르지 않은 길(가는 실)과 숲 입구의 땅
    back!.append(
      svg('line', { class: 'vn__guide', x1: cx, y1: y(LAST), x2: cx, y2: y(0) }),
      svg('path', { class: 'vn__ground', d: `M${cx - 8} ${y(0) + 6}Q${cx} ${y(0) + 3} ${cx + 8} ${y(0) + 6}` }),
    );

    // 덩굴: 지점마다 가운데를 지나도록 반 파장을 지점 간격에 맞춘다(지점 위에서 덩굴이 실과 교차한다)
    let d = '';
    for (let py = y(0); py >= y(LAST) - 0.01; py -= 1.5) {
      const u = (y(0) - py) / gap;
      d += `${d ? 'L' : 'M'}${(cx + amp * Math.sin(Math.PI * u)).toFixed(2)} ${py.toFixed(2)}`;
    }
    vineSvg!.append(svg('path', { class: 'vn__vine-glow', d }), svg('path', { class: 'vn__vine', d }));
    // 다 찼을 때 켜지는 네온관(시안 53): 같은 길에 넓고 옅은 번짐, 중간 빛, 밝은 심 세 획을 겹친다(filter 없이 빛 번짐을 낸다)
    neon!.append(
      svg('path', { class: 'vn__neon-bloom', d }),
      svg('path', { class: 'vn__neon-glow', d }),
      svg('path', { class: 'vn__neon-core', d }),
    );
    // 마우스 높이에서 양쪽이 밝아질 테두리(시안 57). 띠 모양 그대로의 가는 고리를 가림막으로 쓰고, 그 안에서 빛 두 점만 옮긴다.
    // 가림막은 알파만 쓰므로 획 색(white)은 화면에 나오지 않는다
    const ring =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect x="${EDGE_W / 2}" y="${EDGE_W / 2}" width="${w - EDGE_W}" height="${h - EDGE_W}" rx="${(w - EDGE_W) / 2}" fill="none" stroke="white" stroke-width="${EDGE_W}"/></svg>`;
    edge!.style.setProperty('--vn-ring', `url("data:image/svg+xml,${encodeURIComponent(ring)}")`);
    // 잎: 구간마다 덩굴이 가장 바깥으로 나간 자리에 한 장, 바깥 위쪽을 향해
    for (let k = 0; k < LAST; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const ly = y(k + 0.5);
      const lx = cx + side * amp;
      vineSvg!.append(svg('path', { class: 'vn__leaf', d: LEAF, transform: `translate(${lx} ${ly}) rotate(${side * 52}) scale(${compact ? 0.8 : 1})` }));
    }

    buildFlies(w, h, cx, pad, gap, y, compact);

    // 앞: 지점. 원판이 덩굴을 덮고 그 위에 씨앗을 올린다
    const sp = sprout(r);
    nodes = buttons.map((btn, k) => {
      const rk = k === 0 ? r * 0.8 : k === LAST ? r * 1.2 : r;
      const g = svg('g', { class: 'vn__node', transform: `translate(${cx} ${y(k)})` });
      g.append(
        svg('circle', { class: 'vn__disc', r: rk }),
        svg('circle', { class: 'vn__lit', r: rk }),
        svg('path', { class: 'vn__seed', d: almond(rk) }),
        svg('path', { class: 'vn__core', d: almond(rk) }),
      );
      const sg = svg('g', { class: 'vn__sprout' });
      sg.append(svg('path', { class: 'vn__stem', d: sp.stem }), svg('path', { class: 'vn__sprout-leaves', d: sp.leaves }));
      g.append(sg);
      if (k === LAST) {
        // 끝: 다 오르면 씨앗 위로 잎 세 장이 돋는다
        const crown = svg('g', { class: 'vn__crown', transform: `translate(0 ${-rk + 1})` });
        for (const a of [-40, 0, 40]) crown.append(svg('path', { class: 'vn__leaf', d: LEAF, transform: `rotate(${a}) scale(0.7)` }));
        g.prepend(crown);
      }
      btn.style.top = `${y(k)}px`;
      front!.append(g);
      return g;
    });
    states = [];
    nowK = -1;
    root.dataset.ready = '';
  }

  /** 반딧불의 제자리(띠 둘레)와, 다 찼을 때 떠오르기 시작할 가장 가까운 씨앗까지의 거리 */
  function buildFlies(w: number, h: number, cx: number, pad: number, gap: number, y: (k: number) => number, compact: boolean) {
    flies!.replaceChildren();
    flyList = [];
    const n = compact ? 6 : 9;
    for (let i = 0; i < n; i++) {
      const a = hash(i + 80);
      const b = hash(i + 120);
      // 띠는 화면 오른쪽 끝에서 16px(좁은 화면 8px) 안쪽에 있어서, 오른쪽에는 셋 중 하나만 띠에 붙여 두고 나머지는 왼쪽 넓은 곳에 둔다
      const side = i % 3 === 2 ? 1 : -1;
      const reach = side > 0 ? 2 + a * (compact ? 3 : 7) : 6 + a * (compact ? 10 : 16);      // v15: 왼쪽으로 8~42px 나가던 것을 6~22px로 줄였다(choi의 원본은 8 + a * 34). 띠에서 너무 멀리 떨어져 날았다
      const hx = cx + side * (w / 2 + reach);
      const hy = pad + ((i + 0.5 + (b - 0.5) * 0.7) / n) * (h - 2 * pad);
      const k = Math.max(0, Math.min(LAST, Math.round((y(0) - hy) / gap)));
      const el = document.createElement('span');
      el.className = 'vn__ff';
      el.style.cssText =
        `left:${hx.toFixed(1)}px;top:${hy.toFixed(1)}px;--sx:${(cx - hx).toFixed(1)}px;--sy:${(y(k) - hy).toFixed(1)}px;` +
        `--d:${(0.35 + i * 0.09).toFixed(2)}s;--k:${FLY_KEYS[i % 3]};--t:${(4.5 + a * 4).toFixed(1)}s;--b:${(1.6 + b * 1.8).toFixed(1)}s`;
      el.innerHTML = '<span class="vn__ff-pull"><span class="vn__ff-lift"><span class="vn__ff-wander"><span class="vn__ff-dot"></span></span></span></span>';
      flies!.append(el);
      flyList.push({ x: hx, y: hy, pull: el.firstElementChild as HTMLElement });
    }
    schedulePull();
  }

  /* ---------- 마우스를 따라: 반딧불이 끌리고, 테두리가 밝아진다 ----------
     반딧불은 가까울수록 많이 끌리고 커진다. 실제로 옮겨 가는 것은 CSS 전환이 늦게 따라붙어서, 마우스를 쫓아 날아오는 것처럼 보인다 */
  function pullFlies() {
    pullRaf = 0;
    const box = pointer && wasDone && !reduce.matches ? rail!.getBoundingClientRect() : null;
    lightEdge(box);
    for (const f of flyList) {
      let tf = '';
      if (box && pointer) {
        const dx = pointer.x - (box.left + f.x);
        const dy = pointer.y - (box.top + f.y);
        const dist = Math.hypot(dx, dy) || 1;
        const near = clamp01(1 - dist / PULL_R);
        if (near > 0) {
          const move = Math.min(dist * 0.65, PULL_MAX) * near;
          tf = `translate(${((dx / dist) * move).toFixed(1)}px, ${((dy / dist) * move).toFixed(1)}px) scale(${(1 + near * 0.8).toFixed(2)})`;
        }
      }
      if (f.pull.style.transform !== tf) f.pull.style.transform = tf;
    }
  }

  /** 띠 테두리에서 마우스에 가장 가까운 자리와, 띠 가운데 세로줄을 기준으로 그 맞은편 자리에 빛을 옮긴다.
   *  띠는 위아래가 반원인 알약 모양이라, 가운데 세로줄에서 마우스에 가장 가까운 점을 잡고
   *  그 점에서 마우스 쪽으로 반지름만큼 나간 자리가 테두리다. 맞은편은 그 자리를 좌우로 뒤집은 곳이다 */
  function lightEdge(box: DOMRect | null) {
    let near = 0;
    if (box && pointer && geo) {
      const { w, h, cx } = geo;
      const r0 = w / 2;
      // 화면에 보이는 크기로 잰 마우스 자리를 띠의 레이아웃 좌표로 옮긴다(바깥에 크기 변환이 걸려도 빛이 마우스 쪽에 맞는다)
      const px = ((pointer.x - box.left) * w) / box.width;
      const py = ((pointer.y - box.top) * h) / box.height;
      const sy = Math.max(r0, Math.min(h - r0, py));
      let dx = px - cx;
      let dy = py - sy;
      let d = Math.hypot(dx, dy);
      // 세로줄 바로 위에 있으면 방향이 없으므로 양옆(가로) 테두리를 밝힌다
      if (d < 0.5) [dx, dy, d] = [-1, 0, 1];
      const ex = cx + (dx / d) * (r0 + SPOT_OUT);
      const ey = sy + (dy / d) * (r0 + SPOT_OUT);
      near = clamp01(1 - Math.max(0, d - r0) / EDGE_R);
      // [마우스 쪽, 맞은편]. 맞은편은 가운데 세로줄(cx)을 기준으로 좌우만 뒤집는다
      [ex, 2 * cx - ex].forEach((x, i) => {
        const tf = `translate(${x.toFixed(1)}px, ${ey.toFixed(1)}px)`;
        spots[i].style.transform = tf;
        spills[i].style.transform = tf;
      });
    }
    // 멀리서도 빛이 알아보이게, 세기는 거리에 비례하지 않고 제곱근으로 빨리 차오른다
    const o = near > 0 ? Math.sqrt(near).toFixed(2) : '0';
    if (spots[0].style.opacity !== o) {
      for (const el of [...spots, ...spills]) el.style.opacity = o;
    }
  }

  function schedulePull() {
    if (!pullRaf) pullRaf = requestAnimationFrame(pullFlies);
  }

  // 손가락은 머물러 있는 자리가 없어서 끌림을 주지 않는다. 장면 쪽에서 이벤트를 멈춰도 받도록 붙잡는 단계에서 듣는다
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      pointer = { x: e.clientX, y: e.clientY };
      if (wasDone) schedulePull();
    },
    { passive: true, capture: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = null;
    schedulePull();
  });

  /* ---------- 진행: 스크롤할 때마다 ---------- */
  function update() {
    raf = 0;
    syncTimeline();
    if (!geo) return;
    syncTimeline();
    if (!labelsDone) readLabels();
    const vh = innerHeight / 100;
    const t = scrollY / vh;
    // 지점마다 덩굴 끝이 닿는 스크롤 위치. 시즌은 나무가 다 자라 내용이 시작될 때, 위에서 본 숲은 나무를 고를 수 있게 될 때,
    // 함께 읽은 책은 책이 다 떠올라 격자가 다 보일 때다(페이지 끝보다 앞이면 그 뒤로는 덩굴이 다 찬 채로 머문다)
    const libFull = Math.max(T_MAP + 1, Math.min(libT + LIB_EMERGE, endT));
    const anchors = [0, ...Array.from({ length: SEASONS }, (_, i) => A0(i)), T_MAP, libFull];

    // u: 지점 번호로 센 진행(0~12). 지점 사이는 그 구간의 스크롤 길이로 나눈다
    let u = LAST;
    for (let k = 0; k < LAST; k++) {
      if (t < anchors[k + 1]) {
        u = k + clamp01((t - anchors[k]) / (anchors[k + 1] - anchors[k]));
        break;
      }
    }

    // 덩굴 드러내기: 바깥 상자를 내린 만큼 안쪽을 올려서, 아래에서 shown 픽셀만 보이게 한다
    const { h, gap, cx, amp, y } = geo;
    const tipY = y(0) - u * gap;
    const shown = h - tipY;
    grow!.style.transform = `translate3d(0, ${(h - shown).toFixed(2)}px, 0)`;
    growIn!.style.transform = `translate3d(0, ${(shown - h).toFixed(2)}px, 0)`;

    // 자라는 끝의 빛
    const tipX = cx + amp * Math.sin(Math.PI * u);
    tip!.style.transform = `translate3d(${tipX.toFixed(2)}px, ${tipY.toFixed(2)}px, 0)`;
    tip!.style.opacity = u > 0.02 && u < LAST - 0.02 ? '1' : '0';

    // 지점 상태. 지점은 그리로 떠날 때 켜지고, 덩굴 끝은 도착해서 다 보일 때 닿는다(시즌과 같은 짜임)
    const si = seasonAt(t);
    const inLib = t >= Math.min(libT + LIB_ENTER, libFull);
    const risen = t >= T_RISE;
    // 다 찼다는 표시. 덩굴이 맨 위까지 오른 때다. 반딧불은 CSS가 이것을 보고 띄운다
    const done = t >= libFull;
    if (done !== wasDone) {
      wasDone = done;
      root.toggleAttribute('data-done', done);
      schedulePull();
    }
    for (let k = 0; k <= LAST; k++) {
      let s: NodeState;
      if (k === 0) s = t < T_S0 ? 'now' : 'past';
      else if (k === LAST) s = inLib ? 'now' : 'ahead';
      else if (k === MAP) s = inLib ? 'past' : risen ? 'now' : 'ahead';
      else s = si === k - 1 ? 'now' : si > k - 1 || risen ? 'past' : 'ahead';
      if (states[k] === s) continue;
      states[k] = s;
      nodes[k]?.setAttribute('data-state', s);
      if (s === 'now') buttons[k].setAttribute('aria-current', 'step');
      else buttons[k].removeAttribute('aria-current');
    }

    // 지금 지점의 빛. 지점이 바뀔 때만 옮긴다(옮기는 동안은 CSS 전환)
    const k = states.indexOf('now');
    if (k !== nowK) {
      nowK = k;
      if (k >= 0) halo!.style.transform = `translate3d(${cx}px, ${y(k)}px, 0)`;
      root.toggleAttribute('data-has-now', k >= 0);
    }
  }

  /** 시즌 이름은 kim의 점 버튼 제목(「시즌 1 · 협업」)을 그대로 쓴다. 장면이 먼저 돌아야 생긴다 */
  function readLabels() {
    const dots = document.querySelectorAll<HTMLButtonElement>('#dots button');
    if (dots.length < SEASONS) return;
    dots.forEach((dot, i) => {
      const btn = buttons[i + 1];
      const label = dot.title || `시즌 ${i + 1}`;
      btn.setAttribute('aria-label', label);
      const tag = btn.querySelector('.vn__tag');
      if (tag) tag.textContent = label;
    });
    labelsDone = true;
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(update);
  }

  /* ---------- 누르면 그 자리로 ---------- */
  buttons.forEach((btn, k) => {
    btn.addEventListener('click', () => {
      if (k === 0) {
        // 「처음으로」 버튼과 같다
        document.getElementById('jHome')?.click();
      } else if (k === MAP) {
        // kim의 「숲으로 보기」 버튼과 같다
        document.getElementById('jTop')?.click();
      } else if (k === LAST) {
        // 끝의 책 격자. 걸림 턱에 걸리지 않게 jumpTo로 간다
        const top = document.documentElement.scrollHeight - innerHeight;
        if (window.__books?.jumpTo) window.__books.jumpTo(top);
        else scrollTo({ top, behavior: 'instant' });
      } else {
        // 숨긴 시즌 점을 대신 누른다. 그 점이 index.js의 go(i)를 부른다
        document.querySelectorAll<HTMLButtonElement>('#dots button')[k - 1]?.click();
      }
    });
  });

  new ResizeObserver(() => {
    measure();
    build();
    update();
  }).observe(rail);
  addEventListener('scroll', schedule, { passive: true });
  // 책 격자 자리는 kim의 장면이 숲 길이(#spacer)를 정한 뒤에야 맞으므로, 다 불러온 뒤에도 한 번 더 잰다
  const remeasure = () => {
    measure();
    schedule();
  };
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
}
