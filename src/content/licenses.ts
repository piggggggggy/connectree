/**
 * 라이선스 화면(v15)에 보여 주는 외부 자료 목록.
 *
 * 기준 문서는 docs/credits.md 다. 자료를 더하거나 빼면 두 곳을 함께 고친다.
 * 사용 범위나 라이선스가 아직 확인되지 않은 자료가 생기면 pending에 그 사정을 적는다. 화면에도 '확인 중'으로 그대로 밝힌다(지금은 없다).
 */
export interface LicenseItem {
  name: string;
  /** 어디에 썼는가 */
  use: string;
  license: string;
  /** 자료의 출처 */
  url?: string;
  /** 아직 확인되지 않은 것. 있으면 화면에 '확인 중'으로 함께 적는다 */
  pending?: string;
}

export interface LicenseGroup {
  title: string;
  note?: string;
  items: LicenseItem[];
}

export const licenseIntro =
  'Connectree는 Connect Everyone 독서 모임의 기록으로 만든 랜딩 페이지입니다. 이 화면에 쓰인 글꼴·코드·이미지·음악의 출처와 라이선스를 밝힙니다.';

export const licenseGroups: LicenseGroup[] = [
  {
    title: '글꼴',
    items: [
      { name: 'Pretendard', use: '화면의 모든 글', license: 'SIL Open Font License 1.1', url: 'https://github.com/orioncactus/pretendard' },
    ],
  },
  {
    title: '코드',
    items: [
      { name: 'Astro', use: '페이지 빌드', license: 'MIT', url: 'https://astro.build' },
      { name: 'three.js', use: '숲과 나무, 나무에 놓인 책(3D)', license: 'MIT', url: 'https://threejs.org' },
      { name: 'EZ-Tree', use: '절차적 나무 생성과 나무껍질·잎 텍스처', license: 'MIT', url: 'https://github.com/dgreenheck/ez-tree' },
      { name: 'GSAP', use: '스크롤에 묶인 움직임', license: 'GSAP Standard License (무료)', url: 'https://gsap.com/standard-license' },
      { name: 'Matter.js', use: '물리 장면', license: 'MIT', url: 'https://brm.io/matter-js/' },
    ],
  },
  {
    title: '이미지·음악과 기록',
    note: '책 표지와 책 제목의 권리는 각 저작권자에게 있습니다. 문제가 되는 자료가 있으면 알려 주세요. 바로 내리겠습니다.',
    items: [
      {
        name: '책 표지 40장',
        use: '시즌마다 함께 읽은 책을 보여 주는 데 사용',
        license: '트레바리 독서모임 이미지를 사용했습니다. 표지의 권리는 각 출판사에 있습니다.',
        url: 'https://m.trevari.co.kr',
      },
      {
        name: '시즌 나무 10그루',
        use: '시즌마다 한 그루씩 서 있는 나무 모델과 잎 그림',
        license: 'Claude와 Higgsfield로 생성',
      },
      { name: '첫 화면 항공뷰', use: '출품 페이지 첫 화면의 숲 사진풍 이미지', license: 'OpenAI ImageGen으로 만든 AI 생성 이미지' },
      { name: '배경 음악 「자라는 나무」', use: '숲에 들어서면 흐르는 음악', license: 'Higgsfield로 만든 AI 생성 음악' },
      { name: '모임 기록', use: '시즌 이름, 모임 날짜, 책마다의 주제와 이야기 보따리', license: 'Connect Everyone 독서 모임의 발제문을 다듬어 쓴 글' },
    ],
  },
];
