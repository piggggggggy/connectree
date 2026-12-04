/* 책 목록: 나무 둘레의 책, 끝없는 격자, 펼친 책이 모두 여기서 책과 표지를 받는다.
   내용은 실제 모임 기록(content/grove-records.ts)이고, 표지는 public/covers 의 실제 책 표지다.
   표지는 책마다 캔버스 한 장으로 맞춰 그려 두고(크기가 제각각이라), 3D는 캔버스를, DOM은 그 캔버스로 만든 이미지 주소를 쓴다 */
// 비율은 실제 표지들의 가운데 값(가로:세로 ≈ 0.676)에 맞춘다. 300×420일 때는 거의 모든 표지가 그보다 길쭉해서 위아래 글자가 잘렸다
const COVER = { w: 300, h: 444 };
const INK = '#2B2A25', PAPER = '#F6E9C8';
const TINTS = [0.34, 0.14, 0.5, 0.24];      // 같은 시즌의 네 권이 조금씩 다른 바탕색을 갖는다
// 표지에 적는 글의 글꼴은 그 페이지의 --serif를 따른다. 이름을 여기 박아 두면 페이지의 글꼴을 바꿔도 표지만 옛 글꼴로 남는다
// (v15는 --serif가 Pretendard를 가리키고, v12·v14는 고운바탕 그대로다). 그릴 때마다 읽는다: 스타일이 붙기 전에 한 번 읽어 두면 틀린 값이 남을 수 있다
const coverFont = () => getComputedStyle(document.documentElement).getPropertyValue('--serif').trim() || '"Gowun Batang", serif';

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

function wrap(x, text, maxW) {
  const lines = []; let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (x.measureText(next).width <= maxW) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = word;
    while (x.measureText(cur).width > maxW) {      // 낱말 하나가 너무 길면 글자 단위로 끊는다
      let n = cur.length - 1;
      while (n > 1 && x.measureText(cur.slice(0, n)).width > maxW) n--;
      lines.push(cur.slice(0, n)); cur = cur.slice(n);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawCover(cv, book, img, mark) {
  const x = cv.getContext('2d'), { w, h } = COVER;
  x.fillStyle = book.tint; x.fillRect(0, 0, w, h);
  if (img) {      // 실제 표지는 제목이 이미 있으므로 표지만 그린다. 잘리는 곳이 없게 통째로 넣는다
    // 표지마다 비율이 조금씩 달라 1~3%의 여백이 남는다. 먼저 캔버스 가득 늘려 그려 두면 그 여백이 표지 가장자리의 색으로 채워진다
    x.drawImage(img, 0, 0, w, h);
    const k = Math.min(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k;
    x.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
  } else {
    const top = 0;
    const band = h - top, maxW = w - 44, family = coverFont(); let size = 40, lines = [];
    for (; size >= 17; size -= 2) {
      x.font = `700 ${size}px ${family}`;
      lines = wrap(x, book.title, maxW);
      if (lines.length * size * 1.28 <= band - 24) break;
    }
    x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle';
    const lh = size * 1.28, y0 = top + band / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => x.fillText(l, w / 2 + 4, y0 + i * lh));
    x.fillStyle = 'rgba(43,42,37,.13)'; x.fillRect(0, 0, 9, h);      // 책등 쪽 골
  }
  if (mark && book.planned) drawPlanned(x, book);
}

// 아직 열리지 않은 모임의 책: 표지의 색을 빼고 종이색으로 옅게 덮은 뒤, 가운데에 '예정'과 모임 날짜를 적은 띠를 두른다.
// 나무 위의 작은 책에서도 한눈에 구별되도록 띠를 가운데에 크게 둔다(아래쪽의 가는 띠는 잎에 가려 잘 보이지 않았다)
function drawPlanned(x, book) {
  const { w, h } = COVER, [, mm, dd] = book.date.split('.'), bandH = 118, y = (h - bandH) / 2;
  x.save();
  x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);      // 색 빼기
  x.restore();
  x.fillStyle = 'rgba(246,233,200,.62)'; x.fillRect(0, 0, w, h);
  x.fillStyle = INK; x.fillRect(0, y, w, bandH);
  x.fillStyle = PAPER; x.textAlign = 'center'; x.textBaseline = 'middle';
  const family = coverFont();
  x.font = `700 50px ${family}`; x.fillText('예정', w / 2, y + 46);
  x.font = `700 23px ${family}`; x.fillText(`${+mm}월 ${+dd}일 모임`, w / 2, y + 92);
}

// shelves = grove-records.ts 의 시즌별 기록, look(i) = 그 시즌의 색 {c: 나무 색, axis: 흐름 색}, coverUrl(isbn) = 표지 주소
// markPlanned = 아직 열리지 않은 모임의 책 표지에 '예정' 표시를 그릴 것인가 (v15부터. 주지 않으면 v12·v14처럼 다른 책과 똑같이 그린다)
export function createLibrary(shelves, look, coverUrl, { markPlanned = false } = {}) {
  const books = [];
  shelves.forEach((s, i) => {
    const season = { no: s.no, name: s.name, inferred: s.inferred, question: s.question, message: s.message, range: s.range };
    s.books.forEach((b, k) => books.push({
      ...b, id: `${s.no}-${k + 1}`, index: books.length, season: i, k, info: season,
      art: b.isbn ? coverUrl(b.isbn) : '', tint: mix(PAPER, look(i).c, TINTS[k % TINTS.length]), color: look(i).axis,
    }));
  });

  // 표지에 쓸 글자를 함께 넘긴다: Pretendard는 글자 묶음(서브셋)별로 나뉘어 있어서, 글자를 알려 주지 않으면 한글 묶음을 받지 않은 채로 그리게 된다(park의 작업을 옮김)
  const coverText = books.map(b => b.title).join('') + '예정월일모임0123456789';
  const fonts = document.fonts && document.fonts.load ? document.fonts.load(`700 30px ${coverFont()}`, coverText).catch(() => {}) : Promise.resolve();
  const covers = new Map();

  // 책의 표지 한 벌: canvas는 바로 쓸 수 있고(처음에는 바탕색과 제목), ready가 끝나면 그림까지 그려지고 url·img가 생긴다
  function cover(book) {
    let c = covers.get(book.id);
    if (c) return c;
    const canvas = document.createElement('canvas'); canvas.width = COVER.w; canvas.height = COVER.h;
    drawCover(canvas, book, null, markPlanned);
    c = { canvas, url: '', img: null, ready: null };
    c.ready = (async () => {
      const art = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = book.art; });
      await fonts;
      drawCover(canvas, book, art, markPlanned);
      const blob = await new Promise(res => canvas.toBlob(res, 'image/webp', 0.9));
      c.url = blob ? URL.createObjectURL(blob) : canvas.toDataURL();
      const img = new Image(); img.src = c.url;
      try { await img.decode(); } catch {}
      c.img = img;      // 해독한 이미지를 붙들고 있어야 칸에 넣을 때 다시 해독하지 않는다
      return c;
    })();
    covers.set(book.id, c);
    return c;
  }

  return {
    books, ratio: COVER.h / COVER.w, cover,
    shelf: season => books.filter(b => b.season === season),
    // 나무에 다는 책: 모임마다 한 권씩, 네 권까지 (한 모임에 두 권 읽은 날의 둘째 권은 펼친 책과 격자에서 만난다)
    tree: season => books.filter((b, i, all) => b.season === season && (i === 0 || all[i - 1].season !== season || all[i - 1].meeting !== b.meeting)).slice(0, 4),
    preload: () => Promise.all(books.map(b => cover(b).ready)),
  };
}
