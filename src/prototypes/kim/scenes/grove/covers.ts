/**
 * 3D 책의 겉면 그리기: 제목으로 만든 표지, 책등, 실제 표지에서 뽑은 평균색.
 * 책장(shelf.ts)과 가지 위의 책(perch.ts)이 함께 쓴다.
 */
import * as THREE from 'three';
import type { GroveBook } from './types';
import { FONT, hex, wrap, type Palette } from './util';

export function createCoverArt(palette: Palette) {
  const { paper, paperDeep, leaf, ink, inkSoft } = palette;

  /** 표지가 없는 책에 번갈아 쓰는 색 */
  const tones = [
    leaf.clone(),
    ink.clone().lerp(leaf, 0.25),
    leaf.clone().lerp(paper, 0.45),
    inkSoft.clone(),
    paperDeep.clone().lerp(ink, 0.15),
    leaf.clone().lerp(ink, 0.45),
  ];
  const readable = (bg: THREE.Color) => (0.299 * bg.r + 0.587 * bg.g + 0.114 * bg.b > 0.55 ? ink : paper);

  return {
    tones,

    drawCover(book: GroveBook, tone: THREE.Color) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 680;
      const x = c.getContext('2d')!;
      x.fillStyle = hex(tone);
      x.fillRect(0, 0, c.width, c.height);
      const fg = hex(readable(tone));
      x.strokeStyle = fg;
      x.globalAlpha = 0.35;
      x.lineWidth = 2;
      x.strokeRect(28, 28, c.width - 56, c.height - 56);
      x.globalAlpha = 1;
      x.fillStyle = fg;
      x.font = `700 46px ${FONT}`;
      wrap(x, book.title, c.width - 110).forEach((l, i) => x.fillText(l, 56, 130 + i * 60));
      x.font = `500 24px ${FONT}`;
      x.globalAlpha = 0.8;
      wrap(x, book.author, c.width - 110).forEach((l, i) => x.fillText(l, 56, c.height - 110 + i * 32));
      x.globalAlpha = 1;
      return c;
    },

    drawSpine(book: GroveBook, tone: THREE.Color, thick: number, height: number) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = Math.round((96 * height) / thick);
      const x = c.getContext('2d')!;
      x.fillStyle = hex(tone);
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = hex(readable(tone));
      x.globalAlpha = 0.5;
      x.fillRect(0, 26, c.width, 3);
      x.fillRect(0, c.height - 30, c.width, 3);
      x.globalAlpha = 1;
      x.save();
      x.translate(c.width / 2, 48);
      x.rotate(Math.PI / 2);
      x.font = `700 40px ${FONT}`;
      x.textBaseline = 'middle';
      let title = book.title;
      while (x.measureText(title).width > c.height - 150 && title.length > 2) title = title.slice(0, -2) + '…';
      x.fillText(title, 0, 0);
      x.restore();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    },

    averageColor(img: HTMLImageElement) {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0, 8, 8);
        const d = x.getImageData(0, 0, 8, 8).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) {
          r += d[i];
          g += d[i + 1];
          b += d[i + 2];
        }
        const n = d.length / 4;
        return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
      } catch {
        return null;
      }
    },
  };
}

export type CoverArt = ReturnType<typeof createCoverArt>;
