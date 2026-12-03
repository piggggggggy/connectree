/**
 * Contact 화면(v15)의 글.
 *
 * 초안이다(2026-12-02). 모임 소개는 About의 글을 줄여 옮겼고, 모임 링크는 src/data/seasons.ts에 적힌 트레바리 공개 클럽 페이지다.
 * 만든 사람의 이름과 메일은 본인이 공개에 동의한 것만 적는다(AGENTS.md 규칙 4).
 * 메일은 2026-12-02에 받은 주소다. 메일을 비워 두면(빈 문자열) 화면에는 '메일 준비 중'으로 나온다. 임시 주소를 지어 넣지 않는다.
 */
export interface Maker {
  /** 화면에 보일 이름(모임에서 쓰는 별명) */
  name: string;
  /** 캐릭터 그림의 파일 이름. assets/contact/<face>.png */
  face: 'leaf' | 'red' | 'samuel';
  /** 연락받을 메일. 비어 있으면 '메일 준비 중'으로 보인다 */
  email: string;
}

export const contact = {
  lead: '모임이 궁금하거나 이 페이지에 대해 하고 싶은 말이 있다면 편하게 연락해 주세요.',
  club: {
    name: 'Connect Everyone',
    /** 모임 그림(assets/contact/team.png)을 읽어 주는 글 */
    photoAlt: '책을 한 권씩 들고 모여 선 Connect Everyone 멤버들을 그린 흑백 그림',
    body: [
      'Connect Everyone은 책을 읽고 모여 서로의 고민과 생각을 나누는 독서 모임이에요.',
      '소프트 스킬과 협업, 그리고 인문학을 시즌마다 주제를 정해 함께 읽어요. 다음 모임 일정과 신청은 트레바리에서 볼 수 있어요.',
    ],
    link: { label: '트레바리에서 모임 보기', url: 'https://m.trevari.co.kr/product/73ba6a08-aeb1-446f-b0cd-c884c16083ba' },
  },
  makers: {
    title: '만든 사람들',
    list: [
      { name: 'Leaf', face: 'leaf', email: 'sykim10070@gmail.com' },
      { name: 'Red', face: 'red', email: 'baw6114@gmail.com' },
      { name: 'Samuel', face: 'samuel', email: 'pyt4105@gmail.com' },
    ] as Maker[],
  },
};
