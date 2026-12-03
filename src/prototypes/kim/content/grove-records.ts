/**
 * v12 숲과 책(grove-library)이 읽는 책 기록.
 *
 * src/data/seasons.ts(모임 날짜, 책 제목·저자·ISBN)와 docs/seasons.md(시즌 이름·묻는 것·한마디,
 * 회차마다 선명해지기를 바란 것과 이야기 보따리)를 합친다. 문서가 바뀌면 화면도 따라 바뀐다.
 * 회차 문단과 이야기 보따리는 발제문을 다듬어 쓴 글이다. 화면에서 누군가의 말처럼 인용하지 않는다(docs/seasons.md '읽는 법').
 */
import { seasons } from '../../../data/seasons';
import md from '../../../../docs/seasons.md?raw';

export interface GroveBook {
  title: string;
  /** 목록에 쓰는 짧은 제목(긴 부제를 뗀 것) */
  short: string;
  author: string;
  /** 표지 파일 이름(public/covers/<ISBN>.jpg). 없으면 빈 문자열 */
  isbn: string;
  /** YYYY.MM.DD */
  date: string;
  /** 시즌 안에서 몇 번째 모임인가(1부터) */
  meeting: number;
  /** 그날 선명해지기를 바란 것 */
  hope: string;
  /** 이야기 보따리 */
  talks: string[];
  /** 아직 열리지 않은 모임 */
  planned: boolean;
}

export interface GroveShelf {
  no: number;
  /** YYYY.MM ~ YYYY.MM */
  range: string;
  name: string;
  /** 발제문에 시즌 이름이 없어 내용으로 붙인 이름이면 true. 화면에 그렇다고 밝힌다 */
  inferred: boolean;
  question: string;
  /** 시즌 한마디. 인용처럼 보이게 쓰지 않는다 */
  message: string;
  books: GroveBook[];
}

type Row = Pick<GroveShelf, 'range' | 'name' | 'inferred' | 'question'>;
type Note = Pick<GroveBook, 'hope' | 'talks' | 'planned'>;

// 표: | 시즌 | 기간 | 주제 | 묻는 것 |  (주제 끝의 * = 내용으로 붙인 이름)
const table = new Map<number, Row>();
for (const m of md.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)) {
  const name = m[3].trim();
  table.set(+m[1], { range: m[2].trim(), name: name.replace(/\*$/, ''), inferred: name.endsWith('*'), question: m[4].trim() });
}

const messages = new Map<number, string>();
for (const m of md.matchAll(/^## 시즌 (\d+) —[^\n]*\n\n> ([^\n]+)/gm)) messages.set(+m[1], m[2].trim());

// '### 시즌 1-3 책 제목 (저자)' 아래의 문단과 이야기 보따리. 열쇠는 '시즌-회차'
const notes = new Map<string, Note>();
for (const part of md.split(/^### /m).slice(1)) {
  const head = part.match(/^시즌 (\d+)-(\d+) (.+)$/m);
  if (!head) continue;
  const [body, bag = ''] = part.slice(head[0].length).split(/^#### 이야기 보따리$/m);
  const planned = /예정\)$/.test(head[3]);
  notes.set(`${head[1]}-${head[2]}`, {
    hope: planned ? '' : body.split(/^## /m)[0].trim(),
    talks: bag.split(/^## /m)[0].split('\n').map((l) => l.replace(/^- ?/, '').trim()).filter(Boolean),
    planned,
  });
}

export const SHELVES: GroveShelf[] = seasons.map((s) => {
  const row = table.get(s.no);
  if (!row) throw new Error(`docs/seasons.md 표에 시즌 ${s.no}이 없다`);
  return {
    no: s.no,
    ...row,
    message: messages.get(s.no) ?? '',
    books: s.meetings.flatMap((m, i) =>
      m.books.map((b) => {
        const note = notes.get(`${s.no}-${i + 1}`);
        if (!note) throw new Error(`docs/seasons.md 에 시즌 ${s.no}-${i + 1}이 없다`);
        return {
          title: b.title,
          short: b.title.length > 14 ? b.title.split(':')[0].trim() : b.title,
          author: b.author,
          isbn: b.isbn ?? '',
          date: m.date.replaceAll('-', '.'),
          meeting: i + 1,
          ...note,
        };
      }),
    ),
  };
});
