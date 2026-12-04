/* 끝없는 책 격자(v15): 함께 읽은 책을 끝없이 이어 붙인 벽. 끌어서 둘러보고 눌러서 펼친다. v12에서 손가락 끌기가 끊기던 것을 고쳤다(아래 release).
   끊기지 않게 하는 장치
   - 고리 버퍼: 칸을 격자 좌표에 묶어 둔다. 격자가 한 칸을 넘어가도 가장자리 한 줄만 책이 바뀐다
   - 표지는 미리 해독해 둔 것만 넣고, 값이 달라진 칸만 스타일을 쓴다. 루프 안에서는 레이아웃을 읽지 않는다
   구조: layout(화면 → 칸 수) / place(칸의 자리·기울기) / render(스타일 쓰기) / 입력(끌기·휠·키) */
const CONFIG = {
  cell: { vw: 0.26, min: 92, max: 150, gapX: 0.2, gapY: 0.2, spare: 2 },   // 칸 너비 = 화면 폭 비율(최소·최대 px), 간격 = 칸 너비 비율
  travel: 2.2,             // 격자 구역 안에서 스크롤하는 길이 (화면 높이의 배수)
  emerge: 0.7,             // 이만큼 스크롤하는 동안 책이 떠오른다 (화면 높이의 배수)
  pull: 0.9,               // 페이지 스크롤이 격자를 위로 미는 정도
  live: 0.95,              // 이만큼 떠오른 뒤부터 만질 수 있다
  /* 돔: 가운데는 크고 또렷하게, 가장자리는 작아지며 뒤로 기운다. v12보다 조금 더 볼록하다
     pull = 가장자리가 가운데로 당겨지는 정도, shrink = 가장자리에서 작아지는 정도, tiltX·tiltY = 가장자리에서 뒤로 기우는 각(도), fade = 가장자리에서 옅어지는 정도 */
  dome: { pull: 0.15, shrink: 0.44, tiltX: 30, tiltY: 38, fade: 0.6 },
  /* 내려앉기: 책은 날아오지 않고 자기 자리 바로 위에서 내려와 놓인다 (한 점에서 흩어지면 벌레가 퍼지는 것처럼 보였다)
     veil = 종이 덮개가 다 덮이는 진행값, from = 첫 책이 놓이기 시작하는 진행값, span = 한 권이 놓이는 길이(길수록 이웃 책과 겹쳐 물결처럼 번진다),
     jitter = 칸마다 어긋나는 정도(완전한 동심원이 되지 않게), lift = 떠 있던 높이(칸 높이 비율), drift = 가운데 쪽으로 당겨져 있는 정도,
     big = 떠 있을 때의 크기, clear = 한 권의 구간 가운데 여기까지 또렷해진다(그 뒤로는 또렷한 채 내려앉는다),
     press·dip = 구간의 이 지점부터 살짝 눌렸다 돌아온다(눌리는 정도). 책이 종이에 닿는 느낌,
     follow = 스크롤을 따라가는 스프링의 빠르기(1/초). 속도가 0에서 서서히 올라가서 휠처럼 계단식으로 들어오는 스크롤이 끊겨 보이지 않는다 */
  rise: { veil: 0.34, from: 0.14, span: 0.58, jitter: 0.08, lift: 0.16, drift: 0.04, big: 1.06, clear: 0.6, press: 0.72, dip: 0.015, follow: 9 },
  warm: 6,                 // 미리 준비할 때 한 번에 표지를 푸는 칸 수
  drag: { mouse: 6, touch: 8, rest: 90, blend: 0.5 },
  glide: { decay: 0.95, stop: 0.01, max: 3.2 },      // max = 미끄러지는 속도의 상한(px/ms). 세게 튕겨도 한 프레임에 여러 줄의 표지가 바뀌지 않게
  wheel: { line: 32, follow: 14 },
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (v, a, b) => clamp((v - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);      // 천천히 출발해 천천히 앉는다
const rand = seed => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (n, m) => ((n % m) + m) % m;

export function createBookGrid({ section, library, reduce, onPick }) {
  const stage = section.querySelector('.lib__stage'), veilEl = section.querySelector('.lib__veil'), grid = section.querySelector('.lib__grid'), now = section.querySelector('.lib__now');
  const books = library.books, cells = [];
  let vw = 0, vh = 0, top = 0, travel = 0, W = 0, H = 0, pitchX = 0, pitchY = 0, cols = 0, rows = 0;
  let ox = 0, oy = 0, tx = 0, ty = 0, vx = 0, vy = 0, key = '', veil = 0, rise = 0, riseV = 0, lastSy = 0, live = false, shown = false, paused = false, centre = null, keys = false;
  section.style.height = `${(CONFIG.travel + 1) * 100}vh`;      // 격자는 감추지 않고 칸만 안 보이게 둔다(아래 warm): 닿는 순간에 칸을 만들고 표지를 풀면 프레임이 멎는다

  // 격자 좌표 → 책. 이웃한 칸에 같은 책이 오지 않게 엇갈린다
  const bookAt = (gc, gr) => books[mod(gc * 7 + gr * 11 + (mod(gc, 2) ? 3 : 0), books.length)];

  function makeCell() {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'lib__cell'; el.tabIndex = -1;
    const img = document.createElement('img'); img.alt = ''; img.decoding = 'sync'; img.draggable = false; el.appendChild(img);
    const c = { el, img, gc: NaN, gr: NaN, seed: 0, book: null, t: '', o: -1, off: true, px: 0, py: 0, s: 1, rx: 0, ry: 0 };
    el._cell = c; el.style.visibility = 'hidden'; grid.appendChild(el);
    return c;
  }

  function layout() {
    vw = stage.clientWidth; vh = stage.clientHeight; top = section.offsetTop; travel = section.offsetHeight - vh;
    const C = CONFIG.cell;
    W = clamp(vw * C.vw, C.min, C.max); H = W * library.ratio; pitchX = W * (1 + C.gapX); pitchY = H + W * C.gapY;
    cols = Math.ceil(vw / pitchX) + C.spare; cols += cols % 2;      // 홀수 열이 반 칸 내려가므로 고리가 맞물리려면 열 수가 짝수여야 한다
    rows = Math.ceil(vh / pitchY) + C.spare;
    while (cells.length < cols * rows) cells.push(makeCell());
    cells.forEach((c, i) => { c.gc = c.gr = NaN; c.t = ''; c.o = -1; c.off = true; c.el.style.visibility = 'hidden'; c.el.hidden = i >= cols * rows; });
    grid.style.setProperty('--cw', W.toFixed(1) + 'px'); grid.style.setProperty('--ch', H.toFixed(1) + 'px');
    key = '';
  }

  function setBook(c, book) {
    c.book = book;
    const cover = library.cover(book);
    if (cover.img) c.img.src = cover.url;
    else { c.img.removeAttribute('src'); c.el.style.backgroundColor = book.tint; cover.ready.then(() => { if (c.book === book) c.img.src = cover.url; }); }
  }

  // 칸 하나의 자리: 가운데는 크고 또렷하게, 가장자리는 작아지며 뒤로 기운다.
  // p = 이 칸이 놓인 정도. 가운데 칸부터 놓이고 바깥으로 번진다. 다 놓이면(p = 1) 돔 위의 제자리다
  function place(c, x, y, emerge) {
    const D = CONFIG.dome, R = CONFIG.rise, cx = x + W / 2 - vw / 2, cy = y + H / 2 - vh / 2;
    const nx = cx / (vw / 2 + pitchX), ny = cy / (vh / 2 + pitchY), r2 = Math.min(1, nx * nx + ny * ny), r = Math.sqrt(r2);
    const delay = R.from + r * (1 - R.from - R.span - R.jitter) + c.seed * R.jitter;
    const p = range(emerge, delay, delay + R.span), e = smoother(p), k = (1 - D.pull * r2) * (1 - R.drift * (1 - e));
    const press = Math.sin(Math.PI * range(p, R.press, 1)) * R.dip;      // 닿으며 살짝 눌렸다 돌아온다
    c.px = vw / 2 - W / 2 + cx * k; c.py = vh / 2 - H / 2 + cy * k - (1 - e) * R.lift * H;      // 제자리보다 위에 떠 있다가 내려온다
    c.s = (1 - D.shrink * r2) * (lerp(R.big, 1, e) - press); c.rx = ny * D.tiltX; c.ry = -nx * D.tiltY;
    c.a = smooth(range(p, 0, R.clear)) * (1 - D.fade * r2 * r2);      // 내려앉기 전에 먼저 또렷해진다
    return r2;
  }

  function render(c) {
    if (c.a < 0.01) { if (!c.off) { c.off = true; c.el.style.visibility = 'hidden'; } return; }
    if (c.off && !c.held) { c.off = false; c.el.style.visibility = 'visible'; }
    const t = `translate3d(${c.px.toFixed(1)}px,${c.py.toFixed(1)}px,0) rotateX(${c.rx.toFixed(1)}deg) rotateY(${c.ry.toFixed(1)}deg) scale(${c.s.toFixed(3)})`;
    if (t !== c.t) { c.t = t; c.el.style.transform = t; }
    const o = Math.round(c.a * 100) / 100;
    if (o !== c.o) { c.o = o; c.el.style.opacity = o; }
  }

  function hide() { shown = false; setLive(false); veil = 0; rise = riseV = 0; veilEl.style.opacity = 0; key = ''; for (const c of cells) if (!c.off) { c.off = true; c.el.style.visibility = 'hidden'; } }

  // 칸을 격자 좌표에 묶고(새로 들어온 칸만 책이 바뀐다) 칸마다 each를 부른다. X·Y = 격자의 왼쪽 위가 화면에서 벗어난 거리
  function bind(X, Y, each) {
    const baseC = Math.floor(X / pitchX);
    for (let i = 0; i < cols; i++) {
      const gc = baseC + i - 1, shift = mod(gc, 2) ? pitchY / 2 : 0, baseR = Math.floor((Y - shift) / pitchY), x = gc * pitchX - X, col = mod(gc, cols) * rows;
      for (let j = 0; j < rows; j++) {
        const gr = baseR + j - 1, c = cells[col + mod(gr, rows)];
        if (c.gc !== gc || c.gr !== gr) { c.gc = gc; c.gr = gr; c.seed = rand(gc * 13 + gr * 29); setBook(c, bookAt(gc, gr)); }
        each && each(c, x, gr * pitchY + shift - Y);
      }
    }
  }

  /* 미리 준비: 격자에 닿기 전에, 한가한 때에 칸마다 책을 배정하고 표지를 풀어 둔다.
     닿는 순간에 표지 수십 장을 한꺼번에 풀면 책이 놓이기 시작하는 바로 그 프레임이 멎는다 */
  const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 600 }) : setTimeout(fn, 60));
  let warming = 0;
  function warm() {
    const run = ++warming;
    library.preload().then(() => {
      if (run !== warming || shown || !cols) return;
      bind(ox - (vw - W) / 2, oy - (vh - H) / 2);
      const todo = cells.filter(c => !c.el.hidden && c.img.getAttribute('src'));
      const step = () => { if (run !== warming) return; for (const c of todo.splice(0, CONFIG.warm)) c.img.decode().catch(() => {}); if (todo.length) idle(step); };
      idle(step);
    });
  }


  // 매 프레임. 돌려주는 값은 종이 덮개가 숲을 덮은 정도(0~1): 다 덮이면 숲은 그리지 않아도 된다
  function update(dt) {
    const sy = scrollY - top, was = lastSy; lastSy = sy;
    if (!cols) return 0;
    if (sy <= 0) {
      // 격자 구역 위로 벗어났다. 스크롤로 올라왔으면 덜 가라앉은 만큼 마저 가라앉히고, 멀리서 건너뛰었으면(숲으로 돌아가기) 바로 치운다
      if (!shown) return 0;
      if (reduce || rise < 0.001 || was > vh * 0.25) { hide(); return 0; }
    }
    if (!shown) { shown = true; warming++; }
    if (paused) return veil;
    const scrolled = clamp(sy, 0, travel), goal = reduce ? 1 : range(scrolled / vh, 0, CONFIG.emerge), ms = dt * 1000;
    // 스크롤 위치가 목표이고, 화면에 쓰는 값은 그 목표를 시간으로 따라간다 (스크롤은 건드리지 않는다)
    if (reduce) rise = goal;
    else {      // 임계 감쇠 스프링: 목표가 바뀌어도 속도가 이어진다 (지수 감쇠는 목표가 바뀌는 순간 가장 빨라서 휠의 계단이 그대로 보였다)
      const w = CONFIG.rise.follow; riseV += ((goal - rise) * w * w - 2 * w * riseV) * dt; rise = clamp(rise + riseV * dt);
      if (Math.abs(goal - rise) < 0.0005 && Math.abs(riseV) < 0.002) { rise = goal; riseV = 0; }
    }
    const emerge = rise;
    if (!ptr || !ptr.drag) {
      if (vx || vy) { tx += vx * ms; ty += vy * ms; const d = Math.pow(CONFIG.glide.decay, ms / 16.7); vx *= d; vy *= d; if (Math.hypot(vx, vy) < CONFIG.glide.stop) vx = vy = 0; }
      const f = reduce ? 1 : Math.min(1, dt * CONFIG.wheel.follow); ox += (tx - ox) * f; oy += (ty - oy) * f;
      if (Math.abs(tx - ox) < 0.05) ox = tx; if (Math.abs(ty - oy) < 0.05) oy = ty;
    }
    const X = ox - (vw - W) / 2, Y = oy + scrolled * CONFIG.pull - (vh - H) / 2;
    const next = `${X.toFixed(1)},${Y.toFixed(1)},${emerge.toFixed(3)}`;
    if (next === key) return veil;
    key = next;
    const v = smooth(range(emerge, 0, CONFIG.rise.veil));
    if (v !== veil) { veil = v; veilEl.style.opacity = v.toFixed(3); }
    setLive(emerge > CONFIG.live);
    let best = 2, mid = null;
    bind(X, Y, (c, x, y) => { const r2 = place(c, x, y, emerge); if (r2 < best) { best = r2; mid = c; } render(c); });
    if (mid !== centre) { if (centre) centre.el.removeAttribute('data-mid'); centre = mid; if (keys && mid) { mid.el.setAttribute('data-mid', ''); now.textContent = mid.book.title; } }
    return veil;
  }

  function setLive(on) { if (on === live) return; live = on; stage.toggleAttribute('data-live', on); if (!on) { vx = vy = 0; ptr = null; } }
  function pick(c) {
    if (!c || !c.book || !live) return;
    vx = vy = 0; tx = ox; ty = oy;
    onPick(c.book, {
      rect: () => ({ x: c.px + W / 2, y: c.py + H / 2, w: W * c.s, rx: c.rx, ry: c.ry, a: c.a }),      // a = 칸의 옅음. 덮인 책이 돌아올 때 이 옅음에 맞춰 온다
      hide: () => { c.held = true; c.off = true; c.el.style.visibility = 'hidden'; },
      show: () => { c.held = false; c.off = false; c.el.style.visibility = 'visible'; },
    });
  }

  /* 입력: 끌기(마우스도 손가락도 사방·대각선), 가로 휠, 방향키
     손가락: 책이 다 떠오른 뒤(data-live)에는 위아래 쓸기도 격자를 움직인다(library.css의 touch-action: none).
     이 화면은 책으로 가득 차 빈 곳이 없어서 "빈 곳을 쓸면 페이지가 스크롤된다"를 지킬 자리가 없다.
     숲으로 돌아가는 길은 바로 가기의 '숲으로 보기' 단추다(격자 밖에 있다). 다 떠오르기 전에는 지금처럼 쓸면 페이지가 스크롤된다 */
  let ptr = null, quiet = false;
  const hush = () => { quiet = true; setTimeout(() => { quiet = false; }, 0); };      // 끌고 난 직후나 미끄러짐을 멈춘 누름은 책을 열지 않는다
  stage.addEventListener('pointerdown', e => {
    if (!live || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, drag: false, touch: e.pointerType !== 'mouse', glide: Math.hypot(vx, vy) > 0.05 };
    vx = vy = 0; tx = ox; ty = oy; setKeys(false);
  });
  stage.addEventListener('pointermove', e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    if (!ptr.drag) {
      const D = CONFIG.drag;
      if (Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) <= (ptr.touch ? D.touch : D.mouse)) return;
      ptr.drag = true; stage.setAttribute('data-drag', ''); try { stage.setPointerCapture(e.pointerId); } catch {}
      ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.lt = e.timeStamp; return;
    }
    const dx = e.clientX - ptr.lx, dy = e.clientY - ptr.ly, ms = Math.max(1, e.timeStamp - ptr.lt), B = CONFIG.drag.blend, M = CONFIG.glide.max;
    tx -= dx; ty -= dy; ox = tx; oy = ty;
    vx = lerp(vx, -dx / ms, B); vy = lerp(vy, -dy / ms, B);
    const sp = Math.hypot(vx, vy); if (sp > M) { vx *= M / sp; vy *= M / sp; }
    ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.lt = e.timeStamp;
  });
  const release = e => {
    // 손가락은 처음 닿은 책 칸이 포인터를 잡고 있다. 끌기 시작할 때 무대가 포인터를 넘겨받으면 그 칸에서 lostpointercapture가 나서 여기까지 올라오는데,
    // 그것을 손을 뗀 것으로 받으면 끌기가 시작하자마자 끝난다(v12에서 휴대폰으로 끌리지 않던 까닭). 무대 자신이 잃었을 때만 끝낸다
    if (e.type === 'lostpointercapture' && e.target !== stage) return;
    if (!ptr || (e.pointerId !== undefined && e.pointerId !== ptr.id)) return;
    if (ptr.drag) { stage.removeAttribute('data-drag'); if (reduce || e.timeStamp - ptr.lt > CONFIG.drag.rest || e.type !== 'pointerup') vx = vy = 0; hush(); }
    else if (ptr.glide) hush();
    ptr = null;
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(ev, release);
  grid.addEventListener('click', e => { if (quiet) return; const el = e.target.closest('.lib__cell'); if (el) pick(el._cell); });
  stage.addEventListener('wheel', e => {
    if (!live) return;
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
    if (!dx) return;      // 세로 휠은 페이지 스크롤이다
    e.preventDefault(); vx = vy = 0; tx += dx * (e.deltaMode === 1 ? CONFIG.wheel.line : 1);
  }, { passive: false });
  function setKeys(on) { if (keys === on) return; keys = on; if (centre) centre.el.toggleAttribute('data-mid', on); }
  stage.addEventListener('keydown', e => {
    if (!live || e.target !== stage) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setKeys(true); vx = vy = 0; tx += (e.key === 'ArrowRight' ? 1 : -1) * pitchX; }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setKeys(true); pick(centre); }
  });
  stage.addEventListener('blur', () => setKeys(false));

  addEventListener('resize', () => { layout(); warm(); });
  layout(); warm();

  return { update, layout, setPaused(on) { paused = on; vx = vy = 0; tx = ox; ty = oy; if (!on) key = ''; }, get veil() { return veil; }, get rise() { return rise; } };
}
