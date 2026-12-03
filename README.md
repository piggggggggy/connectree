# Connectree

<img src="src/assets/contact/team.png" alt="책을 한 권씩 들고 모여 선 Connect Everyone 멤버들을 그린 흑백 그림" width="720">

서로의 이야기가 선명해지는 공간. Connect Everyone에서 함께 읽고 나눈 이야기를 언제든 다시 꺼내 볼 수 있는 곳입니다.

**[connectree.pages.dev](https://connectree.pages.dev/)** 에서 볼 수 있습니다. [Parallax 제1회 해커톤(랜딩톤)](https://hackathon.parallax.kr/) 출품작입니다.

인트로에서 숲으로 걸어 들어가 시즌마다 나무 한 그루와 그때 읽은 책을 보고, 위에서 숲 전체를 내려다본 뒤 책 격자에서 끝납니다. 페이지는 한 장이고, 펼친 책과 Contact, License는 같은 페이지 안에서 열립니다.

## Connect Everyone

Connect Everyone은 책을 읽고 모여 서로의 고민과 생각을 나누는 독서 모임이에요.

소프트 스킬과 협업, 그리고 인문학을 시즌마다 주제를 정해 함께 읽어요. 다음 모임 일정과 신청은 트레바리에서 볼 수 있어요.

[트레바리에서 모임 보기](https://m.trevari.co.kr/product/73ba6a08-aeb1-446f-b0cd-c884c16083ba)

## 만든 사람들

모임이 궁금하거나 이 페이지에 대해 하고 싶은 말이 있다면 편하게 연락해 주세요.

| <img src="src/assets/contact/leaf.png" alt="" width="96"> | <img src="src/assets/contact/red.png" alt="" width="96"> | <img src="src/assets/contact/samuel.png" alt="" width="96"> |
|:---:|:---:|:---:|
| **Leaf** | **Red** | **Samuel** |
| [sykim10070@gmail.com](mailto:sykim10070@gmail.com) | [baw6114@gmail.com](mailto:baw6114@gmail.com) | [pyt4105@gmail.com](mailto:pyt4105@gmail.com) |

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
  pages/index.astro       페이지 (라우트는 이것 하나)
  grove-books.astro       화면 전체: 인트로, 숲, 메뉴, 덩굴 내비
  components/             인트로, 숲 화면, 메뉴, 덩굴 내비
  scenes/grove-books/     3D 숲 장면 (three.js)
  scripts/                인트로, 펼친 책, 책 격자, 메뉴
  content/                시즌 기록, 인트로 문장, Contact와 License 글
  assets/                 시즌 나무 모델과 잎 그림, Contact 그림
  data/seasons.ts         실제 모임 기록 (docs/seasons.md)
  styles/                 색과 간격 토큰, 화면 스타일
public/covers/            책 표지
docs/                     시즌 기록, 외부 자료 출처
```

## 기술

Astro(정적 빌드), TypeScript, three.js. 외부 자료의 출처와 라이선스는 [docs/credits.md](docs/credits.md)에 있습니다.
