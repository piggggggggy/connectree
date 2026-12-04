/**
 * 배경 음악(v15). 처음 로딩이 끝나면 작게 시작해서, 숲에 들어서면 점점 커지고 그대로 이어진다.
 * 왼쪽 위의 버튼(SoundToggle.astro)으로 켜고 끈다.
 *
 * 언제 트는가: 방문자가 끄지 않았고(wanted) · 로딩이 끝났고 · 탭이 보일 때.
 *   로딩이 끝났는지는 인트로([data-intro-root])의 data-state로 안다.
 * 얼마나 크게 트는가: 인트로를 읽는 동안에는 작게(QUIET), 숲에서는 다 올린다(FULL).
 *   숲 안인지는 인트로 상자([data-intro-scroller])의 data-off와 hidden으로 안다. 인트로(intro.ts)는 끝났다는 이벤트를 내지 않는다.
 *   html의 data-intro는 쓰지 않는다: 움직임 줄이기에서는 인트로가 화면을 덮은 채로 'ready'가 된다.
 *   위로 올려 인트로로 되돌아가면 멈추지 않고 다시 작아진다.
 *   처음에는 숲에 들어설 때 틀었다. 휴대폰에서는 그때까지 탭이 한 번도 없어 재생이 막혔고, 음악이 숲 중간에서 불쑥 시작했다.
 *   일찍 작게 틀어 두면 어느 때의 첫 손짓에서 시작하든 숲에 닿을 때 커지는 흐름이 같다.
 *
 * 브라우저는 스크롤과 휠만으로는 소리를 틀어 주지 않는다(탭·클릭·키 입력이 있어야 한다).
 *   그래서 로딩이 끝났을 때 재생이 막히면 버튼은 멈춤 모양으로 두고, 그 뒤의 첫 손짓에 튼다.
 *   막혔을 때는 버튼 옆에 '클릭해서(휴대폰에서는 탭해서) 음악을 재생해 주세요'를 잠깐 띄운다(인트로에서 한 번, 숲에 들어서서 한 번). 띄우지 않으면 음악이 있는 줄 모르고 지나간다.
 *
 * 음악 파일(1.4MB)은 로딩이 끝난 뒤에 받기 시작한다. 그 전에는 3D 장면이 받는 것들과 겹친다.
 * 켜고 끈 선택은 저장하지 않는다(v15는 저장소를 쓰지 않는다).
 */
import { gsap } from 'gsap';
import src from '../../assets/bgm-growing-tree.mp3?url';

/** 인트로를 읽는 동안의 음량. 문장을 읽는 데 방해되지 않게 깔아만 둔다 */
const QUIET = 0.15;
/** 숲에서의 음량 */
const FULL = 0.5;
/** 음량이 바뀌는 시간(초): 처음 작게 깔릴 때, 숲에 들어서며 커질 때, 작아지거나 버튼으로 켤 때, 끌 때 */
const SETTLE = 2.5;
const SWELL = 4;
const QUICK = 1.5;
const FADE_OUT = 0.6;
/** 재생이 막혔을 때 안내를 띄워 두는 시간(ms). 읽고 누르기에 넉넉하되 화면에 눌러앉지 않게 한다 */
const HINT_SHOW = 6000;

