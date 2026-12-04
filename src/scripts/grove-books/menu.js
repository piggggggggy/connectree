/* 오른쪽 위의 메뉴와, 위에서 내려오는 종이(v15). 주소는 바꾸지 않는다.
   메뉴: 좁은 화면에서는 버튼을 누르면 항목이 아래로 내려오고(스타일이 맡는다), 바깥을 누르거나 ESC면 접힌다.
         넓은 화면(721px부터, TopMenu.astro의 스타일과 같은 값)에서는 항목이 늘 나와 있고, 종이가 열려 있는 동안에는 누르면 내용만 바뀐다.
   종이: 종이(paper)는 제자리에 있고, 보이는 범위(clip-path)만 위에서 아래로 넓어진다. 닫을 때는 거꾸로 위로 걷힌다.
         처음에는 막(clip)이 내려오고 그 안의 종이가 같은 빠르기로 반대로 움직이게 했는데(transform 두 개), Safari에서 종이가 반쯤 잘린 채로 열렸다.
         화면 밖에서 시작하는 겹 안의 내용을 Safari가 다 그려 두지 않기 때문이다. 종이를 움직이지 않으면 처음부터 화면 안에 있어 다 그려진다.
         드러나는 선 아래의 그림자(edge)만 transform으로 따라 내려온다.
   v15 첫 판은 아래에서 올라오게 했는데, 가감속이 처음에 몰려 있어 0.1초 남짓에 화면이 다 덮이고 나머지 시간에 폭만 펴져서
   한 번에 뚝 나타나는 것처럼 보였다. 지금은 가감속 하나로 끝까지 고르게 움직이고, 뒤의 화면은 건드리지 않는다.
   움직이는 속성은 transform과 opacity, 그리고 종이의 clip-path 하나다(위의 까닭으로 예외) */
const CONFIG = {
  open: 760, close: 520, fade: 200,
  ease: 'cubic-bezier(.65,0,.35,1)',
  /* 내용이 차례로 뜨는 것: from = 막이 내려오기 시작하고 첫 줄이 뜰 때까지(ms), step = 줄마다 늦어지는 간격, dur = 한 줄이 뜨는 길이, rise = 떠오르는 거리(px) */
  rows: { from: 260, step: 70, dur: 620, rise: 18, ease: 'cubic-bezier(.2,.7,.2,1)' },
  behind: '#stage, #spacer, #lib, #jump, [data-intro-scroller], [data-vine-nav]',      // 종이가 열려 있는 동안 조작을 막을 뒤의 화면
};

