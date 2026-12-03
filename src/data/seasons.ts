/**
 * Connect Everyone 모임 기록 — 실제 자료.
 *
 * 출처: 트레바리 공개 클럽 페이지 (2026-11-23 확인)
 *   https://m.trevari.co.kr/product/73ba6a08-aeb1-446f-b0cd-c884c16083ba  (전체 모임·책 목록)
 *   https://m.trevari.co.kr/product/aef96e15-fae8-440d-b532-a4b09737deb9  (시즌 1 소개)
 *   https://m.trevari.co.kr/product/9d788d4b-edfc-4bf1-bc8b-57154973e4cd  (시즌 2 소개)
 * 출처: 회차별 발제문 docs/trevari/ (2026-11-24 확인) — 시즌 묶음과 주제
 * 출처: 트레바리 모임 페이지의 책 이미지 (2026-12-01 확인) — ISBN과 public/covers/<ISBN>.jpg
 *
 * 확실한 것: 모임 날짜와 책(제목·저자), 시즌 묶음, `themeInferred`가 없는 시즌의 주제.
 * 확인이 필요한 것: 시즌 6의 주제(추정), 시즌 10의 3·4회차 책.
 * `message`는 실제 기록이 아니다. 아래 Season의 설명을 본다.
 * 자세한 내용은 docs/seasons.md.
 */

export interface Book {
  title: string;
  author: string;
  isbn?: string;
}

export interface Meeting {
  /** YYYY-MM-DD */
  date: string;
  /** 한 모임에 두 권을 읽은 적이 있다. 책이 아직 정해지지 않았으면 빈 배열. */
  books: Book[];
}

export interface Season {
  no: number;
  /**
   * confirmed: 트레바리 시즌 페이지나 발제문으로 확인한 묶음
   * inferred: 모임을 네 번씩 순서대로 묶은 추정. 팀 확인 필요
   */
  grouping: 'confirmed' | 'inferred';
  /** 시즌 소개의 제목 문장. 공개 페이지에서 확인한 시즌만 있다. */
  headline?: string;
  /** 시즌 주제 한 줄. 시즌 소개나 발제문에 적힌 것. */
  theme?: string;
  /** 주제를 적은 글이 없어 책 구성으로 추정했으면 true. 화면에 확정된 것처럼 쓰지 않는다. */
  themeInferred?: boolean;
  /**
   * 시즌이 전하려던 것을 한 문장으로 줄인 한마디.
   * 발제문을 바탕으로 Teo의 말투를 빌려 새로 쓴 문장이다. Teo가 한 말이 아니므로 인용처럼 보이게 쓰지 않는다.
   */
  message?: string;
  meetings: Meeting[];
}

export const club = {
  name: '커넥트 에브리원',
  nameEn: 'Connect Everyone',
  /** 트레바리 클럽 페이지의 부제 */
  tagline: '소프트 스킬과 협업, 그리고 인문학',
  /** 초기 시즌의 한 줄 소개 */
  taglineEarly: '개발자의 인문학 클럽',
  leader: 'Teo',
  place: '트레바리 강남 아지트',
  since: '2023-10-26',
  /** 클럽 공지에 적힌 약속 */
  rules: [
    "'-님' 호칭을 쓰지 않고 닉네임으로 부른다",
    '극존칭과 극존대는 하지 않는다',
    '독후감(400자 이상)을 모임 이틀 전까지 낸다',
  ],
} as const;

