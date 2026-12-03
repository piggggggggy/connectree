/**
 * 로딩과 인트로(v13).
 *
 * 1. 로딩: 스크롤을 잠그고, 실제로 불러오는 것(글꼴, 숲 사진, 3D 숲 코드, 장면 세우기)을 세어 0~100%를 보여 준다.
 *    글자 칸은 한두 글자씩 번갈아 켜지고, 나무는 밑동부터 차오른다.
 * 2. 인트로: 로딩이 끝나면 스크롤이 풀린다. 스크롤 위치가 곧 진행률이고, 문장이 한 줄씩 넘어간다.
 *    마지막 문장 뒤에는 화면이 옅어지며 뒤의 페이지가 드러난다. 스크롤을 되돌리면 움직임도 되돌아간다.
 *
 * 인트로는 문서 흐름에 들어가지 않는다. 화면에 붙은 자기만의 스크롤 상자([data-intro-scroller]) 안에서 돈다.
 * 뒤의 페이지가 문서의 스크롤 위치를 직접 계산해도(v12 숲과 책) 그 계산을 건드리지 않고, 어느 페이지 앞에든
 * 같은 방식으로 얹을 수 있다. 상자를 끝까지 내리면 인트로가 옅어지고, 이어지는 스크롤은 문서가 받는다.
 *
 * 움직임 줄이기에서는 잠그지 않고 모든 문장을 처음부터 보여 준다(CSS가 처리한다).
 */
import { gsap } from 'gsap';

// 공통 모듈(scripts/scene.ts, scripts/scroll.ts)에서 불러오면 인트로가 쓰지 않는 물리 장면 도구와 ScrollTrigger까지 첫 화면 묶음에 딸려 온다(gzip 44KB).
// 인트로가 쓰는 것은 gsap 본체와 아래 세 줄뿐이라 여기에 둔다(scripts/scene.ts의 것과 같은 식이다)
const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const range = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);

interface Task {
  /** 전체에서 차지하는 몫 */
  weight: number;
  run: () => Promise<unknown>;
}

/** 실제 로딩이 빨리 끝나도 로딩 화면은 최소한 이만큼 이어진다. 숫자도 이 시간에 맞춰 오른다 */
const MIN_SHOW = 3500;
/** 어떤 작업이 끝나지 않아도 여기서 멈추지 않는다 */
const GIVE_UP = 15000;
/** 제목이 걷히는 구간(문장 하나의 길이를 1로 본다) */
const LEAD = 0.45;
/** 마지막 문장이 머무는 구간 */
const TAIL = 0.25;
/** 마지막 문장 뒤에 인트로 화면이 옅어지며 다음 화면이 드러나는 구간 */
const FADE = 0.6;
/** 문장이 넘어가는 최고 속도(초당 문장 수). 아무리 빨리 내려도 한 문장에 1초 남짓은 머문다 */
const MAX_RATE = 0.85;
/** 되돌아갈 때의 최고 속도. 이미 읽은 문장이라 더 빨라도 된다 */
const MAX_RATE_BACK = 3;
/** 스크롤이 화면의 진행보다 앞서 나갈 수 있는 폭(문장 하나가 1) */
const AHEAD = 0.35;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * v12 숲과 책(scenes/grove-library)의 로딩을 센다. 그 장면은 나무를 한 그루 올릴 때마다 #lp에 "3/10"처럼 적고,
 * 다 끝나면 window.__ready를 켠다. 장면 코드를 고치지 않고 그 표시만 지켜본다.
 */
export function groveLibraryTasks(): Task[] {
  const counter = document.getElementById('lp');
  const count = () => Number(counter?.textContent?.split('/')[0]) || 0;
  const until = (ok: () => boolean) =>
    new Promise<void>((resolve) => {
      const check = () => (ok() ? resolve() : void window.setTimeout(check, 120));
      check();
    });
  const ready = () => (window as unknown as { __ready?: boolean }).__ready === true;
  return [
    { weight: 1, run: () => document.fonts.ready },
    ...Array.from({ length: 10 }, (_, i) => ({ weight: 1, run: () => until(() => count() > i || ready()) })),
    { weight: 2, run: () => until(ready) },
  ];
}

