/* 펼쳐지는 책(v15): 닫힌 책이 온 자리에서 가운데로 오고, 앞표지가 책등을 축으로 넘어가며 펼쳐진다.
   나무의 책과 격자의 책이 같이 쓴다. 움직이는 속성은 transform과 opacity뿐이다.
   v12와 다른 점
   - 왼쪽 쪽에는 책 제목과 주제, 오른쪽 쪽에는 이야기 보따리만 둔다. 좁은 화면에서는 한 쪽에 위아래로 놓는다
   - 넘기기는 같은 시즌 안에서만 한다. 화살표는 책 바깥 좌우에 있고, 첫 책과 마지막 책에서는 꺼진다
   - 넘기면 쪽이 아니라 책이 바뀐다. 그래서 낱장을 넘기지 않고, 책을 덮어 옆으로 빼고 옆의 책을 들여와 펼친다(아래 turn)
   - 덮기: ESC, 오른쪽 위 X, 책 바깥을 누르기 */
const CONFIG = {
  wide: 720,                 // 이 폭부터 두 쪽으로 펼친다. 좁으면 표지가 넘어가 빠지고 한 쪽만 남는다
  size: { wide: [0.34, 400, 0.74], narrow: [0.9, 440, 0.76] },      // [화면 폭 비율, 최대 px, 화면 높이 비율]
  fly: 420, open: 620, shut: 420, back: 360, fade: 200,
  hold: 300,                 // 가운데에 온 책이 펼쳐지기 전에 표지를 보여 주는 시간(ms). 어떤 책을 골랐는지 알아볼 틈을 준다
  /* 책 바꾸기: 덮기(shut) → 옆의 책과 자리 바꾸기(ms) → 표지를 보여 주는 틈(hold) → 펼치기(open). 처음 펼칠 때보다 조금씩 짧다(여러 권을 이어서 넘기므로).
     shift = 옆으로 비켜나는 거리(책 폭의 배수), tilt = 비켜나며 도는 각도, scale = 비켜난 책의 크기 */
  swap: { shut: 280, ms: 340, hold: 100, open: 440, shift: 0.7, tilt: 14, scale: 0.94, ease: 'cubic-bezier(.3,.7,.2,1)' },
  ease: { fly: 'cubic-bezier(.2,.75,.2,1)', turn: 'cubic-bezier(.45,.05,.2,1)' },
  swipe: 44,
};

const ICON = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

const TEMPLATE = `
<div class="bk-scrim"></div>
<div class="bk-ghost" aria-hidden="true"><img alt="" draggable="false"></div>
<div class="bk">
  <div class="bk__shadow"></div>
  <div class="bk__right"></div>
  <div class="bk__shade"></div>
  <div class="bk__cover"><div class="bk__front"><img alt="" draggable="false"></div><div class="bk__inner"></div></div>
</div>
<button type="button" class="bk-btn bk-btn--prev" data-turn="-1" aria-label="이 시즌의 이전 책">${ICON.prev}</button>
<button type="button" class="bk-btn bk-btn--next" data-turn="1" aria-label="이 시즌의 다음 책">${ICON.next}</button>
<p class="bk-count" aria-live="polite"></p>
<button type="button" class="bk-btn bk-btn--close" data-close aria-label="책 덮기">${ICON.close}</button>`;

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tf = (x, y, rx = 0, ry = 0, s = 1) => `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) scale(${s.toFixed(4)})`;
const turned = deg => `translateZ(1px) rotateY(${deg}deg)`;
// 바닥 그림자의 너비: 덮인 책은 한 쪽(1), 넓은 화면에서 펼친 책은 두 쪽(2). 책등 반대쪽(오른쪽 변)을 기준으로 왼쪽으로 넓어진다
const under = k => `translateZ(-2px) scaleX(${k})`;

