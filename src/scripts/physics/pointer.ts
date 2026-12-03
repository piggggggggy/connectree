export interface PointerState {
  x: number;
  y: number;
  /** 마우스가 장면 위에 있거나 손가락이 닿아 있는가 */
  inside: boolean;
  /** 무언가를 잡고 끄는 중인가 */
  dragging: boolean;
}

export interface PointerHandlers {
  /** 이 지점에서 끌기를 시작할지 정한다. true면 스크롤 대신 끌기가 된다. */
  claim(x: number, y: number): boolean;
  move?(x: number, y: number): void;
  up?(): void;
}

/**
 * 마우스와 터치를 하나로 다룬다.
 *
 * 터치에서는 "물체를 잡았을 때만" 스크롤을 막는다.
 * 빈 곳을 쓸어내리면 평소처럼 페이지가 스크롤되어야 하기 때문이다.
 */
export function trackPointer(el: HTMLElement, handlers: PointerHandlers) {
  const state: PointerState = { x: 0, y: 0, inside: false, dragging: false };

  function locate(clientX: number, clientY: number) {
    const rect = el.getBoundingClientRect();
    state.x = clientX - rect.left;
    state.y = clientY - rect.top;
  }

  function end() {
    if (state.dragging) handlers.up?.();
    state.dragging = false;
  }

  // ── 마우스·펜 ──
  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    locate(e.clientX, e.clientY);
    state.inside = true;
    if (handlers.claim(state.x, state.y)) {
      state.dragging = true;
      // 캔버스 밖으로 나가도 끌기가 이어지게 한다. 지원하지 않는 환경에서는 건너뛴다.
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      e.preventDefault();
    }
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    locate(e.clientX, e.clientY);
    state.inside = true;
    if (state.dragging) handlers.move?.(state.x, state.y);
  }
  function onPointerUp(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    end();
  }
  function onPointerLeave(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    if (!state.dragging) state.inside = false;
  }

  // ── 터치 ──
  function onTouchStart(e: TouchEvent) {
    const touch = e.touches[0];
    if (!touch || e.touches.length > 1) return;
    locate(touch.clientX, touch.clientY);
    state.inside = true;
    if (handlers.claim(state.x, state.y)) {
      state.dragging = true;
      if (e.cancelable) e.preventDefault();
    }
  }
  function onTouchMove(e: TouchEvent) {
    const touch = e.touches[0];
    if (!touch) return;
    locate(touch.clientX, touch.clientY);
    if (state.dragging) {
      if (e.cancelable) e.preventDefault();
      handlers.move?.(state.x, state.y);
    }
  }
  function onTouchEnd() {
    end();
    state.inside = false;
  }

  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', onPointerUp);
  el.addEventListener('pointercancel', onPointerUp);
  el.addEventListener('pointerleave', onPointerLeave);
  el.addEventListener('touchstart', onTouchStart, { passive: false });
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', onTouchEnd);
  el.addEventListener('touchcancel', onTouchEnd);

  return {
    state,
    destroy() {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('pointerleave', onPointerLeave);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    },
  };
}
