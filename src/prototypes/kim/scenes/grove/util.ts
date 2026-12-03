/** 숲길 장면 여러 파일이 함께 쓰는 작은 도구들 */
import * as THREE from 'three';

/** DESIGN.md 색 토큰(CSS 변수)을 three 색으로 읽는다. 장면 코드에 색 코드를 직접 쓰지 않기 위해서다. */
export function cssColor(name: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
  return new THREE.Color(v || '#000');
}

export interface Palette {
  paper: THREE.Color;
  paperDeep: THREE.Color;
  leaf: THREE.Color;
  ink: THREE.Color;
  inkSoft: THREE.Color;
}

export function readPalette(): Palette {
  return {
    paper: cssColor('paper'),
    paperDeep: cssColor('paper-deep'),
    leaf: cssColor('leaf'),
    ink: cssColor('ink'),
    inkSoft: cssColor('ink-soft'),
  };
}

export const hex = (c: THREE.Color) => `#${c.getHexString()}`;

/** 같은 씨앗에 같은 난수열. 새로고침해도 배치가 그대로다. */
export function mulberry(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const FONT = '"Pretendard Variable", Pretendard, system-ui, sans-serif';

/** 긴 글을 폭에 맞게 줄바꿈(띄어쓰기 없는 긴 덩어리는 글자 단위로 자른다) */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const words = text.split(/(\s+)/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line + w;
    if (ctx.measureText(next).width > width && line.trim()) {
      lines.push(line.trim());
      line = w.trimStart();
    } else line = next;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.flatMap((l) => {
    if (ctx.measureText(l).width <= width) return [l];
    const out: string[] = [];
    let cur = '';
    for (const ch of l) {
      if (ctx.measureText(cur + ch).width > width) {
        out.push(cur);
        cur = ch;
      } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  });
}