export const seasons: Season[] = [
  {
    no: 1,
    grouping: 'confirmed',
    headline: '함께 멀리, 그리고 빠르게 갈 순 없을까요?',
    theme: '협업: 어떻게 함께 일하고, 더 잘 일하고, 성장할 것인가',
    message: '혼자 잘하는 법이 아니라, 함께 잘하는 법부터 알아봅시다.',
    meetings: [
      { date: '2023-10-26', books: [{ title: '더 골 1', author: '엘리 골드렛, 제프 콕스', isbn: '9791157685301' }] },
      { date: '2023-11-23', books: [{ title: '더 골 2', author: '엘리 골드렛', isbn: '9791157685417' }] },
      {
        date: '2023-12-28',
        books: [
          { title: '기버 1', author: '밥 버그, 존 데이비드 만', isbn: '9791189584719' },
          { title: '기버 2: 셀 모어', author: '밥 버그, 존 데이비드 만', isbn: '9791189584726' },
        ],
      },
      { date: '2024-01-25', books: [{ title: '더 팀: 성과를 내는 팀에는 법칙이 있다', author: '아사노 고지', isbn: '9788901239224' }] },
    ],
  },
  {
    no: 2,
    grouping: 'confirmed',
    headline: '함께 멀리, 그리고 빠르게 갈 순 없을까요?',
    theme: '인간관계와 나: 소프트 스킬보다 먼저, 삶을 대하는 태도',
    message: '기술보다 먼저, 삶을 대하는 태도입니다.',
    meetings: [
      { date: '2024-02-22', books: [{ title: '미움받을 용기', author: '기시미 이치로, 고가 후미타케', isbn: '9791168340770' }] },
      { date: '2024-03-28', books: [{ title: '휴먼카인드', author: '뤼트허르 브레흐만', isbn: '9791191056471' }] },
      { date: '2024-04-25', books: [{ title: '상처받지 않는 영혼', author: '마이클 A. 싱어', isbn: '9788998075088' }] },
      { date: '2024-05-23', books: [{ title: '미움받을 용기 2', author: '기시미 이치로, 고가 후미타케', isbn: '9791168340787' }] },
    ],
  },
  {
    no: 3,
    grouping: 'confirmed',
    theme: '결정적 순간의 대화: 이해관계가 엮이고 감정이 격해질 때 어떻게 소통할 것인가',
    message: '이기는 대화가 아니라, 의미를 나누는 대화를 해봅시다.',
    meetings: [
      { date: '2024-06-19', books: [{ title: '결정적 순간의 대화', author: '조셉 그레니', isbn: '9788934977964' }] },
      { date: '2024-07-17', books: [{ title: '당신의 분노에는 이유가 있다', author: '충페이충', isbn: '9791198632401' }] },
      { date: '2024-08-21', books: [{ title: '물고기는 존재하지 않는다', author: '룰루 밀러', isbn: '9791189327156' }] },
      { date: '2024-09-25', books: [{ title: '리더의 질문법', author: '에드거 샤인', isbn: '9791156759430' }] },
    ],
  },
  {
    no: 4,
    grouping: 'confirmed',
    theme: '협력: 각자의 이익이 모두의 손해가 될 때 어떻게 협력할 것인가',
    message: '협력은 믿음만이 아니라, 조건과 이야기로 만들어집니다.',
    meetings: [
      { date: '2024-10-16', books: [{ title: '협력의 진화', author: '로버트 액설로드', isbn: '9791198695444' }] },
      { date: '2024-11-20', books: [{ title: '두려움 없는 조직', author: '에이미 에드먼슨', isbn: '9791130625867' }] },
      { date: '2024-12-18', books: [{ title: '사피엔스', author: '유발 하라리', isbn: '9788934972464' }] },
      { date: '2025-01-15', books: [{ title: '비폭력대화', author: '마셜 B. 로젠버그', isbn: '9791185121369' }] },
    ],
  },
  {
    no: 5,
    grouping: 'confirmed',
    theme: '협력의 시대, 가치와 행복을 함께하는 법',
    message: '가치와 행복, 하나만 고르지 않아도 됩니다. 누군가를 도우면 됩니다.',
    meetings: [
      { date: '2025-02-19', books: [{ title: '시대예보: 호명사회', author: '송길영', isbn: '9791170611875' }] },
      { date: '2025-03-19', books: [{ title: '행복의 기원', author: '서은국', isbn: '9791171175864' }] },
      { date: '2025-04-16', books: [{ title: '기브 앤 테이크', author: '애덤 그랜트', isbn: '9788962605815' }] },
      { date: '2025-05-21', books: [{ title: '리더의 돕는 법', author: '에드거 샤인', isbn: '9791172540371' }] },
    ],
  },
  {
    no: 6,
    grouping: 'confirmed',
    theme: '뇌와 마음이 움직이는 방식을 알고, 나와 남을 이해하기',
    themeInferred: true,
    message: '자기 비난 대신 자기 이해로. 아는 것만으로 한 걸음 나아갑니다.',
    meetings: [
      { date: '2025-06-18', books: [{ title: '클루지', author: '개리 마커스', isbn: '9788901090184' }] },
      { date: '2025-07-16', books: [{ title: '생각에 관한 생각', author: '대니얼 카너먼', isbn: '9788934981213' }] },
      { date: '2025-08-20', books: [{ title: '나는 내가 죽었다고 생각했습니다', author: '질 볼트 테일러', isbn: '9791155811887' }] },
      { date: '2025-09-17', books: [{ title: '나를 알고 싶을 때 뇌과학을 공부합니다', author: '질 볼트 테일러', isbn: '9791155814512' }] },
    ],
  },
  {
    no: 7,
    grouping: 'confirmed',
    theme: '집단의 지성: 왜 똑똑한 사람들이 모였는데 멍청한 결정을 하게 될까',
    message: '모이는 것만으로는 부족합니다. 다름이 작동해야 합니다.',
    meetings: [
      { date: '2025-10-22', books: [{ title: '집단의 힘', author: '박귀현', isbn: '9791156754459' }] },
      { date: '2025-11-19', books: [{ title: '신뢰의 과학', author: '피터 H. 킴', isbn: '9791172540050' }] },
      { date: '2025-12-17', books: [{ title: '팀워크의 부활', author: '패트릭 렌시오니', isbn: '9791168120112' }] },
      { date: '2026-01-21', books: [{ title: '다이버시티 파워', author: '매슈 사이드', isbn: '9791168124141' }] },
    ],
  },
  {
    no: 8,
    grouping: 'confirmed',
    theme: 'AI 시대의 전달: 내 머릿속에 있는 것을 어떻게 제대로 전달할 수 있을까',
    message: '내 머릿속의 WHY를, 상대의 머릿속에 그려봅시다.',
    meetings: [
      { date: '2026-02-25', books: [{ title: '스타트 위드 와이', author: '사이먼 사이넥', isbn: '9791198985637' }] },
      { date: '2026-03-18', books: [{ title: '기획의 정석', author: '박신영', isbn: '9788984073661' }] },
      { date: '2026-04-15', books: [{ title: '바바라 민토, 논리의 기술', author: '바바라 민토', isbn: '9788984059719' }] },
      { date: '2026-05-20', books: [{ title: '시대예보: 경량문명의 탄생', author: '송길영', isbn: '9791170613114' }] },
    ],
  },
  {
    no: 9,
    grouping: 'confirmed',
    theme: 'AI 시대를 살아가는 마음가짐',
    message: 'AI는 대신해 주지 않습니다. 내가 얼마나 명료한지 비춰 줄 뿐입니다.',
    meetings: [
      { date: '2026-06-17', books: [{ title: '명료함', author: '탁민 오', isbn: '9791199649415' }] },
      { date: '2026-07-15', books: [{ title: '결핍은 우리를 어떻게 변화시키는가', author: '센딜 멀레이너선, 엘다 샤퍼', isbn: '9791192999739' }] },
      { date: '2026-08-19', books: [{ title: '더 골 2', author: '엘리 골드렛', isbn: '9791157685417' }] },
      { date: '2026-09-16', books: [{ title: '희망찬 회의론자', author: '자밀 자키', isbn: '9791172540463' }] },
    ],
  },
  {
    no: 10,
    grouping: 'confirmed',
    headline: '하지 않고도 더 잘할 수 있을까?',
    theme: 'AI가 더 많은 일을 대신하는 시대에, 무엇을 연습해야 더 유능해질까',
    message: '더 빨리가 아니라, 무엇을 하지 않을지 물어봅시다.',
    meetings: [
      { date: '2026-10-21', books: [{ title: '더 골 1', author: '엘리 골드렛', isbn: '9791172102111' }] },
      { date: '2026-11-18', books: [{ title: '지식의 착각', author: '스티븐 슬로먼, 필립 페른백', isbn: '9788984076877' }] },
      // 아래 두 번은 아직 열리지 않았다. 트레바리 목록의 순서로 넣었고 팀 확인이 필요하다.
      { date: '2026-12-16', books: [{ title: '학습하는 조직', author: '피터 센게', isbn: '9788998342142' }] },
      { date: '2027-01-20', books: [{ title: '사람냄새', author: '박창선', isbn: '9791199252073' }] },
    ],
  },
];

/**
 * 어느 시즌에 속하는지 확인하지 못한 모임.
 * 트레바리 목록에 시즌 10의 네 번 뒤로 잡혀 있는 날짜다. 책은 아직 정해지지 않았다.
 */
export const unassigned: Meeting[] = [
  { date: '2027-02-17', books: [] },
  { date: '2027-03-17', books: [] },
];

/** 날짜순 전체 모임 */
export const allMeetings: Meeting[] = [...seasons.flatMap((s) => s.meetings), ...unassigned].sort((a, b) =>
  a.date.localeCompare(b.date),
);

/** 함께 읽은 책(중복 제거, 읽은 순서). 아직 정해지지 않은 모임은 빠진다. */
export const allBooks: Book[] = allMeetings
  .flatMap((m) => m.books)
  .filter((book, i, list) => list.findIndex((b) => b.title === book.title) === i);