export function mountMenu() {
  const menu = document.querySelector('[data-menu]'), sheet = document.querySelector('div[data-sheet]');
  if (!menu || !sheet) return;
  const toggle = menu.querySelector('[data-menu-toggle]'), list = menu.querySelector('[data-menu-list]');
  const $ = q => sheet.querySelector(q), scrim = $('[data-sheet-scrim]'), edge = $('[data-sheet-edge]'), paper = $('[data-sheet-paper]'), scroll = $('[data-sheet-scroll]');
  const panels = [...sheet.querySelectorAll('[data-sheet-panel]')], items = [...list.querySelectorAll('[data-sheet-open]')];
  const wide = matchMedia('(min-width: 721px)');      // 항목을 꺼내 놓는 폭
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play = (el, frames, o) => el.animate(frames, o).finished.catch(() => {});
  const SHUT = 'inset(0 0 100% 0)', FULL = 'inset(0 0 0% 0)';      // 종이가 보이는 범위: 다 걷힘 / 다 드러남
  let state = 'closed', wantClose = false, listOpen = false, shown = '', opener = null;      // state = 종이의 상태, shown = 지금 보이는 항목, opener = 종이를 연 항목(닫으면 초점이 돌아갈 곳)

  // ── 메뉴 ──
  function setList(on) {
    listOpen = on;
    menu.toggleAttribute('data-open', on); list.toggleAttribute('inert', !on && !wide.matches);      // 넓은 화면에서는 접혀 있지 않으므로 늘 누를 수 있다
    label();
  }
  function label() {
    const on = listOpen || state !== 'closed';
    toggle.setAttribute('aria-expanded', String(on));
    toggle.setAttribute('aria-label', state !== 'closed' ? '닫기' : listOpen ? '메뉴 닫기' : '메뉴 열기');
  }

  // ── 종이 ──
  // 지금 보여 줄 항목만 남기고, 그 안의 줄들이 위에서부터 차례로 뜨게 한다
  function show(name, delay) {
    let panel = null;
    for (const p of panels) { const on = p.dataset.sheetPanel === name; p.hidden = !on; if (on) panel = p; }
    shown = name; mark();
    scroll.scrollTop = 0;
    if (!reduce) {
      const R = CONFIG.rows;
      panel.querySelectorAll('.sheet__in').forEach((el, i) => el.animate(
        [{ opacity: 0, transform: `translateY(${R.rise}px)` }, { opacity: 1, transform: 'none' }],
        { duration: R.dur, delay: delay + i * R.step, easing: R.ease, fill: 'backwards' }));
    }
    return panel;
  }

  // 지금 보고 있는 항목을 메뉴에 표시한다(넓은 화면에서 밑줄이 그어진다)
  function mark() { for (const b of items) { if (state !== 'closed' && b.dataset.sheetOpen === shown) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } }

  async function open(name) {
    if (state !== 'closed') return;
    state = 'opening'; setList(false);
    sheet.hidden = false; menu.setAttribute('data-covered', '');      // 종이가 화면을 덮고 있다(버튼이 ✕가 된다). 종이의 data-sheet와 이름이 겹치지 않게 한다
    for (const el of document.querySelectorAll(CONFIG.behind)) el.inert = true;
    const panel = show(name, CONFIG.rows.from);
    // 끝 모양을 먼저 인라인으로 써 두고 움직임을 얹는다
    scrim.style.opacity = 1; paper.style.clipPath = 'none'; edge.style.transform = 'none'; edge.style.opacity = 0;      // 다 내려온 뒤에는 그림자가 화면 아래 밖이라 꺼 둔다
    if (reduce) await play(sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: CONFIG.fade });
    else {
      const o = { duration: CONFIG.open, easing: CONFIG.ease };
      await Promise.all([
        play(paper, [{ clipPath: SHUT }, { clipPath: FULL }], o),
        play(edge, [{ transform: 'translateY(-100%)', opacity: 1 }, { transform: 'none', opacity: 1 }], o),
        play(scrim, [{ opacity: 0 }, { opacity: 1 }], { duration: CONFIG.open }),
      ]);
    }
    state = 'open'; label();
    if (wantClose) return close();
    panel.querySelector('.sheet__title').focus({ preventScroll: true });
  }

  async function close() {
    if (state === 'opening') { wantClose = true; return; }
    if (state !== 'open') return;
    wantClose = false; state = 'closing';
    // 메뉴는 종이가 걷히기 시작할 때 제 모습으로 돌아간다. 종이는 아래에서부터 걷혀 메뉴가 있는 맨 위가 마지막에 드러나므로, 숲이 보일 때는 이미 제자리다.
    // 다 걷힌 뒤에 돌려놓았더니 숲 위에 ✕가 잠깐 남았다가 사라지고 항목이 그제야 옆으로 밀려서, 화면이 덜컥 어긋나는 것처럼 보였다
    menu.removeAttribute('data-covered');
    scrim.style.opacity = 0; paper.style.clipPath = SHUT; edge.style.transform = 'translateY(-100%)';
    if (reduce) await play(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: CONFIG.fade });
    else {
      const o = { duration: CONFIG.close, easing: CONFIG.ease };
      await Promise.all([
        play(paper, [{ clipPath: FULL }, { clipPath: SHUT }], o),
        play(edge, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-100%)', opacity: 1 }], o),
        play(scrim, [{ opacity: 1 }, { opacity: 0 }], { duration: CONFIG.close }),
      ]);
    }
    sheet.hidden = true;
    for (const el of document.querySelectorAll(CONFIG.behind)) el.inert = false;
    state = 'closed'; label(); mark();
    (wide.matches && opener ? opener : toggle).focus({ preventScroll: true });      // 넓은 화면에서는 ✕가 사라지므로 눌렀던 항목으로 돌아간다
  }

  // ── 입력 ──
  toggle.addEventListener('click', () => { if (state !== 'closed') close(); else setList(!listOpen); });
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-sheet-open]'); if (!b) return;
    if (state === 'closed') { opener = b; open(b.dataset.sheetOpen); }
    // 종이가 열려 있는 동안 다른 항목을 누르면: 닫지 않고 내용만 바꾼다
    else if (state === 'open' && b.dataset.sheetOpen !== shown) show(b.dataset.sheetOpen, 0).querySelector('.sheet__title').focus({ preventScroll: true });
  });
  wide.addEventListener('change', () => setList(false));      // 폭이 바뀌면 접힌 상태에서 다시 시작한다
  setList(false);
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (state !== 'closed') { e.preventDefault(); close(); }
    else if (listOpen) { e.preventDefault(); setList(false); toggle.focus({ preventScroll: true }); }
  });
  addEventListener('pointerdown', e => { if (listOpen && !menu.contains(e.target)) setList(false); });      // 메뉴 바깥을 누르면 접힌다
  // 덮여 있는 동안 뒤의 페이지가 스크롤되지 않게 한다 (종이 안의 스크롤은 그대로)
  for (const ev of ['wheel', 'touchmove']) sheet.addEventListener(ev, e => { if (e.cancelable && !e.target.closest('[data-sheet-scroll]')) e.preventDefault(); }, { passive: false });
}