export interface IntroOptions {
  /** 로딩 숫자가 셀 일. 주지 않으면 v11 숲(TreeBooks)이 불러오는 것을 센다 */
  tasks?: Task[];
}

export function mountIntro(root: HTMLElement, options: IntroOptions = {}) {
  const html = document.documentElement;
  const box = root.closest<HTMLElement>('[data-intro-scroller]');
  if (!box) return;
  const scroller: HTMLElement = box;
  const getY = () => scroller.scrollTop;
  const setY = (y: number) => (scroller.scrollTop = y);
  const viewH = () => scroller.clientHeight;
  /**
   * 문서의 시작 위치(px). 뒤 페이지의 맨 위가 아니라 조금 내려간 곳에서 시작해야 할 때 쓴다.
   * v12 숲과 책은 첫 화면(제목)을 감추면 그 길이만큼 스크롤이 헛돌아서, 자동 이동이 시작되기 직전에서 시작한다.
   */
  const baseY = () => Math.round(((Number(scroller.dataset.introBaseVh) || 0) * window.innerHeight) / 100);
  // 로딩이 끝나 스크롤로 넘길 수 있는 상태인가
  let armed = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const title = root.querySelector<HTMLElement>('[data-intro-title]');
  const slots = [...root.querySelectorAll<HTMLElement>('[data-intro-slot]')];
  const tree = root.querySelector<HTMLElement>('[data-intro-tree]');
  const percent = root.querySelector<HTMLElement>('[data-intro-percent]');
  const lines = [...root.querySelectorAll<HTMLElement>('[data-intro-line]')];
  const words = lines.map((line) => [...line.querySelectorAll<HTMLElement>('[data-intro-word]')]);
  const N = lines.length;
  const stage = root.querySelector<HTMLElement>('[data-intro-stage]');
  const span = LEAD + N + TAIL + FADE;

  // ── 로딩 ──
  // shown: 실제로 끝난 일의 몫. clock: 최소 표시 시간 안에서 흐른 몫. 화면에는 둘 중 작은 값을 보여 준다.
  // 그래서 숫자는 최소 시간에 맞춰 고르게 오르고, 실제 로딩이 더 느리면 그쪽을 따라간다
  const state = { shown: 0, clock: 0 };
  function paintLoad() {
    const v = clamp(Math.min(state.shown, state.clock));
    tree?.style.setProperty('--fill', v.toFixed(4));
    tree?.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    if (percent) percent.textContent = String(Math.round(v * 100)).padStart(3, '0');
  }

  /**
   * 끝난 몫(done)까지는 빠르게 따라가고, 그 뒤로는 다음 작업이 끝날 자리(ceiling) 앞까지 아주 천천히 다가간다.
   * 묶음 파일을 내려받는 동안에는 중간 진행률을 알 수 없어서, 멈춘 것처럼 보이지 않게 하려는 것이다.
   */
  function follow(done: number, ceiling: number) {
    gsap.killTweensOf(state, 'shown');
    gsap
      .timeline()
      .to(state, { shown: Math.max(state.shown, done), duration: 0.5, ease: 'power2.out', onUpdate: paintLoad })
      .to(state, { shown: Math.max(state.shown, done + (ceiling - done) * 0.85), duration: 9, ease: 'expo.out', onUpdate: paintLoad });
  }

  // 글자 칸: 한두 글자씩 번갈아 켠다. 같은 글자가 연달아 나오지 않게 순서를 섞어 돈다
  let blink = 0;
  function startBlink() {
    if (reduced || !slots.length) return;
    let order: number[] = [];
    let last = -1;
    const next = () => {
      if (!order.length) {
        order = slots.map((_, i) => i).sort(() => Math.random() - 0.5);
        if (order[0] === last) order.push(order.shift()!);
      }
      last = order.shift()!;
      return last;
    };
    const tick = () => {
      const on = new Set([next()]);
      if (Math.random() < 0.4) on.add(next());
      slots.forEach((slot, i) => slot.toggleAttribute('data-on', on.has(i)));
    };
    tick();
    blink = window.setInterval(tick, 260);
  }

  const images = [...document.querySelectorAll<HTMLImageElement>('[data-aerial-art] img')];
  // tasks를 주지 않는 것은 v13(나무 생성기 숲)뿐이고, 프로토타입에만 있다. 출품용 빌드에서는 이 갈래를 통째로 걷어 낸다:
  // 남겨 두면 한 번도 부르지 않는 나무 생성기 묶음(4MB)이 결과물에 따라 들어간다
  const tasks: Task[] = options.tasks ?? (import.meta.env.MODE === 'production' ? [{ weight: 1, run: () => document.fonts.ready }] : [
    { weight: 1, run: () => document.fonts.ready },
    // 인트로 다음 화면을 덮는 숲 사진. lazy로 걸린 사진은 화면 밖이라 내려받지 않으므로 지금 받게 바꾼다
    {
      weight: 2,
      run: () =>
        Promise.allSettled(
          images.map((img) => {
            img.loading = 'eager';
            return img.decode();
          }),
        ),
    },
    // three.js와 나무 생성기 묶음. TreeBooks가 부르는 것과 같은 모듈이라 한 번만 내려받는다
    { weight: 5, run: () => import('../scenes/grove') },
    // 묶음이 도착하면 TreeBooks가 같은 틱에 장면을 세운다(동기 작업). 그 일이 끝난 다음 프레임까지 기다린다
    {
      weight: 2,
      run: () =>
        import('../scenes/grove')
          .then(() => wait(0))
          .then(() => new Promise((resolve) => requestAnimationFrame(resolve))),
    },
  ]);
  const total = tasks.reduce((sum, t) => sum + t.weight, 0);

  async function load() {
    // 시즌으로 바로 들어온 주소는 기다리게 하지 않는다
    if (location.hash.startsWith('#season-')) return finish(true);
    if (!reduced) html.setAttribute('data-intro', 'loading');
    startBlink();

    let done = 0;
    const settle = (weight: number) => {
      done += weight;
      follow(done / total, Math.min(1, (done + 3) / total));
    };
    follow(0, 3 / total);
    const clock = reduced
      ? Promise.resolve((state.clock = 1))
      : new Promise((resolve) => gsap.to(state, { clock: 1, duration: MIN_SHOW / 1000, ease: 'power1.inOut', onUpdate: paintLoad, onComplete: resolve }));
    const all = Promise.allSettled(
      tasks.map((t) =>
        // 작업 하나가 끝나지 않아도(예: 화면 밖 사진) 나머지는 계속 센다
        Promise.race([t.run(), wait(GIVE_UP)])
          .catch(() => undefined)
          .then(() => settle(t.weight)),
      ),
    );
    await Promise.race([all, wait(GIVE_UP)]);
    // 실제 로딩은 끝났다. 남은 것은 최소 표시 시간뿐이다
    gsap.killTweensOf(state, 'shown');
    gsap.to(state, { shown: 1, duration: reduced ? 0 : 0.6, ease: 'power2.out', onUpdate: paintLoad });
    await clock;
    finish(false);
  }

  // 이름표와 소개 줄의 물결을 끝낸다. 물결이 마지막으로 한 번 더 지나가듯 왼쪽부터 천천히 밝아져서 그대로 남는다.
  // CSS 전환으로는 되지 않았다: 애니메이션을 끄는 순간 글자가 한꺼번에 밝아졌다. 그래서 글자마다 지금 밝기를 읽어 거기서부터 이어 간다
  function settleWave(skip: boolean) {
    if (skip || reduced) return;
    const chars = Array.from(root.querySelectorAll<HTMLElement>('.intro__ch'));
    const from = chars.map((ch) => getComputedStyle(ch).opacity);
    chars.forEach((ch, i) => {
      ch.animate([{ opacity: from[i] }, { opacity: 1 }], { duration: 1200, delay: i * 34, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'backwards' });
    });
  }

  function finish(skip: boolean) {
    window.clearInterval(blink);
    gsap.killTweensOf(state);
    state.shown = 1;
    state.clock = 1;
    paintLoad();
    slots.forEach((slot) => slot.setAttribute('data-on', ''));
    settleWave(skip);
    root.setAttribute('data-state', 'ready');
    armed = !skip;
    // 문서는 인트로가 끝날 때까지 잠가 두고, 인트로 상자만 스크롤되게 한다
    if (skip) leave();
    else {
      html.setAttribute('data-intro', reduced ? 'ready' : 'playing');
      if (baseY() > 0) window.scrollTo(0, baseY());
    }
    update();
  }

  /** 인트로를 완전히 걷는다(시즌 주소로 바로 들어왔을 때, 움직임 줄이기에서 다 읽었을 때) */
  function leave() {
    scroller.hidden = true;
    html.setAttribute('data-intro', 'skipped');
  }

  /**
   * 인트로가 다 옅어졌을 때만 문서 스크롤을 푼다. 다 옅어졌거나 문서가 내려가 있는 동안에는
   * 상자가 입력을 받지 않아서, 뒤 페이지를 그대로 스크롤하고 누를 수 있다.
   */
  function syncOverlay() {
    if (!armed || reduced) return;
    const base = baseY();
    // 시작 위치보다 위는 감춘 화면이다. 그 위로는 올라가지 않는다
    if (window.scrollY < base) window.scrollTo(0, base);
    const away = window.scrollY > base + 1;
    const done = at >= span - 0.001;
    scroller.toggleAttribute('data-off', away || done);
    html.setAttribute('data-intro', done || away ? 'ready' : 'playing');
  }

  /** 문서의 시작 위치에서 위로 더 올리면 인트로로 되돌아간다. 상자를 다시 켜고 끝에서 조금 올려 둔다 */
  function reenter() {
    if (!armed || reduced || window.scrollY > baseY() + 1 || at < span - 0.001) return;
    scroller.removeAttribute('data-off');
    html.setAttribute('data-intro', 'playing');
    scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight - viewH() * 0.12;
    update();
  }

  // ── 인트로: 스크롤 위치가 진행률이다. 다만 넘어가는 속도에는 위쪽 한계를 둔다 ──
  // 빨리 내리면 문장을 읽을 틈 없이 지나가 버린다. 그래서 화면의 진행(at)은 스크롤이 가리키는 곳(goal)을
  // 정해진 속도 이하로 따라가고, 인트로 안에서는 스크롤도 화면의 진행보다 AHEAD 넘게 앞서지 못하게 붙든다.
  // 천천히 내릴 때는 한계에 닿지 않아서 스크롤 위치 그대로 움직인다.
  let at = 0;
  let goal = 0;
  let lastY = getY();
  let running = false;
  // 건너뛰기를 누른 직후의 이동은 붙들지 않는다
  let skipping = false;
  // 한 번 끝까지 본 뒤인가. 읽는 속도 제한은 처음 볼 때만 건다.
  // 숲을 보다가 위로 올려 인트로로 되돌아온 사람에게도 걸면, 다시 내릴 때 올라간 만큼을 초당 0.85문장으로만 지나갈 수 있고
  // 그동안 굴린 스크롤은 버려져서, 한참을 내려도 숲으로 넘어가지 않았다
  let seen = false;

  function tick(_time: number, delta: number) {
    const gap = goal - at;
    // 읽는 속도 제한은 문장이 떠 있는 동안에만 건다. 마지막 문장까지 읽고 화면이 옅어지는 구간(FADE)은 붙들 까닭이 없어 빨리 따라간다
    const slow = gap > 0 && !seen && at < span - FADE;
    const max = ((slow ? MAX_RATE : MAX_RATE_BACK) * Math.min(delta, 100)) / 1000;
    if (Math.abs(gap) <= max) {
      at = goal;
      running = false;
      gsap.ticker.remove(tick);
    } else {
      at += Math.sign(gap) * max;
    }
    if (at >= span - 0.001) seen = true;
    render(at);
    syncOverlay();
  }

  function update() {
    if (reduced) return;
    const travel = root.offsetHeight - viewH();
    if (travel <= 0) return;
    const start = 0;
    const end = travel;
    let y = getY();

    // 건너뛰기를 누른 직후에는 붙들지 않는다
    const gated = !skipping && !seen && armed && lastY <= end + 1 && y > lastY;
    if (gated && at < span - 0.001) {
      const limit = start + Math.min(1, (at + AHEAD) / span) * travel;
      if (y > limit) {
        setY(limit);
        y = limit;
      }
    }
    lastY = y;
    goal = clamp((y - start) / travel) * span;
    if (skipping) {
      // 남은 문장은 건너뛰고, 화면이 옅어지는 구간만 보여 준다
      skipping = false;
      at = Math.max(at, span - FADE);
    }

    if (!running && at !== goal) {
      running = true;
      gsap.ticker.add(tick);
    }
  }

  function render(u: number) {
    // 맺음: 화면이 올라가지 않고 그 자리에서 옅어진다. 뒤에는 다음 화면이 이미 와 있다
    if (stage) {
      const out = smooth(range(u, span - FADE, span));
      stage.style.opacity = (1 - out).toFixed(3);
      stage.style.visibility = out >= 1 ? 'hidden' : '';
    }

    if (title) {
      const away = smooth(range(u, 0.04, LEAD * 0.85));
      title.style.opacity = (1 - away).toFixed(3);
      title.style.transform = `translate3d(0, ${(-away * 48).toFixed(1)}px, 0)`;
      title.style.visibility = away >= 1 ? 'hidden' : '';
    }

    lines.forEach((line, k) => {
      const from = LEAD + k;
      const enter = range(u, from, from + 0.45);
      // 마지막 문장은 따로 걷히지 않는다. 화면 전체가 옅어질 때 함께 사라진다
      const leave = k < N - 1 ? smooth(range(u, from + 0.78, from + 1)) : 0;
      const shown = enter > 0 && leave < 1;
      line.style.visibility = shown ? 'visible' : 'hidden';
      if (!shown) return;
      line.style.opacity = (1 - leave).toFixed(3);
      line.style.transform = `translate3d(0, ${(-leave * 32).toFixed(1)}px, 0)`;
      // 흐림에서 또렷함으로. 한 번에 한 문장에만 건다
      const soft = (1 - smooth(enter)) * 7;
      line.style.filter = soft > 0.05 ? `blur(${soft.toFixed(2)}px)` : '';
      const ws = words[k];
      const spread = 0.6;
      ws.forEach((word, j) => {
        const at = (j / Math.max(1, ws.length)) * spread;
        const w = smooth(range(enter, at, at + (1 - spread)));
        word.style.opacity = w.toFixed(3);
        word.style.transform = `translate3d(0, ${((1 - w) * 0.55).toFixed(3)}em, 0)`;
      });
    });

  }

  // 건너뛰기: 인트로의 끝으로 바로 간다. 화면은 뚝 끊기지 않고 옅어지며 다음 화면으로 넘어간다
  root.querySelector<HTMLButtonElement>('[data-intro-skip]')?.addEventListener('click', () => {
    // 움직임 줄이기의 겹침 방식에서는 옅어지는 전환이 없으므로 바로 걷는다
    if (reduced) return leave();
    skipping = true;
    setY(root.offsetHeight - viewH());
    // 이미 끝에 있어서 스크롤 이벤트가 나지 않는 경우에도 한 번은 반영한다
    update();
  });

  scroller.addEventListener('scroll', update, { passive: true });
  // ── 인트로에서 숲으로: 한 번의 스크롤이 끊기지 않고 이어지게 한다 ──
  // 브라우저는 스크롤 한 번(휠을 굴리는 동안, 손가락을 대고 있는 동안)을 처음 닿은 상자에 묶어 둔다. 인트로 상자가 끝에 닿아도
  // 남은 스크롤을 문서로 넘겨주지 않아서, 손을 멈췄다가 다시 굴려야 숲이 움직였다(내려도 반응이 없는 것처럼 느껴졌다).
  // 그래서 상자가 끝에 닿은 뒤의 남은 스크롤은 직접 문서에 넘긴다. 브라우저가 스스로 문서를 움직인 프레임에는 더하지 않는다(두 번 가지 않게).
  // 넘기기 시작한 스크롤은 그 한 번이 끝날 때까지(휠은 0.2초 넘게 쉴 때까지, 손가락은 뗄 때까지) 이어서 넘긴다
  {
    // 끝에 닿았는가. 스크롤 위치만 보지 않고 화면의 진행도 함께 본다: 빠르게 쓸어내리면 붙들기(update)가 되돌려 놓기 전에
    // 스크롤 위치가 잠깐 끝에 가 있을 수 있는데, 그때 넘기면 문장이 아직 떠 있는 채로 뒤의 숲이 움직인다
    const atEnd = () => armed && !reduced && (seen || at >= span - AHEAD - 0.001) && getY() >= root.offsetHeight - viewH() - 1;
    const pass = (dy: number) => {
      const before = window.scrollY;
      requestAnimationFrame(() => {
        if (window.scrollY === before) window.scrollBy(0, dy);
      });
    };
    let wheelAt = 0;
    let handing = false;
    window.addEventListener(
      'wheel',
      (e) => {
        const now = performance.now();
        if (now - wheelAt > 200) handing = false;
        wheelAt = now;
        if (e.deltaY <= 0 || (e.target instanceof Element && e.target.closest('[aria-modal="true"], dialog[open]'))) return;
        if (!handing && !(e.target instanceof Node && scroller.contains(e.target) && atEnd())) return;
        handing = true;
        pass(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY);
      },
      { passive: true },
    );
    let fingerY = 0;
    let fingerOn = false;
    scroller.addEventListener('touchstart', (e) => ((fingerY = e.touches[0].clientY), (fingerOn = false)), { passive: true });
    scroller.addEventListener(
      'touchmove',
      (e) => {
        const y = e.touches[0].clientY;
        const dy = fingerY - y;
        fingerY = y;
        if (!fingerOn && !(dy > 0 && atEnd())) return;
        fingerOn = true;
        if (dy > 0) pass(dy);
      },
      { passive: true },
    );
  }
  {
    window.addEventListener('scroll', syncOverlay, { passive: true });
    // 화면을 덮은 것(v15 메뉴의 종이, 펼친 책) 위에서 위로 올린 것은 그 안의 글을 올려 본 것이지 문서를 올린 것이 아니다.
    // 가리지 않으면 문서가 시작 위치에 있을 때 종이 안에서 위로 스크롤하는 순간 인트로가 되살아나고, 인트로 동안 숨기는 메뉴의 닫기(✕)가 사라졌다
    const overModal = (e: Event) => e.target instanceof Element && !!e.target.closest('[aria-modal="true"], dialog[open]');
    window.addEventListener('wheel', (e) => e.deltaY < 0 && !overModal(e) && reenter(), { passive: true });
    let touchY = 0;
    window.addEventListener('touchstart', (e) => (touchY = e.touches[0].clientY), { passive: true });
    window.addEventListener('touchmove', (e) => e.touches[0].clientY - touchY > 24 && !overModal(e) && reenter(), { passive: true });
    // 움직임 줄이기: 문장이 모두 펼쳐져 있다. 끝까지 내려 읽으면 인트로를 걷는다
    if (reduced) {
      scroller.addEventListener(
        'scroll',
        () => {
          if (armed && scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - 2) leave();
        },
        { passive: true },
      );
    }
  }
  // 화면 크기가 바뀌면 상자의 길이(px)가 달라진다. 스크롤 위치를 px 그대로 두면 진행률이 달라져서,
  // 화면이 커질 때(휴대폰 → 데스크탑, 주소창이 접힐 때) 다 읽은 인트로가 덜 읽은 것으로 계산되어 되살아난다.
  // 그래서 진행률(goal)을 지키도록 스크롤 위치를 새 길이에 맞춰 다시 놓는다
  window.addEventListener('resize', () => {
    if (reduced) return;
    const travel = root.offsetHeight - viewH();
    if (travel > 0) {
      lastY = clamp(goal / span) * travel;
      setY(lastY);
    }
    update();
    syncOverlay();
  });
  paintLoad();
  load();
}