export function mountBgm(button: HTMLButtonElement) {
  const scroller = document.querySelector<HTMLElement>('[data-intro-scroller]');
  const intro = document.querySelector<HTMLElement>('[data-intro-root]');

  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'none';

  // iOS는 volume을 받지 않는다(늘 1이다). 그런 곳에서는 음량을 오르내리지 않고 바로 켜고 끈다. 끌 때 기다리게만 되기 때문이다
  const canFade = (() => {
    const probe = new Audio();
    probe.volume = 0.5;
    return probe.volume === 0.5;
  })();
  if (canFade) audio.volume = 0;

  let wanted = true; // 방문자가 끄기 전까지는 켜 둔 것으로 본다
  let loaded = false; // 파일을 받기 시작했는가
  let hintTimer = 0;
  const hinted = { intro: false, forest: false }; // 안내는 자리마다 한 번만 띄운다. 막힌 채로 스크롤할 때마다 다시 뜨면 성가시다

  const inForest = () => !scroller || scroller.hasAttribute('hidden') || scroller.hasAttribute('data-off');
  const introLoaded = () => !intro || intro.dataset.state === 'ready' || inForest();
  const should = () => wanted && introLoaded() && !document.hidden;
  /** 지금 소리가 나고 있는가(버튼에 보여 줄 상태). 끄는 중(음량을 내리는 0.6초)에는 이미 꺼진 것으로 보인다 */
  const sounding = () => should() && !audio.paused;

  function paint() {
    const on = sounding();
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? '음악 끄기' : '음악 켜기';
    // 소리가 나기 시작했거나 방문자가 껐으면 안내는 할 일을 다했다
    if (on || !wanted) hideHint();
    // 로딩 동안에는 버튼을 감춘다(스타일이 맡는다). 음악이 시작하는 때부터 끌 수 있어야 하므로 인트로부터 보인다
    button.toggleAttribute('data-live', introLoaded());
  }

  /** 브라우저가 재생을 막았다. 버튼 옆에 안내를 잠깐 띄운다 */
  function showHint() {
    const where = inForest() ? 'forest' : 'intro';
    if (hinted[where]) return;
    hinted[where] = true;
    button.setAttribute('data-hint', '');
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(hideHint, HINT_SHOW);
  }

  function hideHint() {
    window.clearTimeout(hintTimer);
    button.removeAttribute('data-hint');
  }

  function load() {
    if (loaded) return;
    loaded = true;
    audio.preload = 'auto';
    audio.src = src;
  }

  function fade(to: number, seconds: number, done?: () => void) {
    gsap.killTweensOf(audio);
    if (!canFade) return done?.();
    // 커질 때는 느리게 시작한다. 음량을 고르게 올리면 귀에는 앞부분에서 다 커진 것처럼 들린다
    gsap.to(audio, { volume: to, duration: seconds, ease: to > audio.volume ? 'power2.in' : 'power1.out', onComplete: done });
  }

  /** quick: 버튼으로 켰을 때. 누른 것에 바로 답하도록 음량을 빨리 올린다 */
  function start(quick: boolean) {
    load();
    const playing = audio.paused ? audio.play() : Promise.resolve();
    playing
      .then(() => {
        if (!should()) return stop(true);
        const to = inForest() ? FULL : QUIET;
        fade(to, quick || to < audio.volume ? QUICK : to === FULL ? SWELL : SETTLE);
      })
      // 손짓이 없어 막혔거나(NotAllowedError), 트는 사이에 멈췄다(AbortError). 다음 손짓에서 다시 튼다
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError' && should()) showHint();
      })
      .then(paint);
  }

  function stop(now: boolean) {
    if (audio.paused) return;
    if (now) {
      gsap.killTweensOf(audio);
      audio.pause();
      return;
    }
    // 음량을 다 내린 뒤에 멈춘다. 그사이에 다시 켰으면 멈추지 않는다
    fade(0, FADE_OUT, () => !should() && audio.pause());
  }

  function sync(quick = false) {
    if (introLoaded()) load();
    if (should()) start(quick);
    // 탭이 가려질 때는 음량을 내릴 틈이 없다(가려진 탭에서는 움직임이 멈춘다). 바로 멈춘다
    else stop(document.hidden);
    paint();
  }

  // ── 손짓: 클릭, 손가락을 뗌, 키 입력. 다른 코드가 이벤트를 막아도 받도록 window에서 먼저 듣는다 ──
  // 재생이 막혀 있던 것을 여기서 튼다. 스크롤하다 뗀 손가락은 손짓으로 쳐 주지 않아 다시 거절되는데, 그대로 다음 손짓을 기다린다
  const onGesture = (e: Event) => {
    // 버튼을 누른 것은 버튼의 클릭이 맡는다(여기서 먼저 틀면 클릭이 곧바로 끈다)
    if (e.target instanceof Node && button.contains(e.target)) return;
    if (should() && audio.paused) start(false);
  };
  for (const type of ['click', 'touchend', 'keydown']) window.addEventListener(type, onGesture, { capture: true, passive: true });

  button.addEventListener('click', () => {
    // 소리가 나고 있으면 끄고, 아니면(꺼 두었거나 브라우저가 막았으면) 켠다. 클릭은 손짓이므로 여기서 트는 것은 막히지 않는다
    wanted = !sounding();
    sync(true);
  });

  // ── 로딩이 끝났는가(틀기 시작), 숲에 들어섰는가(음량) ──
  if (intro) new MutationObserver(() => sync()).observe(intro, { attributes: true, attributeFilter: ['data-state'] });
  if (scroller) new MutationObserver(() => sync()).observe(scroller, { attributes: true, attributeFilter: ['data-off', 'hidden'] });

  document.addEventListener('visibilitychange', () => sync());
  // 기기나 브라우저가 멈췄을 때(이어폰을 뽑음, 다른 앱의 소리)에도 버튼이 실제와 맞게 한다
  for (const type of ['playing', 'pause']) audio.addEventListener(type, paint);

  sync();
}