// onTurn(book) = 다른 책으로 넘겼을 때 부른다. 그 책의 출발 자리를 돌려주면 덮을 때 그리로 돌아간다(나무에서 꺼낸 책일 때)
export function createBookView({ dialog, library, reduce, onOpen, onClose, onTurn }) {
  dialog.innerHTML = TEMPLATE;
  const $ = q => dialog.querySelector(q);
  const scrim = $('.bk-scrim'), bk = $('.bk'), shadow = $('.bk__shadow'), right = $('.bk__right'), shade = $('.bk__shade');
  const ghost = $('.bk-ghost'), ghostImg = $('.bk-ghost img');      // 책을 바꿀 때 빠져나가는 책(덮인 표지). 책은 하나(.bk)뿐이라, 나가는 책과 들어오는 책을 함께 보이려면 한 장이 더 있어야 한다
  const cover = $('.bk__cover'), front = $('.bk__front img'), inner = $('.bk__inner');
  const prev = $('.bk-btn--prev'), next = $('.bk-btn--next'), count = $('.bk-count'), chrome = [prev, next, count, $('.bk-btn--close')];
  let state = 'closed', wantClose = false, cur = null, first = null, src = null, w = 0, h = 0, wide = true, T = null, solo = false;      // solo = 이 책만 본다(같은 시즌의 다른 책으로 넘기지 않는다). 모든 시즌이 섞인 격자에서 펼쳤을 때
  let queued = 0;      // 책을 바꾸는 동안 또 넘기라고 한 방향(-1, 1). 0이면 없다

  function size() {
    wide = innerWidth >= CONFIG.wide;
    const [fw, max, fh] = wide ? CONFIG.size.wide : CONFIG.size.narrow;
    w = Math.round(Math.min(innerWidth * fw, max, innerHeight * fh / library.ratio)); h = Math.round(w * library.ratio);
    dialog.style.setProperty('--bw', w + 'px'); dialog.style.setProperty('--bh', h + 'px');
    dialog.toggleAttribute('data-wide', wide);
    T = { closed: tf(-w / 2, 0), open: wide ? tf(0, 0) : tf(-w / 2, 0) };
    return { w, h };
  }

  // 문장은 docs/seasons.md 의 것: 회차 문단과 이야기 보따리는 다듬어 쓴 글이라 누군가의 말처럼 따옴표로 싸지 않는다
  // 책 정보(제목·주제): 넓은 화면에서는 왼쪽 쪽, 좁은 화면에서는 한 쪽의 위쪽
  const infoHTML = b => `
    <section class="bk__sec">
      <p class="bk__small">시즌 ${b.info.no} · ${b.meeting}번째 모임 · ${b.date}${b.planned ? ' · 예정' : ''}</p>
      <h2 class="bk__title" tabindex="-1">${esc(b.title)}</h2>
      <p class="bk__small">${esc(b.author)}</p>
    </section>
    ${b.hope ? `<section class="bk__sec"><h3 class="bk__label">주제</h3><p class="bk__text">${esc(b.hope)}</p></section>` : ''}`;
  // 이야기 보따리: 넓은 화면에서는 오른쪽 쪽, 좁은 화면에서는 한 쪽의 아래쪽
  const talksHTML = b => b.talks.length
    ? `<section class="bk__sec"><h3 class="bk__label">이야기 보따리</h3><ul class="bk__talks">${b.talks.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>`
    : `<section class="bk__sec"><h3 class="bk__label">이야기 보따리</h3><p class="bk__text">${b.planned ? '아직 열리지 않은 모임이에요. 이날의 이야기는 모임 뒤에 채워집니다.' : '이날의 이야기 보따리는 아직 정리되지 않았어요.'}</p></section>`;
  const rightHTML = b => `<div class="bk__page">${wide ? '' : infoHTML(b)}${talksHTML(b)}</div>`;
  const leftHTML = b => `<div class="bk__page">${infoHTML(b)}</div>`;

  const shelfOf = b => library.shelf(b.season);
  function setCover(b) { const c = library.cover(b); front.src = c.url || c.canvas.toDataURL(); }
  // 책 바깥의 것(표지, 단추, 위치 표시)과 쪽의 내용을 채운다
  function chromeFor(b) {
    setCover(b);
    const shelf = shelfOf(b), i = shelf.indexOf(b);
    prev.disabled = i <= 0; next.disabled = i >= shelf.length - 1;
    count.textContent = `${i + 1} / ${shelf.length}`;
    dialog.setAttribute('aria-label', `${b.title}, 시즌 ${b.info.no} ${b.info.name}`);
  }
  function fill(b) { right.innerHTML = rightHTML(b); inner.innerHTML = wide ? leftHTML(b) : ''; right.scrollTop = inner.scrollTop = 0; chromeFor(b); }
  const focusTitle = () => { const t = dialog.querySelector('.bk__cover .bk__title, .bk__right .bk__title'); t && t.focus({ preventScroll: true }); };

  // 끝 모양을 먼저 인라인으로 써 두고 움직임을 얹는다: 움직임이 끝나면 인라인 값이 그대로 남는다
  function play(el, frames, duration, easing = 'linear') { return el.animate(frames, { duration, easing }).finished.catch(() => {}); }
  function fromRect(r) { return tf(r.x - innerWidth / 2 - w / 2, r.y - innerHeight / 2, r.rx || 0, r.ry || 0, r.w / w); }
  const far = r => Math.abs(r.x - innerWidth / 2) + Math.abs(r.y - innerHeight / 2) > 4 || Math.abs(r.w - w) > 4;

  const wait = ms => new Promise(res => setTimeout(res, ms));
  const frame = () => new Promise(res => { requestAnimationFrame(res); setTimeout(res, 60); });      // 다음 프레임까지. 탭이 가려져 프레임이 오지 않아도 멈춰 있지 않게 시간으로도 푼다
  const coverReady = b => Promise.race([library.cover(b).ready, wait(300)]);
  function pose(open) {
    bk.style.transform = open ? T.open : T.closed;
    cover.style.transform = turned(open ? -180 : 0);
    shadow.style.transform = under(open && wide ? 2 : 1);
    cover.style.opacity = open && !wide ? 0 : 1;
    shade.style.opacity = open ? 0.4 : 1;
  }
  // 화살표·위치·닫기는 책 바깥에 있다. 처음 펼칠 때 나타나고 덮을 때 사라진다. 책을 바꾸는 동안에는 그대로 둔다(책 모양과 따로 다루는 까닭)
  const showChrome = on => { for (const el of chrome) el.style.opacity = on ? 1 : 0; };
  const fadeChrome = (to, ms) => { showChrome(!!to); return Promise.all(chrome.map(el => play(el, [{ opacity: 1 - to }, { opacity: to }], ms))); };
  // 덮인 책 ↔ 펼친 책: 앞표지가 책등을 축으로 넘어간다. 처음 펼칠 때·덮을 때·책을 바꿀 때 모두 이 둘을 쓴다
  function spread(ms) {
    pose(true);
    return Promise.all([
      play(bk, [{ transform: T.closed }, { transform: T.open }], ms, CONFIG.ease.turn),
      play(cover, wide ? [{ transform: turned(0) }, { transform: turned(-180) }] : [{ transform: turned(0), opacity: 1 }, { opacity: 1, offset: 0.5 }, { transform: turned(-180), opacity: 0 }], ms, CONFIG.ease.turn),
      play(shade, [{ opacity: 1 }, { opacity: 0.4 }], ms),
      wide && play(shadow, [{ transform: under(1) }, { transform: under(2) }], ms, CONFIG.ease.turn),
    ]);
  }
  function shut(ms) {
    pose(false);
    return Promise.all([
      play(bk, [{ transform: T.open }, { transform: T.closed }], ms, CONFIG.ease.turn),
      play(cover, wide ? [{ transform: turned(-180) }, { transform: turned(0) }] : [{ transform: turned(-180), opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: turned(0), opacity: 1 }], ms, CONFIG.ease.turn),
      play(shade, [{ opacity: 0.4 }, { opacity: 1 }], ms),
      wide && play(shadow, [{ transform: under(2) }, { transform: under(1) }], ms, CONFIG.ease.turn),
    ]);
  }

  async function open(book, source, opts = {}) {
    if (state !== 'closed') return;
    state = 'opening'; cur = first = book; src = source || null; queued = 0;
    solo = !!opts.solo; dialog.toggleAttribute('data-solo', solo);      // 넘기기 단추와 위치 표시는 books.css가 감춘다
    size();
    await coverReady(book);
    fill(book);
    dialog.showModal(); onOpen && onOpen(book);
    right.scrollTop = inner.scrollTop = 0;      // 닫혀 있는 동안에는 스크롤 위치를 바꿀 수 없어서(fill의 것은 먹지 않는다), 열고 나서 맨 위로 올린다. 읽다 만 자리는 남기지 않는다
    if (reduce) {
      pose(true); showChrome(true); src && src.hide && src.hide();
      await play(dialog, [{ opacity: 0 }, { opacity: 1 }], CONFIG.fade);
    } else {
      pose(false); showChrome(false);
      const r = src && src.rect && src.rect();
      src && src.hide && src.hide();
      play(scrim, [{ opacity: 0 }, { opacity: 1 }], CONFIG.fly);
      if (r && far(r)) await play(bk, [{ transform: fromRect(r) }, { transform: T.closed }], CONFIG.fly, CONFIG.ease.fly);
      else if (!r) await play(bk, [{ transform: tf(-w / 2, 36, 0, 0, 0.92), opacity: 0 }, { transform: T.closed, opacity: 1 }], CONFIG.fly, CONFIG.ease.fly);
      if (!wantClose) await wait(CONFIG.hold);      // 표지를 잠깐 보여 준 뒤 펼친다. 그 사이에 덮으라고 했으면 기다리지 않는다
      await Promise.all([spread(CONFIG.open), fadeChrome(1, CONFIG.open)]);
    }
    state = 'open';
    if (wantClose) return close();
    focusTitle();
  }

  async function close() {
    if (state === 'opening' || state === 'turning') { wantClose = true; return; }      // 움직이는 중에 덮으라고 하면 끝난 뒤에 덮는다
    if (state !== 'open') return;
    state = 'closing';
    if (reduce) await play(dialog, [{ opacity: 1 }, { opacity: 0 }], CONFIG.fade);
    else await Promise.all([shut(CONFIG.shut), fadeChrome(0, CONFIG.fade)]);
    await leave();
  }

  // 덮인 책을 치운다: 막을 걷으며 책이 온 자리로 돌아가고(온 자리가 없으면 옅어지고), 대화 상자를 닫는다
  async function leave() {
    state = 'closing'; wantClose = false; queued = 0;
    const r = cur === first && src && src.rect ? src.rect() : null;      // 다른 책으로 넘긴 뒤에는 온 자리로 날아가지 않는다
    const fly = !reduce && r && far(r);
    if (!reduce) {
      scrim.style.opacity = 0;
      const out = play(scrim, [{ opacity: 1 }, { opacity: 0 }], CONFIG.back);
      if (fly) {
        // 돌아갈 자리(격자의 칸)는 그림자가 없는 평평한 표지이고 가장자리 칸은 옅다(r.a). 날아가는 동안 그 모습에 맞춰 두어야 칸으로 바뀌는 순간이 튀지 않는다
        const a = r.a == null ? 1 : r.a, to = fromRect(r), dim = a < 0.99;
        bk.style.transform = to; shadow.style.opacity = 0; if (dim) bk.style.opacity = a;
        play(shadow, [{ opacity: 1 }, { opacity: 0 }], CONFIG.back);
        await play(bk, dim ? [{ transform: T.closed, opacity: 1 }, { transform: to, opacity: a }] : [{ transform: T.closed }, { transform: to }], CONFIG.back, CONFIG.ease.fly);
      }
      else if (!r) { bk.style.opacity = 0; await play(bk, [{ opacity: 1 }, { opacity: 0 }], CONFIG.back); }
      else await out;
    }
    src && src.show && src.show();
    /* 격자로 돌아간 책: 도착한 프레임에는 칸을 보이고 책을 감추기만 한다. 대화 상자 닫기(최상위 층 해제, :has() 다시 계산, 포커스 되돌리기)와
       격자 다시 돌리기를 같은 프레임에 몰면 그 한 프레임이 길어져 덮는 끝에서 멈칫했다. 한 프레임씩 나눠서 한다 */
    if (fly) { bk.style.opacity = 0; await frame(); }
    dialog.close(); bk.style.opacity = ''; scrim.style.opacity = ''; shadow.style.opacity = '';
    if (fly) await frame();
    state = 'closed';
    const s = src; src = cur = first = null;
    s && s.done && s.done(); onClose && onClose();
  }

  // 넘긴 책을 '처음 펼친 책'으로 다시 잡는다: 나무에서 꺼낸 책이면 나무 쪽도 그 책으로 바뀌어, 덮을 때 방금 본 책이 제자리로 돌아간다
  function retarget(book) {
    const next = src && onTurn ? onTurn(book) : null;
    if (next) { src = next; first = book; }
  }

  /* 책 바꾸기: 지금 책을 덮고 → 넘기는 쪽으로 비켜 보내며 옆의 책을 들여오고 → 표지를 잠깐 보여 준 뒤 펼친다.
     초판은 낱장이 책등을 축으로 넘어갔는데, 그러면 같은 책의 다음 쪽으로 읽혔다. 실제로 바뀌는 것은 책이라 책이 바뀌는 모습으로 고쳤다.
     처음 펼칠 때(표지를 보여 주고 펼친다)와 같은 순서라, 어떤 책으로 바뀌었는지 표지로 먼저 알아본다.
     같은 시즌의 책 사이에서만 넘긴다. 끝에서는 더 넘어가지 않는다 */
  const neighbor = dir => { const shelf = shelfOf(cur); return shelf[shelf.indexOf(cur) + dir]; };
  async function turn(dir) {
    if (solo) return;
    if (state === 'turning') { queued = dir; return; }      // 바꾸는 중에 또 넘기라고 하면 버리지 않고 기억해 둔다(아래에서 이어서 바꾼다)
    if (state !== 'open') return;
    let to = neighbor(dir);
    if (!to) return;
    if (reduce) { cur = to; fill(to); retarget(to); focusTitle(); return; }
    state = 'turning'; queued = 0;
    const S = CONFIG.swap;
    // 비켜난 책의 자리: k = 1이면 오른쪽, -1이면 왼쪽. 가운데 쪽으로 살짝 돌아서 책꽂이에서 옆 책을 빼는 것처럼 보인다
    const aside = k => tf(-w / 2 + k * w * S.shift, 0, 0, -k * S.tilt, S.scale);
    await Promise.all([shut(S.shut), coverReady(to)]);
    while (to) {
      await coverReady(to);
      // 덮인 책의 표지를 ghost에 넘긴다. 그림이 준비된 뒤에 보여야 한 프레임 비지 않는다
      ghostImg.src = front.src; await ghostImg.decode().catch(() => {});
      ghost.style.transform = T.closed; ghost.style.opacity = 1; ghost.style.display = 'block';
      // 진짜 책은 다음 책이 된다. 덮여 있어서 안쪽 쪽이 바뀌는 것은 보이지 않는다. 새 표지가 가운데에 번쩍 보이지 않게 움직임이 시작될 때까지 감춰 둔다
      bk.style.opacity = 0;
      cur = to; fill(to); retarget(to);
      await front.decode().catch(() => {});
      bk.style.opacity = ''; ghost.style.opacity = 0;      // 끝 모양을 인라인으로 써 두고 움직임을 얹는다(play의 약속)
      // 들어오는 책은 길의 절반에서 이미 또렷하고, 나가는 책은 그때부터 옅어진다. 둘이 함께 반쯤 비치면 뒤의 나무가 표지 너머로 보여 책이 유령처럼 보였다
      await Promise.all([
        play(ghost, [{ transform: T.closed, opacity: 1 }, { opacity: 1, offset: 0.3 }, { transform: aside(-dir), opacity: 0 }], S.ms, S.ease),      // 다음 책으로(dir 1) 넘기면 지금 책은 왼쪽으로 나간다: 쓸어 넘기는 방향과 같다
        play(bk, [{ transform: aside(dir), opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: T.closed, opacity: 1 }], S.ms, S.ease),
      ]);
      ghost.style.display = '';
      if (wantClose) break;
      await wait(S.hold);      // 표지를 보여 주는 틈
      // 그 사이에 또 넘기라고 했으면 펼치지 않고 바로 다음 책으로 바꾼다. 연달아 넘기면 표지만 넘어가다가 멈춘 책에서 펼쳐진다
      dir = queued; queued = 0;
      to = dir && !wantClose ? neighbor(dir) : null;
    }
    if (wantClose) { await fadeChrome(0, CONFIG.fade); return leave(); }      // 덮으라고 했으면 다시 펼치지 않는다. 책은 이미 덮여 있다
    await spread(S.open);
    state = 'open';
    if (wantClose) return close();
    if (queued) { const d = queued; queued = 0; return turn(d); }      // 펼치는 동안 들어온 넘김
    focusTitle();
  }

  const inPage = e => e.target.closest && e.target.closest('.bk__right, .bk__inner');
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });      // ESC
  dialog.addEventListener('click', e => {
    const t = e.target.closest('[data-turn],[data-close]');
    if (t && t.hasAttribute('data-close')) close();
    else if (t) turn(+t.dataset.turn);
    else if (e.target === scrim || e.target === dialog) close();      // 책 바깥
  });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); turn(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); turn(-1); }
    else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || (e.key === ' ' && !e.target.closest('button'))) { if (!inPage(e)) e.preventDefault(); }
  });
  // 책이 펼쳐져 있는 동안 뒤의 페이지가 스크롤되지 않게 한다 (쪽 안의 스크롤은 그대로)
  for (const ev of ['wheel', 'touchmove']) dialog.addEventListener(ev, e => { if (e.cancelable && !inPage(e)) e.preventDefault(); }, { passive: false });
  // 좌우 쓸기로 넘긴다. 세로로 움직인 손가락은 쪽 안의 스크롤이다(books.css의 touch-action: pan-y 가 가로 움직임을 이쪽으로 넘겨 준다)
  let sw = null;
  dialog.addEventListener('pointerdown', e => { sw = e.isPrimary && e.pointerType !== 'mouse' && !e.target.closest('button') ? { x: e.clientX, y: e.clientY } : null; });
  dialog.addEventListener('pointerup', e => { if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null; if (Math.abs(dx) > CONFIG.swipe && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1); });
  dialog.addEventListener('pointercancel', () => { sw = null; });
  addEventListener('resize', () => { if (state === 'open') { const was = wide; size(); if (was !== wide) fill(cur); pose(true); } });

  return { open, close, closedSize: size, get isOpen() { return state !== 'closed'; } };
}
