import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
// 모바일에서 주소창이 접히고 펴질 때마다 위치를 다시 계산하면 화면이 튄다.
ScrollTrigger.config({ ignoreMobileResize: true });

export { gsap, ScrollTrigger };

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * 요소를 화면에 고정하고, 고정된 동안의 스크롤 진행률(0~1)을 알려 준다.
 * @param lengthVh 고정을 유지할 스크롤 길이(뷰포트 높이의 배수)
 */
export function pinProgress(el: HTMLElement, lengthVh: number, onProgress: (p: number) => void) {
  const trigger = ScrollTrigger.create({
    trigger: el,
    start: 'top top',
    end: () => `+=${window.innerHeight * lengthVh}`,
    pin: true,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onUpdate: (self) => onProgress(self.progress),
  });
  // 고정은 그만큼의 스크롤 공간을 새로 만든다. 장면은 늦게 준비되므로(엔진·글꼴 로딩),
  // 먼저 만들어진 아래쪽 트리거들이 밀려난 위치를 다시 계산하게 한다.
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
  return trigger;
}
