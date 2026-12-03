# Connectree

Connect Everyone 북클럽이 열 번의 시즌 동안 함께 읽고 나눈 이야기를 모아 둔 랜딩 페이지입니다.
[Parallax 제1회 해커톤(랜딩톤)](https://hackathon.parallax.kr/) 출품작입니다.

인트로에서 숲으로 걸어 들어가 시즌마다 나무 한 그루와 그때 읽은 책을 보고, 위에서 숲 전체를 내려다본 뒤 책 격자에서 끝납니다. 페이지는 한 장이고, 펼친 책과 Contact, License는 같은 페이지 안에서 열립니다.

## 실행

Node.js 22.12 이상이 필요합니다.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # dist/ 에 index.html 한 장
npm run check    # 타입 검사
```

## 구조

```
src/
  pages/index.astro                 페이지 (라우트는 이것 하나)
  prototypes/kim/grove-books.astro  화면 전체: 인트로, 숲, 메뉴, 덩굴 내비
  prototypes/kim/scenes/grove-books 3D 숲 장면 (three.js)
  prototypes/kim/scripts            인트로, 펼친 책, 책 격자, 메뉴
  prototypes/kim/content            시즌 기록, 인트로 문장, 라이선스 글
  prototypes/kim/assets             시즌 나무 모델과 잎 그림
  prototypes/park                   Contact 글과 그림, 인트로 문장
  data/seasons.ts                   실제 모임 기록 (docs/seasons.md)
public/covers/                      책 표지
docs/                               시즌 기록, 외부 자료 출처
```

폴더 이름의 `prototypes/kim`, `prototypes/park`은 작업하던 저장소의 사람별 폴더를 그대로 옮긴 것입니다.

## 기술

Astro(정적 빌드), TypeScript, three.js. 외부 자료의 출처와 라이선스는 [docs/credits.md](docs/credits.md)에 있습니다.
