/* Connectree 숲 여정 프로토타입 v15 (v12 장면 scenes/grove-library/index.js 를 복사해 책만 남긴 판)
   뺀 것: 시즌 카드(이름표·말·시즌 문장·책 목록·참고)와 연결선, 책이 아닌 열매, 열매 끌기·합치기.
   남긴 것: 나무에 놓인 책(./tree-books.js), 끝없는 책 격자·펼쳐지는 책(scripts/grove-books/), 책 목록(scripts/grove-library/library.js), 책 기록(content/grove-records.ts)
   한 파일에 순서대로 들어 있다. 아래 차례의 제목으로 검색하면 그 부분으로 간다.
   - 시즌 데이터(S), 타임라인 상수(T_S0, DESC, GROW, REVEAL ...)
   - 셰이더 조각: 가림 구멍(HOLE_GLSL), 성장(GROW_GLSL), 마우스 바람(TOUCH_GLSL), 바람(sway)
   - 바닥과 선명한 발밑 땅(patch)
   - 나무 불러오기(loadTree), 잎 늘리기(densify), 성장 데이터 굽기(prepGrowth)
   - 배경 숲, 씨앗, 책 자리
   - 카메라 샷(buildShots)과 스크롤 → 카메라
   - 걸림 턱(snap), 나무 돌리기와 복귀(spin), 책 누르기(fx)
   - frame(): 매 프레임의 성장·보이기·렌더·화면 글자
*/
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SHELVES } from '../../content/grove-records';
import { createLibrary } from '../../scripts/grove-library/library.js';
import { createTreeBooks } from './tree-books.js';
import { createBookView } from '../../scripts/grove-books/book-view.js';
import { createBookGrid } from '../../scripts/grove-books/book-grid.js';
// 나무 모델과 잎 그림은 choi/fixture에서 가져온 것이다. 파일 주소는 Vite가 만들어 준다.
// 같은 폴더의 .json(GLB를 base64로 담은 원본)은 다른 시안이 쓴다. 여기서는 그것을 풀어 무손실로 압축한 .glb만 묶는다(받는 양이 3.6MB에서 절반 아래로 줄고, 받은 뒤 글자를 다시 바이트로 푸는 일이 없다)
// .glbz는 그 .glb를 gzip으로 한 번 더 누른 것이다(2.7MB → 1.9MB). CDN이 .glb를 압축해 보내는지에 기대지 않으려고 미리 눌러 두고 브라우저에서 푼다
// .json(원본)은 압축을 풀 WebAssembly가 막힌 브라우저(예: 아이폰 잠금 모드)에서만 받는다
const TREE_FILES = import.meta.glob('../../assets/grove-library/trees/*.{glb,glbz,json,webp}', {query: '?url', import: 'default', eager: true});
const treeFile = file => TREE_FILES[`../../assets/grove-library/trees/${file}`];
// 폭이 좁은 화면(세로로 든 휴대폰)에서는 잎 그림을 절반 크기(512px)로 받는다. 캔버스 폭이 600px이 안 돼 1024px 그림과 화면에서 구별되지 않고, 받는 양은 1.3MB에서 0.5MB로 준다.
// 가로로 눕힌 휴대폰이나 높이만 낮은 창은 캔버스가 넓으므로 큰 그림을 쓴다
const LEAF_SMALL = import.meta.glob('../../assets/grove-library/trees-512/*.webp', {query: '?url', import: 'default', eager: true});
const SMALL_SCREEN = innerWidth < 600;
const leafFile = name => (SMALL_SCREEN && LEAF_SMALL[`../../assets/grove-library/trees-512/${name}.webp`]) || treeFile(`${name}.webp`);
const COVER_DIR = '/covers/';   // 실제 책 표지(public/covers/<ISBN>.webp). .jpg는 다른 시안이 쓰는 원본(458px)이고, 여기서는 표지를 그리는 캔버스(300×420, library.js의 COVER)에 맞춰 줄인 WebP를 받는다

/* ---------- 시즌 내용 (팀이 정리한 시즌 문장. 시즌 1~2는 책 주제로 짐작한 문장) ---------- */
const AX = [{n:'소프트 스킬', c:'#3F7A55'}, {n:'협업', c:'#6F5AA8'}, {n:'인문학', c:'#B07A2A'}];
const S = [
 {f:'07-autumn', c:'#d7621e', topic:'협업', ax:[1], guess:1, how:'협업을 태도가 아니라 {목표와 병목의 문제}로 풀어서,', why:'“다들 열심히 하는데 왜 일이 쌓일까”라는 자기 경험에서 바로 시작할 수 있어요.', ref:'더 골의 제약 이론. 전체 속도는 가장 느린 한 곳이 정해요.', books:['더 골 1','더 골 2','기버 1','더 팀']},
 {f:'02-blossom', c:'#e3a593', topic:'인간관계와 나', ax:[0,2], guess:1, how:'소프트 스킬을 요령이 아니라 {삶을 대하는 태도}에서 출발시켜서,', why:'기술을 배우기 전에 내가 사람을 어떻게 대하고 싶은지부터 정리하게 돼요.', ref:'미움받을 용기의 과제의 분리. 내 몫과 남의 몫을 나눠 보는 아들러 심리학 개념이에요.', books:['미움받을 용기','휴먼카인드','상처받지 않는 영혼','미움받을 용기 2']},
 {f:'03-willow', c:'#7fb8ab', topic:'결정적 순간의 대화', ax:[0], how:'소프트 스킬을 {감정이 격해지는 순간의 대화}로 좁혀서,', why:'다음 회의에서 바로 써볼 말 한마디를 얻어 가요.', say:'말할까 말까 하는 것도 말하고 나면 괜찮은 게 대부분이었다.', ref:'책의 공유 의미의 풀. 서로 아는 사실과 의미가 많아질수록 결정이 좋아진다는 개념이에요.', books:['결정적 순간의 대화','당신의 분노에는 이유가 있다','물고기는 존재하지 않는다','리더의 질문법']},
 {f:'04-midsummer', c:'#3f6a3a', topic:'협력', ax:[1,2], how:'협업을 선의가 아니라 {조건과 이야기}로 다뤄서,', why:'협력이 안 될 때 사람 탓 대신 구조를 보게 돼요.', say:'우리는 왜 질문하거나 모르는것을 두려워할까?', ref:'구글의 프로젝트 아리스토텔레스. 180개 팀을 살핀 뒤 심리적 안전감을 팀 효과의 첫째 요인으로 꼽았어요.', books:['협력의 진화','두려움 없는 조직','사피엔스','비폭력대화']},
 {f:'05-golden', c:'#e0a433', topic:'가치와 행복을 함께하는 법', ax:[1,2], how:'협업의 끝을 {돕는 일}에 두어서,', why:'성과와 행복 중 하나를 포기해야 한다는 부담을 내려놓게 돼요.', say:'나에게는 매우 사소하지만 상대방에게는 아주 큰 것일 수 있다.', ref:'기브 앤 테이크의 5분의 친절. 내게 5분이면 되는 도움부터 건네라는 원칙이에요.', books:['시대예보: 호명사회','행복의 기원','기브 앤 테이크','리더의 돕는 법']},
 {f:'06-mist', c:'#b9a9c4', topic:'뇌과학과 자기이해', ax:[2], how:'사람에 대한 질문을 {뇌과학}으로 받쳐서,', why:'나와 남의 실수를 비난 대신 이해로 볼 근거가 생겨요.', say:'내가 통제할 수 있다는 믿음은 과연 진짜인지..', ref:'생각에 관한 생각의 시스템 1과 시스템 2. 빠른 직관과 느린 숙고를 나눠 보는 틀이에요.', books:['클루지','생각에 관한 생각','나는 내가 죽었다고 생각했습니다','나를 알고 싶을 때 뇌과학을 공부합니다']},
 {f:'01-spring-shoots', c:'#c9cf52', topic:'집단의 지성', ax:[1], how:'협업을 개인에서 {집단의 판단}으로 넓혀서,', why:'똑똑한 사람들이 모여도 왜 틀리는지 알고 다른 의견을 꺼낼 용기를 얻어요.', say:'대다수가 동의할 때 소수의 의견은 과연 중요할까?', ref:'2010년 사이언스의 집단 지성 연구. 집단의 지성은 개인 지능보다 사회적 민감성, 고른 발언 기회와 관련이 있었어요.', books:['집단의 힘','신뢰의 과학','팀워크의 부활','다이버시티 파워']},
 {f:'08-wind', c:'#ec9d1c', topic:'AI 시대의 전달', ax:[0], how:'소프트 스킬을 {전달}로 옮겨서,', why:'사람에게든 AI에게든 내 생각을 구조 있게 말하는 법을 익혀요.', say:'내 구조를 AI에게 잘 전달하려면 어떻게 해야할까?', ref:'골든 서클(왜, 어떻게, 무엇 순서)과 민토 피라미드(결론 먼저).', books:['스타트 위드 와이','기획의 정석','바바라 민토, 논리의 기술','시대예보: 경량문명의 탄생']},
 {f:'09-fir', c:'#386369', topic:'AI 시대를 살아가는 마음가짐', ax:[2], how:'사람에 대한 질문을 {AI 시대의 나}에게 돌려서,', why:'도구가 바뀌어도 흔들리지 않을 내 기준을 말로 꺼내 보게 돼요.', say:'나의 시야가 좁아진다고 느껴지는 상황들은 어떤상황들이였을까?', ref:'결핍 연구의 사탕수수 농부 실험. 같은 농부가 수확 전 가난할 때 수확 후보다 인지 수행이 떨어졌어요.', books:['명료함','결핍은 우리를 어떻게 변화시키는가','더 골 2 (재독)','희망찬 회의론자']},
 {f:'10-cedar', c:'#8fa58a', topic:'AI와 함께 일하기', ax:[1], how:'협업의 상대를 {AI까지} 넓혀서,', why:'무엇을 맡기고 무엇을 직접 할지 스스로 정하는 연습을 해요.', say:'AI에게 어디까지 맡겨도 되는걸까?', ref:'설명 깊이의 착각. 원리를 안다고 믿었던 사람들이 직접 설명해 본 뒤에는 자기 이해도를 낮춰 평가했어요.', books:['더 골 1 (재독)','지식의 착각','학습하는 조직 (예정)','사람냄새 (예정)']},
];
S.forEach((s, i) => { s.topic = SHELVES[i].name; });   // 시즌 이름은 실제 기록(docs/seasons.md)을 따른다. how·why·say·ref는 choi가 정리한 시즌 문장 그대로다
/* 시즌 나무의 배색 다듬기. 나무 파일의 색은 그루마다 따로 정해져 있어서 열 그루를 함께 보면(특히 위에서 본 숲) 채도가 높은 주황과 연두가 따로 놀았다.
   파일은 그대로 두고 그릴 때 그루마다 색상을 조금 돌리고(도), 채도와 밝기를 곱한다. 원칙은 셋이다
   ① 전체 채도를 한 단계 낮춰 한 벌의 색으로 묶는다 ② 가장 튀던 주황(1, 8)과 연두(7)를 많이 누른다 ③ 서로 붙어 있는 5번(황금)과 8번이 같은 주황으로 겹치지 않게 8번을 붉은 쪽으로 옮긴다
   TONE[i] = [색상 돌리기(도, +는 노랑에서 초록 쪽), 채도, 밝기]. 시즌 색 s.c(점, 씨앗, 책장)도 같은 식으로 맞춘다 */
const TONE = [[5, 0.74, 0.98], [0, 0.86, 1], [0, 0.86, 1], [0, 0.9, 1.1], [3, 0.76, 0.98], [0, 0.9, 1], [12, 0.72, 0.9], [-15, 0.8, 0.82], [0, 0.92, 1.06], [0, 0.95, 1]];
const grade = (c, [h, sat, val]) => { const a = h * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), k = 0.57735, d = k * (c.r + c.g + c.b) * (1 - ca);
  const r = c.r * ca + k * (c.b - c.g) * sa + k * d, g = c.g * ca + k * (c.r - c.b) * sa + k * d, b = c.b * ca + k * (c.g - c.r) * sa + k * d, l = 0.299 * r + 0.587 * g + 0.114 * b;
  return c.setRGB(Math.min(1, Math.max(0, (l + (r - l) * sat) * val)), Math.min(1, Math.max(0, (l + (g - l) * sat) * val)), Math.min(1, Math.max(0, (l + (b - l) * sat) * val))); };
S.forEach((s, i) => { s.c = '#' + grade(new THREE.Color(s.c), TONE[i]).getHexString(); });
const TONE_GLSL = `uniform vec3 uTone;
vec3 toneGrade(vec3 c, float hue, float sat){ const vec3 k = vec3(0.57735); float ca = cos(hue), sa = sin(hue);
  c = c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca); float l = dot(c, vec3(0.299, 0.587, 0.114)); return max(mix(vec3(l), c, sat) * uTone.z, 0.0); }
`;
/* 숲 한가운데 시즌 나무 10그루의 자리 (x, z). 카메라는 +z 쪽에서 들어온다. 가을 나무(시즌 7)가 맨 앞 */
const POS = [[0.25,-1.05],[-0.55,-0.95],[-0.2,-0.15],[-0.75,0.55],[0.95,0.35],[-1.15,-0.2],[0.15,0.75],[0.6,-0.4],[1.5,-0.35],[1.05,-1.1]];
const CEN = new THREE.Vector3(0.24, 0, -0.27);

/* ---------- 스크롤 시간표 (단위 vh) ---------- */
// 시즌 화면: REVEAL 동안 책이 한 권씩 놓인다. 다 놓인 자리(STOP_AT)에는 스크롤이 잠깐 걸리는 턱이 있다 (아래 '걸림 턱'). v12보다 짧다(카드가 없어서)
// 한 그루의 구간: 옆으로 이동(DESC) → 씨앗에서 자람(GROW) → 시즌 내용(HOLD) → 떠남(LEAVE). 처음 항공 화면은 없고, 글자를 지나면 바로 1번 나무 자리로 간다
// 숲으로 걸어 들어가는 길(제목이 사라진 60부터 1번 나무로 떠나는 T_S0까지)은 자동 재생을 걷어 내고 스크롤로 걷게 하니 금방 지나가서 WALK_K배로 늘렸다(park의 작업을 옮김).
// walk(x) = 늘리기 전의 시각 x가 지금 어디인가. 이 길에 걸린 것(자막, 1번 나무의 성장)은 모두 walk()로 적어 서로의 순서와 간격을 지킨다
// 1.75배는 너무 길었다: 인트로를 다 읽고 들어왔는데 숲 속에서 화면 세 장 반(350vh)을 더 굴려야 첫 나무에 닿아 흐름이 늘어졌다. 1.15배(230vh)는 반대로 휙 지나가서, 그 가운데인 1.45배(290vh)로 정했다
const WALK_K = 1.45, walk = x => 60 + (x - 60) * WALK_K;
const T_S0 = walk(260), DESC = 90, GROW = 110, REVEAL = 80, TAIL = 0, HOLD = REVEAL + TAIL, STOP_AT = 60, STOP_MS = 700, LEAVE = 25, STEP = DESC + GROW + HOLD + LEAVE;
const d0 = i => i === 0 ? T_S0 : T_S0 + DESC + HOLD + LEAVE + (i - 1) * STEP, A0 = i => d0(i) + DESC + (i === 0 ? 0 : GROW);   // 1번 나무는 들어가는 동안 미리 자라서 성장 구간이 없다      // d0 = 그 나무로 떠나는 시점, A0 = 다 자라고 내용이 시작되는 시점
const T_LAST = A0(9) + HOLD, T_TOP2 = T_LAST + 160, T_MAP = T_TOP2 + 110, T_END = T_MAP + 90;   // 올라옴(v12의 100vh는 지면에서 꼭대기까지 오르기에 급해서 160vh로 늘렸다) → 가운데 통계 판 → (T_MAP) 판이 위쪽 한 줄로 줄고 나무 고르기
document.getElementById('spacer').style.height = `calc(${T_END}vh + 100vh)`;

/* ---------- 렌더러: 선명한 주인공 캔버스 + 흐려지는 배경 캔버스 ---------- */
const glc = document.getElementById('gl'), bgc = document.getElementById('bg'), bgx = bgc.getContext('2d');
// 윤곽선 겹(#ol): 위에서 본 숲에서 가리킨 나무의 테두리만 그리는 2D 캔버스. 장면 캔버스 위에 얹는다(drawOutline)
const olc = document.getElementById('ol'), olx = olc.getContext('2d'), olTmp = document.createElement('canvas'), olTx = olTmp.getContext('2d');
const OL_COLOR = getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim();
const R = new THREE.WebGLRenderer({canvas: glc, antialias: true, alpha: true});
R.outputColorSpace = THREE.SRGBColorSpace;
/* 흐린 배경 겹은 WebGL 안에서 흐린다. 처음에는 배경 캔버스에 CSS filter: blur()를 걸었는데, 내용이 매 프레임 바뀌므로 브라우저가 화면 해상도(레티나는 2배)로
   그 겹을 매 프레임 다시 흐렸다. 시즌 화면에서 그리는 시간의 4분의 3이 이것이었고(14ms 중 11ms), 숲에서 첫 나무 앞에 서는 순간부터 프레임이 떨어졌다.
   한때 2D 캔버스의 filter로 옮겼지만 Safari(아이폰 포함)에는 그 기능이 없어 그쪽은 그대로 느렸다. 그래서 어느 브라우저에서나 같은 방법을 쓴다:
   배경 겹을 줄인 크기(BG_K배)의 렌더 타깃에 그리고(bgA), 가로·세로로 두 번씩 흐려(bgB·bgC), 화면 캔버스의 왼쪽 아래 구석에 찍은 뒤 배경 캔버스로 옮긴다.
   가우스 흐림을 두 번 겹치면 반경이 √2배가 되므로 한 번의 반경은 그만큼 줄인다. 채도와 밝기(전에는 CSS의 saturate·brightness)도 마지막에 함께 입힌다 */
const BG_K = 0.4;      // 흐린 배경 겹의 해상도(화면 캔버스의 몇 배인가). 흐려서 보여 주는 겹이라 이만큼이면 충분하다
const bgRT = o => { const t = new THREE.WebGLRenderTarget(4, 4, o); t.texture.colorSpace = THREE.SRGBColorSpace; return t; };
// bgA에는 멀티샘플링을 쓰지 않는다. 4배로 켜 보니 시즌 화면의 그리는 시간이 5ms에서 14ms로 늘었다. 계단은 아래의 흐림이 지운다(흐림에 바닥값을 둔다)
const bgA = bgRT({}), bgB = bgRT({depthBuffer: false}), bgC = bgRT({depthBuffer: false});
const blurMat = new THREE.ShaderMaterial({depthTest: false, depthWrite: false, fog: false,
  uniforms: {tex: {value: null}, dir: {value: new THREE.Vector2()}, tone: {value: new THREE.Vector3(1, 1, 0)}},      // dir = 한 칸의 방향과 거리(텍스처 좌표), tone = (채도, 밝기, 마지막 단계인가)
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tex; uniform vec2 dir; uniform vec3 tone; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tex, vUv).rgb; float sum = 1.0;
      for (int i = 1; i <= 8; i++){ float f = float(i), w = exp(-0.5 * f * f / 9.0); c += (texture2D(tex, vUv + dir * f).rgb + texture2D(tex, vUv - dir * f).rgb) * w; sum += 2.0 * w; }      // 한 칸 = 표준편차의 3분의 1
      gl_FragColor = vec4(c / sum, 1.0);
      #include <colorspace_fragment>
      if (tone.z > 0.5){ float l = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor.rgb = mix(vec3(l), gl_FragColor.rgb, tone.x) * tone.y; }
    }`});
const blurScene = new THREE.Scene(), blurCam = new THREE.Camera();
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat); m.frustumCulled = false; blurScene.add(m); }
// from을 흐려 to에 그린다(to가 없으면 화면 캔버스의 왼쪽 아래 구석 w×h). sx·sy = 한 칸의 거리(텍스처 좌표)
function blurPass(from, to, sx, sy, last, w, h, dpr){
  blurMat.uniforms.tex.value = from.texture; blurMat.uniforms.dir.value.set(sx, sy); blurMat.uniforms.tone.value.z = last ? 1 : 0;
  R.setRenderTarget(to);
  if (!to){ R.setViewport(0, 0, w / dpr, h / dpr); R.setScissor(0, 0, w / dpr, h / dpr); R.setScissorTest(true); }
  R.render(blurScene, blurCam);
  if (!to){ R.setScissorTest(false); R.setViewport(0, 0, innerWidth, innerHeight); }
}
/* 가림 뚫기(오클루전 컷아웃): 주인공 나무를 가리는 나무는 치우지 않고, 주인공 둘레만 디더 패턴으로 점점 뚫는다.
   uHole = 구멍 중심(x, y)과 반지름(x, y), 화면 픽셀 / uHoleZ = (주인공까지의 깊이, 켜짐 0~1, 가장자리가 풀리기 시작하는 지점)
   구멍은 조리개처럼 반지름이 커지며 열린다. 흐린 배경 겹은 가장자리를 넓게 풀고, 선명한 주인공 겹은 좁게 푼다 */
const uHole = {value: new THREE.Vector4(0, 0, 1, 1)}, uHoleZ = {value: new THREE.Vector3(0, 0, 0.5)};
const HOLE_GLSL = `
uniform vec4 uHole; uniform vec3 uHoleZ; varying float vHoleDepth;
float holeNoise(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void holeCut(){
  if (uHoleZ.y <= 0.001) return;
  vec2 d = (gl_FragCoord.xy - uHole.xy) / uHole.zw;
  float a = atan(d.y, d.x), r = length(d) * (1.0 + 0.07 * sin(a * 5.0 + 1.3) + 0.045 * sin(a * 9.0 + 0.4));   // 가장자리를 울퉁불퉁하게
  float inside = 1.0 - smoothstep(uHoleZ.z, 1.0, r);
  float front = smoothstep(-0.1, 0.1, uHoleZ.x - vHoleDepth);                  // 주인공 나무보다 앞에 있는 것만
  float nearCam = 1.0 - smoothstep(0.3, 1.0, vHoleDepth);                      // 카메라 코앞의 잎은 따로 지운다
  if (max(inside * front, nearCam * uHoleZ.y) > holeNoise(gl_FragCoord.xy)) discard;
}
`;
const SKY = new THREE.Color('#F1E7D0');
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(SKY, 8, 21);
const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 80);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TREE_K = 1.2;   // 시즌 나무 크기 배율 (열매, 카메라 높이, 구멍, 선명한 땅이 함께 따라간다)
const uTime = {value: 0}, uFade = {value: 0}, forest = [], gp = Array(10).fill(0);   // uFade = 배경 숲의 보이기 0~1, forest = 배경 숲 메시들, gp = 나무별 성장 진행
const TOUCH_N = 6, TOUCH_R = 0.26, TOUCH_PUSH = 0.364, TOUCH_RING = 0.182, TOUCH_FADE = 1.45;   // 마우스 바람: 자취 개수, 반경(화면 높이의 절반 = 1), 쏠림, 여운 떨림, 잦아드는 빠르기
const uTouch = {value: Array.from({length: TOUCH_N}, () => new THREE.Vector4(0, 0, -100, 0))}, uTouchD = {value: Array.from({length: TOUCH_N}, () => new THREE.Vector2())}, uAspect = {value: 1};
// 위에서 본 숲에서는 잎만이 아니라 나무가 통째로 쏠린다(시즌 나무와 배경 나무 모두). uMap = 위에서 본 숲이 얼마나 다 떴는가 0~1, TOUCH_LEAN = 통째로 쏠리는 크기
const uMap = {value: 0}, TOUCH_LEAN = 0.17;      // 0.3은 위에서 보기에 너무 격했다
// 지나간 자리마다 (화면 위치, 찍힌 시각, 세기)와 쓸고 간 방향을 넘긴다. 잎은 그 방향으로 쏠렸다가 떨면서 제자리로 돌아온다
const TOUCH_GLSL = `
uniform vec4 uTouch[${TOUCH_N}]; uniform vec2 uTouchD[${TOUCH_N}]; uniform float uAspect;
vec3 touchPush(vec3 wp, float ph){
  vec4 c = projectionMatrix * viewMatrix * vec4(wp, 1.0); if (c.w <= 0.0) return vec3(0.0);
  vec2 q = c.xy / c.w; q.x *= uAspect; vec2 sum = vec2(0.0);
  for (int i = 0; i < ${TOUCH_N}; i++){
    float age = uTime - uTouch[i].z; if (age < 0.0 || age > 4.0) continue;
    float m = smoothstep(${TOUCH_R.toFixed(3)}, 0.0, distance(q, uTouch[i].xy)) * uTouch[i].w;
    sum += uTouchD[i] * m * (exp(-age * 5.0) * smoothstep(0.0, 0.08, age) * ${TOUCH_PUSH.toFixed(3)} + sin(age * 11.0 + ph) * exp(-age * ${TOUCH_FADE.toFixed(3)}) * ${TOUCH_RING.toFixed(3)});
  }
  sum = clamp(sum, -1.3, 1.3);
  return vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * sum.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * sum.y;
}
`;
const WIND_AMP = 1.0, WIND_SPEED = 1.0;   // 바람 세기와 빠르기 (1 = 기본)
let W = 1, H = 1, ASP = 1, shots = null;

/* 성장 셰이더: 정점마다 aGrow = (모일 자리 xyz, 태어나는 때 B). uGrow가 B를 지나면 그 정점이 제자리로 펴진다.
   kind 1 줄기: 단면 중심으로 오므렸다 펴지며 굵어짐 / 2 잔가지: 붙은 자리에서 뻗음 / 3 잎: 달린 자리에서 톡 돋음 */
const GROW_GLSL = `
  {
    float gB = aGrow.w, gR;
    #if GROW_KIND == 1
      gR = smoothstep(gB, gB + 0.12, uGrow) * mix(0.4, 1.0, smoothstep(gB, gB + 0.75, uGrow));
    #elif GROW_KIND == 2
      gR = smoothstep(gB, gB + 0.14, uGrow);
    #else
      float gQ = clamp((uGrow - gB) / 0.14, 0.0, 1.0) - 1.0;
      gR = 1.0 + 2.70158 * gQ * gQ * gQ + 1.70158 * gQ * gQ;
    #endif
    transformed = mix(aGrow.xyz, transformed, gR);
  }`;
/* 줄기와 가지의 결: 나무 파일의 줄기는 텍스처 없이 꼭짓점 색뿐이라 가까이 보면 색 띠가 번진 것처럼 뭉개져 보였다.
   파일은 그대로 두고 그릴 때 세 가지를 더한다. 선은 화면 픽셀 기준으로 굵기를 정해서 얼마나 가까이 보든 또렷하다
   ① 명암: 위 왼쪽에서 오는 빛. 꼬인 줄기의 골과 마루가 드러난다(법선은 불러올 때 계산한다)
   ② 가장자리 음영: 시선에서 돌아선 면을 어둡게 해서 가닥마다 윤곽이 선다
   ③ 나뭇결: 줄기 중심선에서 같은 거리에 있는 자리를 잇는 가는 선(등고선). 꼬인 가닥의 마루와 골을 따라 흐르므로 결이 줄기를 타고 돈다. 색의 밝기를 섞어 선이 조금씩 흔들리게 했다 */
const BARK = {light: 0.34, rim: 0.34, grain: 0.3, lines: 150};      // 명암의 폭, 가장자리 음영, 나뭇결 선의 진하기, 결의 촘촘함(중심선에서의 거리 1당 선의 수)
const BARK_GLSL = `
  { vec3 bN = normalize(vBkN), bV = normalize(cameraPosition - vBkW); if (dot(bN, bV) < 0.0) bN = -bN;
    float bL = dot(bN, normalize(vec3(-0.5, 0.72, 0.48))) * 0.5 + 0.5;
    float bR = pow(1.0 - max(dot(bN, bV), 0.0), 2.4);
    float bG = vBkH * ${BARK.lines.toFixed(1)} + dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 5.0, bW = fwidth(bG);
    float bLine = (1.0 - smoothstep(bW * 0.6, bW * 1.6, abs(fract(bG) - 0.5))) * (1.0 - smoothstep(0.22, 0.5, bW));
    diffuseColor.rgb *= (1.0 - ${BARK.light.toFixed(2)} * 0.62 + ${BARK.light.toFixed(2)} * bL) * (1.0 - ${BARK.rim.toFixed(2)} * bR) * (1.0 - ${BARK.grain.toFixed(2)} * bLine);
    diffuseColor.rgb += vec3(0.07, 0.06, 0.04) * smoothstep(0.78, 1.0, bL) * (1.0 - bR);      // 빛 받는 마루에 옅은 하이라이트
  }`;
/* 배경 나무의 디테일. 수가 많아서(640그루) 그리는 횟수와 텍스처는 그대로 두고, 한 번 그릴 때의 계산만 조금 더한다.
   줄기(bg = 1): 명암과 가장자리 음영, 세로로 흐르는 결, 밑동과 수관 밑의 그늘. 전에는 단색 기둥이었다
   잎(bg = 2): 수관의 위와 바깥은 밝고 속과 아래는 어둡게, 잎마다 밝기와 색조를 조금씩 다르게, 잎 가장자리는 짙게. 전에는 나무 한 그루가 한 가지 색이었다 */
const BG_TW = {n: 4, turn: 1.15};      // 배경 줄기의 가닥 수(정수), 높이 1당 꼬이는 바퀴 수. 모양(줄기 만들기)과 칠(BG_TRUNK_GLSL)이 같은 값을 쓴다
// vBgP = (둘레 0~1, 높이, 0). 가닥의 자리 bS는 둘레와 높이로 정해지고, 모양과 칠이 같은 식을 쓰므로 색 띠와 결이 가닥을 그대로 따라 돈다
const BG_TRUNK_GLSL = `
  { vec3 bN = normalize(vBkN), bV = normalize(cameraPosition - vBkW);
    float bL = dot(bN, normalize(vec3(-0.5, 0.72, 0.48))) * 0.5 + 0.5, bR = pow(1.0 - abs(dot(bN, bV)), 2.0), bY = vBgP.y;
    float bS = (vBgP.x + bY * ${BG_TW.turn.toFixed(3)}) * ${BG_TW.n.toFixed(1)}, bC = cos(bS * 6.2832) * 0.5 + 0.5;      // bC = 가닥의 마루 1, 골 0
    float bT = sin(bS * 3.1416 + bY * 8.0 + sin(bY * 13.0 + vBkW.x * 2.0) * 0.9) * 0.5 + 0.5;                            // 가닥을 타고 흐르는 색 띠
    diffuseColor.rgb *= mix(vec3(0.8, 0.74, 0.92), vec3(1.14, 1.02, 0.84), smoothstep(0.15, 0.85, bT));                // 보랏빛 그늘에서 따뜻한 빛으로(주인공 줄기의 색 흐름을 옅게 따랐다)
    diffuseColor.rgb *= mix(0.56, 1.06, smoothstep(0.0, 0.7, bC));                                                    // 골은 깊게 어둡다
    float bG = bS * 4.0 + sin(bY * 19.0) * 0.22, bW = fwidth(bG);
    float bLine = (1.0 - smoothstep(bW * 0.5, bW * 1.5, abs(fract(bG) - 0.5))) * (1.0 - smoothstep(0.2, 0.55, bW));
    diffuseColor.rgb *= (0.74 + 0.38 * bL) * (1.0 - 0.3 * bR) * (1.0 - 0.2 * bLine);
    diffuseColor.rgb += vec3(0.08, 0.07, 0.05) * smoothstep(0.75, 1.0, bL) * smoothstep(0.6, 1.0, bC) * (1.0 - bR);  // 빛 받는 마루의 하이라이트
    diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.09, bY)) * mix(1.0, 0.66, smoothstep(0.36, 0.66, bY));
  }`;
const BG_LEAF_GLSL = `
        diffuseColor.rgb *= mix(0.6, 1.14, smoothstep(0.0, 1.0, vLeaf.y * 0.65 + vLeaf.z * 0.35));
        diffuseColor.rgb *= 0.86 + 0.28 * vLeaf.x;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.05, 0.86), smoothstep(0.72, 1.0, vLeaf.x) * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.95, 1.1), (1.0 - smoothstep(0.0, 0.2, vLeaf.x)) * 0.5);
        diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.5, 0.85, sampledDiffuseColor.a));`;
function sway(mat, green, kind = 0, uGrow = null, uVis = uFade, bg = 0, uTone = null){
  mat.defines = {...(mat.defines || {}), BG_KIND: bg};
  if (kind) mat.defines = {...(mat.defines || {}), GROW_KIND: kind};
  mat.defines = {...(mat.defines || {}), WIND_KIND: kind, WIND_AMP: WIND_AMP.toFixed(3), WIND_SPEED: WIND_SPEED.toFixed(3)};
  mat.onBeforeCompile = sh => {
    if (kind){ sh.uniforms.uGrow = uGrow; sh.vertexShader = 'attribute vec4 aGrow; uniform float uGrow; varying float vGrowB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGrowB = aGrow.w;\n' + GROW_GLSL); }
    sh.uniforms.uTime = uTime; sh.uniforms.uHole = uHole; sh.uniforms.uHoleZ = uHoleZ;
    sh.uniforms.uVis = uVis; if (uTone) sh.uniforms.uTone = uTone;
    sh.fragmentShader = HOLE_GLSL + 'uniform float uVis;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  holeCut();\n  if (uVis < 0.999 && uVis <= holeNoise(gl_FragCoord.xy + 37.0)) discard;');   // 점점이 지우며 사라지고 나타난다 (흐린 겹에서는 부드러운 페이드로 보인다)
    // 아직 태어나지 않은 줄기·가지는 그리지 않는다 (가는 가지는 오므릴 고리가 없어서 잘라 내야 한다)
    if (kind === 1 || kind === 2) sh.fragmentShader = 'uniform float uGrow; varying float vGrowB;\n' + sh.fragmentShader.replace('holeCut();', 'holeCut();\n  if (uGrow < vGrowB) discard;');
    sh.uniforms.uTouch = uTouch; sh.uniforms.uTouchD = uTouchD; sh.uniforms.uAspect = uAspect; sh.uniforms.uMap = uMap;
    sh.vertexShader = 'uniform float uTime; uniform float uMap; varying float vHoleDepth; varying vec3 vBkN; varying vec3 vBkW; varying float vBkH;\n' + (bg === 1 ? 'varying vec3 vBgP;\n' : bg === 2 ? 'attribute vec3 aLeaf; varying vec3 vLeaf;\n' : '') + TOUCH_GLSL + sh.vertexShader.replace('#include <project_vertex>', `
      // 바람: ① 나무 전체가 바람 쪽으로 기울고 ② 가지가 따로 출렁이고 ③ 잎은 붙은 자리를 축으로 통째로 떤다. 돌풍이 숲을 가로질러 지나가며 세기를 바꾼다
      mat4 wM = modelMatrix;
      #ifdef USE_INSTANCING
        wM = modelMatrix * instanceMatrix;
      #endif
      vec4 wPos = wM * vec4( transformed, 1.0 );
      vec3 wBase = wM[3].xyz, wDir = vec3(0.944, 0.0, 0.330), wSide = vec3(-0.330, 0.0, 0.944);
      float wS = length(wM[1].xyz), wT = uTime * WIND_SPEED;
      float wA = dot(wBase, wDir) * 0.9 - wT * 0.55, wC = dot(wBase, wSide);
      float wG = 0.2;   // 돌풍은 뺐다: 잔잔하고 일정한 산들바람. 큰 움직임은 마우스가 만든다
      float wPh = wBase.x * 3.1 + wBase.z * 5.7;
      #if WIND_KIND == 3
        vec3 wPiv = (wM * vec4(aGrow.xyz, 1.0)).xyz, wRel = wPos.xyz - wPiv; float wLen = length(wRel), lPh0 = fract(sin(dot(aGrow.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 6.2832;
        if (wLen > 1e-5){
          float lPh = lPh0;
          wRel = normalize(wRel + wDir * wLen * wG * 0.30 * WIND_AMP) * wLen;                                 // 돌풍이 오면 바람 쪽으로 쏠린다
          float ang = (0.03 + 0.15 * wG) * WIND_AMP * (sin(wT * 5.3 + lPh) * 0.6 + sin(wT * 8.9 + lPh * 2.3) * 0.4);   // 잔떨림
          vec3 ax = normalize(wSide + 0.5 * vec3(sin(lPh * 3.0), sin(lPh * 5.0), cos(lPh * 3.0)));
          wRel = wRel * cos(ang) + cross(ax, wRel) * sin(ang) + ax * dot(ax, wRel) * (1.0 - cos(ang));
        }
        vec3 tOff = touchPush(wPiv, lPh0) * (1.0 - 0.45 * uMap);   // 위에서 본 숲에서는 잎 낱낱의 쏠림을 줄인다. 통째 쏠림과 겹쳐 너무 격했다
        if (wLen > 1e-5) wRel = normalize(wRel + tOff * wLen) * wLen;                                        // 마우스가 쓸고 간 쪽으로 잎이 통째로 쏠린다
        wPos.xyz = wPiv + wRel + tOff * 0.012 * wS; vec3 bP = wPiv;
      #else
        vec3 bP = wPos.xyz;
        #if WIND_KIND == 2
          wPos.xyz += touchPush(bP, 0.0) * 0.012 * wS * min(1.0, length(transformed - aGrow.xyz) / 0.15);   // 잔가지도 살짝 따라간다 (뿌리 쪽은 고정)
        #endif
      #endif
      #if WIND_KIND > 0
        { vec3 bL = (bP - wBase) / wS; float bPh = wPh + dot(bL, vec3(1.7, 2.3, 1.3)) * 1.2, bW = length(bL.xz) * (0.4 + wG) * wS * WIND_AMP;
          wPos.xyz += vec3(wDir.x * 0.5, 1.0, wDir.z * 0.5) * sin(wT * 1.7 + bPh) * 0.014 * bW + wDir * sin(wT * 2.6 + bPh * 1.7) * 0.007 * bW; }
      #endif
      { float wH = max((bP.y - wBase.y) / wS - 0.12, 0.0); wH *= wH * wS * WIND_AMP;
        wPos.xyz += wDir * (wG * 0.035 + sin(wT * 1.15 + wPh) * (0.006 + 0.008 * wG)) * wH + wSide * sin(wT * 0.8 + wPh * 1.3) * 0.004 * wH; }
      // 위에서 본 숲: 마우스가 쓸고 간 쪽으로 나무가 통째로 쏠렸다가 떨면서 돌아온다. 나무 한 그루는 수관 가운데 한 점으로 판정해서 같이 움직이고, 밑동은 제자리에 있고 위로 갈수록 크게 쏠린다
      if (uMap > 0.001){ float tH = clamp((wPos.y - wBase.y) / wS, 0.0, 1.5); wPos.xyz += touchPush(wBase + vec3(0.0, 0.8 * wS, 0.0), wPh) * (${TOUCH_LEAN.toFixed(3)} * wS * tH * uMap);
        #if WIND_KIND == 0
          wPos.xyz += touchPush(wPos.xyz, wPh + dot(wPos.xyz, vec3(9.1, 5.3, 7.7))) * (0.07 * wS * tH * uMap);   // 배경 나무는 잎이 한 덩어리라, 쓸린 자리의 잎이 따로 일렁이게 더한다(시즌 나무의 잎은 위에서 이미 낱낱이 쏠린다)
        #endif
      }
      #if WIND_KIND == 1 || WIND_KIND == 2
        vBkN = normalize(mat3(wM) * normal); vBkW = wPos.xyz; vBkH = length(position - aGrow.xyz);      // vBkH = 줄기 중심선에서 겉면까지의 거리(가지는 붙은 자리에서의 거리)
      #endif
      #if BG_KIND == 1
        vBkN = normalize(mat3(wM) * normal); vBkW = wPos.xyz; vBgP = vec3(uv.x, position.y, 0.0);
      #elif BG_KIND == 2
        vLeaf = aLeaf;
      #endif
      vec4 mvPosition = viewMatrix * wPos;
      vHoleDepth = -mvPosition.z;
      gl_Position = projectionMatrix * mvPosition;`);
    if (kind === 1 || kind === 2) sh.fragmentShader = 'varying vec3 vBkN; varying vec3 vBkW; varying float vBkH;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
` + BARK_GLSL);
    // 시즌 나무의 배색(TONE): 잎은 색상과 채도를 모두, 줄기와 가지는 채도만 조금 따라간다. 줄기 결(BARK_GLSL)보다 먼저 적용되게 color_fragment 바로 뒤에 넣는다
    if (uTone) sh.fragmentShader = TONE_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = ' + (kind === 3 ? 'toneGrade(diffuseColor.rgb, uTone.x, uTone.y)' : 'toneGrade(diffuseColor.rgb, 0.0, mix(1.0, uTone.y, 0.6)) / max(uTone.z, 0.001)') + ';');
    if (bg === 1) sh.fragmentShader = 'varying vec3 vBkN; varying vec3 vBkW; varying vec3 vBgP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n` + BG_TRUNK_GLSL);
    if (bg === 2) sh.fragmentShader = 'varying vec3 vLeaf;\n' + sh.fragmentShader;
    if (green) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        float lumG = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        sampledDiffuseColor.rgb = vec3(0.3 + lumG * 1.25);
        diffuseColor *= sampledDiffuseColor;` + (bg === 2 ? BG_LEAF_GLSL : '') + `
      #endif`);
  };
  mat.customProgramCacheKey = () => (green ? 'sway-hole-green' : 'sway-hole') + kind + '-' + bg + (uTone ? 't' : '');
}

/* ---------- 바닥: 부드러운 풀밭 (그림 리소스가 생기면 ground.material.map 만 바꾸면 된다) ----------
   처음에는 반투명 타원만 겹쳐 찍어서 나무에 비해 뭉툭한 얼룩으로 보였다. 뾰족한 잎을 빽빽하게 깔아 보니 이번에는 짙고, 비스듬히 보면 빗금처럼 읽혀 어색했다.
   그래서 처음의 밝고 부드러운 얼룩을 바탕으로 두고, 그 위에 눈에 덜 띄는 디테일만 얹는다(텍스처 한 장, 처음 한 번만 계산)
   ① 부드러운 얼룩: 처음의 타원 무늬. 색 차이를 줄이고 전체를 밝게 ② 둥근 잎: 작고 둥근 잎에 옅은 잎맥. 그림자는 넣지 않는다(바닥이 어두워진다)
   ③ 풀 포기와 밝은 잔 점: 옅게 ④ 마른 잎 조금: 시즌 나무의 흙빛을 옅게
   가장자리에 걸친 것은 반대편에도 그려서 이음매 없이 이어진다 */
function groundTexture(){
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const tile = (px, py, r, draw) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (px + ox > -r && px + ox < N + r && py + oy > -r && py + oy < N + r){ x.save(); x.translate(px + ox, py + oy); draw(); x.restore(); } };
  x.fillStyle = '#467a5a'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 1100; i++){ const px = rnd() * N, py = rnd() * N, a = rnd() * Math.PI, l = 20 + rnd() * 44, w = l * (0.35 + rnd() * 0.25), col = pick(['#4d8460', '#3f7155', '#568c62', '#3b6b52', '#5f9159', '#49805e', '#6d974f']), al = 0.4 + rnd() * 0.4;
    tile(px, py, l, () => { x.globalAlpha = al; x.fillStyle = col; x.beginPath(); x.ellipse(0, 0, l, w, a, 0, 7); x.fill(); }); }
  const leaf = (l, w) => { x.beginPath(); x.moveTo(-l, 0); x.bezierCurveTo(-l * 0.6, -w * 1.3, l * 0.5, -w * 1.2, l, 0); x.bezierCurveTo(l * 0.5, w * 1.2, -l * 0.6, w * 1.3, -l, 0); x.closePath(); };
  const leaves = (n, cols, lo, hi, a0, a1, vein) => { for (let i = 0; i < n; i++){ const px = rnd() * N, py = rnd() * N, rot = rnd() * Math.PI * 2, l = lo + rnd() * (hi - lo), w = l * (0.48 + rnd() * 0.2), col = pick(cols), al = a0 + rnd() * (a1 - a0);
    tile(px, py, l + 4, () => { x.rotate(rot); x.globalAlpha = al; x.fillStyle = col; leaf(l, w); x.fill();
      x.globalAlpha = al * 0.45; x.lineWidth = 1; x.strokeStyle = vein; x.beginPath(); x.moveTo(-l * 0.85, 0); x.lineTo(l * 0.85, 0); x.stroke(); }); } };
  leaves(260, ['#3c6e54', '#427658', '#3a6a50'], 9, 17, 0.35, 0.6, '#55896a');
  leaves(300, ['#5a9066', '#64985f', '#6a9c6c', '#74a058'], 8, 16, 0.4, 0.7, '#8bb886');
  x.lineCap = 'round';
  for (let i = 0; i < 420; i++){ const px = rnd() * N, py = rnd() * N, n = 3 + Math.floor(rnd() * 3), col = pick(['#74a86e', '#82b274', '#6a9e68']), al = 0.3 + rnd() * 0.3, h = 7 + rnd() * 8;
    tile(px, py, h + 6, () => { x.globalAlpha = al; x.strokeStyle = col; for (let k = 0; k < n; k++){ const a = -Math.PI / 2 + (k - (n - 1) / 2) * 0.45 + (rnd() - 0.5) * 0.2, hh = h * (0.7 + rnd() * 0.5); x.lineWidth = 1 + rnd() * 0.7;
        x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(Math.cos(a) * hh * 0.5, Math.sin(a) * hh * 0.6, Math.cos(a) * hh, Math.sin(a) * hh); x.stroke(); } }); }
  for (let i = 0; i < 1800; i++){ const px = rnd() * N, py = rnd() * N, r = 0.7 + rnd() * 1.4; x.globalAlpha = 0.18 + rnd() * 0.25; x.fillStyle = pick(['#86b47c', '#98c088', '#3d6f55', '#72a66e']); x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
  leaves(22, ['#b59a70', '#c2a67c', '#a98a68'], 7, 12, 0.35, 0.55, '#8a7354');
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); t.anisotropy = 8; return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map: groundTexture()}));
scene.add(ground);
// 선명한 발밑 땅: 가까이 본 나무 둘레만 선명한 겹에 한 번 더 그리고, 바깥으로 갈수록 투명하게 풀어 흐린 땅과 잇는다
const PATCH_IN = 0.55 * TREE_K, PATCH_OUT = 1.6 * TREE_K, uPatch = {value: new THREE.Vector4(0, 0, 0, 0)};   // 온전히 선명한 반경, 다 풀리는 반경 (나무 키 = 1), uPatch = 중심 x·z, 진하기
const patchMat = ground.material.clone(); patchMat.transparent = true; patchMat.depthWrite = false;
patchMat.onBeforeCompile = sh => { sh.uniforms.uPatch = uPatch;
  sh.vertexShader = 'varying vec2 vPatch;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPatch = position.xz;');
  sh.fragmentShader = 'uniform vec4 uPatch; varying vec2 vPatch;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n  diffuseColor.a *= uPatch.w * (1.0 - smoothstep(${PATCH_IN.toFixed(2)}, ${PATCH_OUT.toFixed(2)}, distance(vPatch, uPatch.xy)));`); };
const patch = new THREE.Mesh(ground.geometry, patchMat); patch.layers.set(1); patch.visible = false; patch.renderOrder = -1; scene.add(patch);

/* ---------- 나무 불러오기 ---------- */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const trees = []; let loaded = 0;
const v = new THREE.Vector3();
/* 나무 파일: 모델은 trees/이름.glb (meshopt 압축. 정점과 삼각형의 순서는 원본 그대로다), 잎 그림은 trees/이름.webp */
const bytes = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer(); });
// 모델 받기: gzip으로 누른 .glbz를 받아 브라우저의 DecompressionStream으로 푼다. 그 기능이 없는 브라우저이거나 푸는 데 실패하면 누르지 않은 .glb를 받는다.
// 서버가 알아서 풀어 보낸 경우(첫 두 바이트가 gzip 표시 1f 8b가 아님)에는 받은 그대로 쓴다
async function treeBytes(name){
  if (!MeshoptDecoder.supported){ const j = await fetch(treeFile(`${name}.json`)).then(r => r.json()), bin = atob(j.glb), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); return buf.buffer; }      // 압축하지 않은 원본
  if (typeof DecompressionStream === 'function') try {
    const b = await bytes(treeFile(`${name}.glbz`)), h = new Uint8Array(b, 0, 2);
    if (h[0] !== 0x1f || h[1] !== 0x8b) return b;
    return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch { /* 아래에서 .glb로 다시 받는다 */ }
  return bytes(treeFile(`${name}.glb`));
}
const texLoader = new THREE.TextureLoader();
async function loadTree(name){
  const [buf, tex] = await Promise.all([treeBytes(name), texLoader.loadAsync(leafFile(name))]);
  const g = await loader.parseAsync(buf, '');
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const lm = g.scene.getObjectByName('leaves').material; lm.map = tex; lm.alphaTest = 0.5; lm.side = THREE.DoubleSide; lm.needsUpdate = true;
  if (LEAF_BOOST[name]) densify(g.scene.getObjectByName('leaves'), LEAF_BOOST[name]);
  return g;
}
/* 잎 늘리기: 잎 카드마다 조금 옮기고 돌리고 키운 복사본을 더해 수관을 풍성하게 한다 (나무 파일은 그대로, 불러올 때 계산) */
const LEAF_BOOST = {'01-spring-shoots': {copies: 3, scale: 1.25, spread: 0.85, fill: 0.9, fillScale: 1.45}};   // 복사본 수(3이면 잎이 4배), 복사본 크기, 원래 자리에서 벗어나는 정도(잎 크기 = 1), 수관 속을 채우는 잎(원래 잎 수의 몇 배), 그 크기
function densify(mesh, o){
  const g = mesh.geometry, p = g.attributes.position, n = p.count, idx = g.index.array, par = new Int32Array(n).map((_, i) => i), find = a => { while (par[a] !== a){ par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3){ const a = find(idx[t]); par[find(idx[t + 1])] = a; par[find(idx[t + 2])] = a; }
  const cards = new Map(); for (let i = 0; i < n; i++){ const r = find(i); let c = cards.get(r); if (!c) cards.set(r, c = []); c.push(i); }
  const F = Math.round((o.fill || 0) * cards.size), list = [...cards.values()], cardN = list[0].length, uniform = list.every(c => c.length === cardN) && F > 0;
  const K = o.copies + 1, nAll = n * K + (uniform ? F * cardN : 0), P = new Float32Array(nAll * 3); for (let i = 0; i < n; i++){ P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); }
  let rs = 4711; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647, e = new THREE.Euler(), q = new THREE.Quaternion(), c0 = new THREE.Vector3(), w = new THREE.Vector3();
  for (const c of cards.values()){ c0.set(0, 0, 0); for (const i of c) c0.add(w.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); c0.multiplyScalar(1 / c.length);
    let size = 0; for (const i of c) size = Math.max(size, w.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).distanceTo(c0));
    for (let k = 1; k <= o.copies; k++){ q.setFromEuler(e.set((rnd() - 0.5) * 0.9, rnd() * 6.283, (rnd() - 0.5) * 0.9)); const ox = (rnd() - 0.5) * 2 * size * o.spread, oy = (rnd() - 0.35) * size * o.spread, oz = (rnd() - 0.5) * 2 * size * o.spread;
      for (const i of c){ w.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(c0).multiplyScalar(o.scale).applyQuaternion(q).add(c0); const j = (k * n + i) * 3; P[j] = w.x + ox; P[j + 1] = w.y + oy; P[j + 2] = w.z + oz; } } }
  // 수관 속과 윗면 채우기: 잎이 차지하는 범위(타원체) 안에, 위쪽에 더 많이, 기존 잎을 골라 눕힌 채로 흩어 놓는다. 위에서 봐도 가지가 비치지 않는다
  const src = [];
  if (uniform){ const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++){ mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]); }
    const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2, rx = (mx[0] - mn[0]) / 2, ry = (mx[1] - mn[1]) / 2, rz = (mx[2] - mn[2]) / 2;
    for (let f = 0; f < F; f++){ const c = list[Math.floor(rnd() * list.length)]; src.push(c); c0.set(0, 0, 0); for (const i of c) c0.add(w.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); c0.multiplyScalar(1 / c.length);
      const az = rnd() * 6.283, el = Math.asin(-0.25 + 1.25 * Math.sqrt(rnd())), rr = 0.5 + 0.42 * Math.sqrt(rnd());
      const tx = cx + Math.cos(az) * Math.cos(el) * rx * rr, ty = cy + Math.sin(el) * ry * rr, tz = cz + Math.sin(az) * Math.cos(el) * rz * rr;
      q.setFromEuler(e.set((rnd() - 0.5) * 1.6, rnd() * 6.283, (rnd() - 0.5) * 1.6));
      c.forEach((i, k) => { w.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(c0).multiplyScalar(o.fillScale || 1.3).applyQuaternion(q); const j = (n * K + f * cardN + k) * 3; P[j] = w.x + tx; P[j + 1] = w.y + ty; P[j + 2] = w.z + tz; }); } }
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(P, 3));
  for (const name in g.attributes){ if (name === 'position') continue; const a = g.attributes[name], sz = a.itemSize, arr = new a.array.constructor(nAll * sz), at = i => a.isInterleavedBufferAttribute ? i * a.data.stride + a.offset : i * sz;
    for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) for (let d = 0; d < sz; d++) arr[(k * n + i) * sz + d] = a.array[(a.isInterleavedBufferAttribute ? i * a.data.stride + a.offset : i * sz) + d];
    src.forEach((c, f) => c.forEach((i, k) => { for (let d = 0; d < sz; d++) arr[(n * K + f * cardN + k) * sz + d] = a.array[at(i) + d]; }));
    ng.setAttribute(name, new THREE.BufferAttribute(arr, sz, a.normalized)); }
  const tris = new Map(); if (uniform) for (let t = 0; t < idx.length; t += 3){ const r = find(idx[t]); let a = tris.get(r); if (!a) tris.set(r, a = []); a.push(idx[t], idx[t + 1], idx[t + 2]); }
  const extra = []; src.forEach((c, f) => { const pos = new Map(c.map((i, k) => [i, n * K + f * cardN + k])); for (const i of tris.get(find(c[0]))) extra.push(pos.get(i)); });
  const I = new Uint32Array(idx.length * K + extra.length); for (let k = 0; k < K; k++) for (let t = 0; t < idx.length; t++) I[k * idx.length + t] = idx[t] + k * n; I.set(extra, idx.length * K);
  ng.setIndex(new THREE.BufferAttribute(I, 1)); mesh.geometry = ng;
}
/* ---------- 성장 데이터 굽기: 나무 파일은 그대로 두고, 불러올 때 정점마다 "언제, 어디서 자라나는가"를 계산한다 ---------- */
const meshOf = (tree, name) => { const o = tree.getObjectByName(name); if (!o) return null; if (o.isMesh) return o; let m = null; o.traverse(c => { if (!m && c.isMesh) m = c; }); return m; };
function meshData(mesh){                                   // 월드 좌표 + 같은 자리의 정점 합치기
  const p = mesh.geometry.attributes.position, n = p.count, P = new Float32Array(n * 3), id = new Int32Array(n), key = new Map(), MP = [];
  for (let i = 0; i < n; i++){ v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
    // 같은 자리인지 가리는 열쇠. 글자를 이어 붙이면 정점 수만큼 문자열을 만들어야 해서 수 하나로 묶는다(세 값이 ±65535 안일 때. 벗어나면 예전처럼 글자로)
    const ka = Math.round(v.x * 1500), kb = Math.round(v.y * 1500), kc = Math.round(v.z * 1500);
    const k = ka > -65536 && ka < 65536 && kb > -65536 && kb < 65536 && kc > -65536 && kc < 65536 ? (ka + 65536) + (kb + 65536) * 131072 + (kc + 65536) * 17179869184 : ka + ',' + kb + ',' + kc; let j = key.get(k); if (j === undefined){ j = MP.length / 3; key.set(k, j); MP.push(v.x, v.y, v.z); } id[i] = j; }
  return {P, n, id, MP, m: MP.length / 3, idx: mesh.geometry.index.array, inv: mesh.matrixWorld.clone().invert()};
}
function components(d){                                    // 이어진 덩어리 찾기 (잔가지 하나, 잎 한 장)
  const par = new Int32Array(d.m).map((_, i) => i), find = a => { while (par[a] !== a){ par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < d.idx.length; t += 3){ const a = find(d.id[d.idx[t]]), b = find(d.id[d.idx[t + 1]]), c = find(d.id[d.idx[t + 2]]); par[b] = a; par[find(c)] = a; }
  const groups = new Map(); for (let i = 0; i < d.n; i++){ const r = find(d.id[i]); let g = groups.get(r); if (!g) groups.set(r, g = []); g.push(i); }
  return [...groups.values()];
}
class WoodGrid {                                           // 가장 가까운 줄기·가지 정점 찾기
  constructor(){ this.c = 0.1; this.map = new Map(); this.pts = []; }
  key(i, j, k){ return (i + 512) + (j + 512) * 1024 + (k + 512) * 1048576; }
  add(x, y, z, B){ const i = this.pts.length / 4; this.pts.push(x, y, z, B); const k = this.key(Math.floor(x / this.c), Math.floor(y / this.c), Math.floor(z / this.c)); let a = this.map.get(k); if (!a) this.map.set(k, a = []); a.push(i); }
  near(x, y, z){ const c = this.c, cx = Math.floor(x / c), cy = Math.floor(y / c), cz = Math.floor(z / c), pts = this.pts; let best = -1, bd = Infinity;
    for (let r = 1; r <= 3 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++){ const a = this.map.get(this.key(cx + i, cy + j, cz + k)); if (!a) continue;
      for (const q of a){ const dx = pts[q * 4] - x, dy = pts[q * 4 + 1] - y, dz = pts[q * 4 + 2] - z, dd = dx * dx + dy * dy + dz * dz; if (dd < bd){ bd = dd; best = q; } } }
    if (best < 0) for (let q = 0; q < pts.length / 4; q++){ const dx = pts[q * 4] - x, dy = pts[q * 4 + 1] - y, dz = pts[q * 4 + 2] - z, dd = dx * dx + dy * dy + dz * dz; if (dd < bd){ bd = dd; best = q; } }
    return {x: pts[best * 4], y: pts[best * 4 + 1], z: pts[best * 4 + 2], B: pts[best * 4 + 3], d: Math.sqrt(bd)}; }
}
function writeGrow(mesh, d, fn){ const arr = new Float32Array(d.n * 4); for (let i = 0; i < d.n; i++){ const o = fn(i); v.set(o[0], o[1], o[2]).applyMatrix4(d.inv); arr[i * 4] = v.x; arr[i * 4 + 1] = v.y; arr[i * 4 + 2] = v.z; arr[i * 4 + 3] = o[3]; }
  mesh.geometry.setAttribute('aGrow', new THREE.BufferAttribute(arr, 4)); }
function prepGrowth(tree, seed){
  tree.updateMatrixWorld(true); const trunk = meshOf(tree, 'trunk'), twigs = meshOf(tree, 'twigs'), leaves = meshOf(tree, 'leaves'), wood = new WoodGrid();
  let rs = seed * 7919 + 13; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  { // 줄기: 뿌리에서 표면을 따라 퍼지는 거리(다익스트라) = 자라는 순서. 같은 거리대의 고리마다 중심을 구해, 아직 안 자란 부분은 그 중심선으로 오므린다
    const d = meshData(trunk), m = d.m, MP = d.MP, adj = Array.from({length: m}, () => []);
    for (let t = 0; t < d.idx.length; t += 3){ const a = d.id[d.idx[t]], b = d.id[d.idx[t + 1]], c = d.id[d.idx[t + 2]]; adj[a].push(b, c); adj[b].push(a, c); adj[c].push(a, b); }
    let minY = Infinity, maxY = -Infinity; for (let i = 0; i < m; i++){ const y = MP[i * 3 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const dist = new Float64Array(m).fill(Infinity), heap = [], push = (k, i) => { heap.push([k, i]); let c = heap.length - 1; while (c > 0){ const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } },
      pop = () => { const top = heap[0], last = heap.pop(); if (heap.length){ heap[0] = last; let p = 0; for (;;){ let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top; };
    for (let i = 0; i < m; i++) if (MP[i * 3 + 1] < minY + 0.03){ dist[i] = 0; push(0, i); }
    while (heap.length){ const [k, i] = pop(); if (k > dist[i]) continue; for (const j of adj[i]){ const nd = k + Math.hypot(MP[i * 3] - MP[j * 3], MP[i * 3 + 1] - MP[j * 3 + 1], MP[i * 3 + 2] - MP[j * 3 + 2]); if (nd < dist[j]){ dist[j] = nd; push(nd, j); } } }
    let maxD = 0; for (let i = 0; i < m; i++) if (dist[i] < Infinity && dist[i] > maxD) maxD = dist[i];
    for (let i = 0; i < m; i++) if (dist[i] === Infinity) dist[i] = (MP[i * 3 + 1] - minY) / (maxY - minY) * maxD;      // 떨어져 있는 조각은 높이로 대신
    const NB = 22, bin = i => Math.min(NB - 1, Math.floor(dist[i] / maxD * NB)), par = new Int32Array(m).map((_, i) => i), find = a => { while (par[a] !== a){ par[a] = par[par[a]]; a = par[a]; } return a; };
    { // 같은 거리대에서 서로 가까운 정점끼리 한 고리로 묶는다 (메시 변만 따라가면 고리가 끊겨 중심이 표면에 남는다)
      const R = 0.085, cell = new Map(), ck = (x, y, z) => (Math.floor(x / R) + 512) + (Math.floor(y / R) + 512) * 1024 + (Math.floor(z / R) + 512) * 1048576;
      // 이웃 칸의 정점 쌍을 수십만 번 견주는 자리라 불러올 때 가장 오래 걸렸다. 칸을 거리대별로 나눠 같은 거리대의 정점만 꺼내고, 거리는 제곱끼리 견준다(묶이는 결과는 같다)
      const bins = new Int32Array(m); for (let i = 0; i < m; i++) bins[i] = bin(i); const RR = R * R;
      for (let i = 0; i < m; i++){ const k = ck(MP[i * 3], MP[i * 3 + 1], MP[i * 3 + 2]) * 32 + bins[i]; let a = cell.get(k); if (!a) cell.set(k, a = []); a.push(i); }
      for (let i = 0; i < m; i++){ const x = MP[i * 3], y = MP[i * 3 + 1], z = MP[i * 3 + 2], bi = bins[i];
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++){ const a = cell.get(ck(x + dx * R, y + dy * R, z + dz * R) * 32 + bi); if (!a) continue;
          for (let q = 0; q < a.length; q++){ const j = a[q]; if (j <= i) continue; const ex = MP[j * 3] - x, ey = MP[j * 3 + 1] - y, ez = MP[j * 3 + 2] - z; if (ex * ex + ey * ey + ez * ez < RR) par[find(j)] = find(i); } } } }
    const sum = new Map(); for (let i = 0; i < m; i++){ const r = find(i); let q = sum.get(r); if (!q) sum.set(r, q = [0, 0, 0, 0]); q[0] += MP[i * 3]; q[1] += MP[i * 3 + 1]; q[2] += MP[i * 3 + 2]; q[3]++; }
    let C = new Float32Array(m * 3); for (let i = 0; i < m; i++){ const q = sum.get(find(i)); C[i * 3] = q[0] / q[3]; C[i * 3 + 1] = q[1] / q[3]; C[i * 3 + 2] = q[2] / q[3]; }
    for (let it = 0; it < 5; it++){ const N = new Float32Array(m * 3); for (let i = 0; i < m; i++){ let x = 0, y = 0, z = 0; const a = adj[i]; for (const j of a){ x += C[j * 3]; y += C[j * 3 + 1]; z += C[j * 3 + 2]; } const k = a.length || 1; N[i * 3] = (C[i * 3] + (a.length ? x / k : C[i * 3])) / 2; N[i * 3 + 1] = (C[i * 3 + 1] + (a.length ? y / k : C[i * 3 + 1])) / 2; N[i * 3 + 2] = (C[i * 3 + 2] + (a.length ? z / k : C[i * 3 + 2])) / 2; } C = N; }
    const B = i => 0.55 * dist[i] / maxD;
    writeGrow(trunk, d, i => { const j = d.id[i]; return [C[j * 3], C[j * 3 + 1], C[j * 3 + 2], B(j)]; });
    for (let i = 0; i < m; i++) wood.add(MP[i * 3], MP[i * 3 + 1], MP[i * 3 + 2], B(i));
  }
  if (twigs){ // 잔가지: 덩어리마다 줄기에 가장 가까운 점이 붙은 자리. 줄기가 그 자리에 닿은 뒤 거기서부터 뻗는다
    const d = meshData(twigs), out = new Float32Array(d.n * 4), add = [];
    for (const g of components(d)){ let root = null, rd = Infinity; for (const i of g){ const q = wood.near(d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2]); if (q.d < rd){ rd = q.d; root = {x: d.P[i * 3], y: d.P[i * 3 + 1], z: d.P[i * 3 + 2], B: q.B}; } }
      let mx = 1e-6; for (const i of g) mx = Math.max(mx, Math.hypot(d.P[i * 3] - root.x, d.P[i * 3 + 1] - root.y, d.P[i * 3 + 2] - root.z));
      for (const i of g){ const b = root.B + 0.02 + 0.1 * Math.hypot(d.P[i * 3] - root.x, d.P[i * 3 + 1] - root.y, d.P[i * 3 + 2] - root.z) / mx; out.set([root.x, root.y, root.z, b], i * 4); add.push(d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2], b); } }
    writeGrow(twigs, d, i => out.subarray(i * 4, i * 4 + 4)); for (let i = 0; i < add.length; i += 4) wood.add(add[i], add[i + 1], add[i + 2], add[i + 3]);
  }
  { // 잎: 한 장마다 가장 가까운 가지 쪽 꼭짓점이 달린 자리. 그 가지가 자란 뒤에 돋는다
    const d = meshData(leaves), out = new Float32Array(d.n * 4);
    tree.userData.leafP = d.P;
    { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < d.n; i++) for (let k = 0; k < 3; k++){ const q = d.P[i * 3 + k]; if (q < mn[k]) mn[k] = q; if (q > mx[k]) mx[k] = q; }
      tree.userData.canopy = {c: new THREE.Vector3((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2), r: new THREE.Vector3((mx[0] - mn[0]) / 2, (mx[1] - mn[1]) / 2, (mx[2] - mn[2]) / 2)}; }      // 수관의 중심과 크기 (열매 자리)
    for (const g of components(d)){ let cx = 0, cy = 0, cz = 0; for (const i of g){ cx += d.P[i * 3]; cy += d.P[i * 3 + 1]; cz += d.P[i * 3 + 2]; } cx /= g.length; cy /= g.length; cz /= g.length;
      const q = wood.near(cx, cy, cz); let pv = g[0], pd = Infinity; for (const i of g){ const dd = Math.hypot(d.P[i * 3] - q.x, d.P[i * 3 + 1] - q.y, d.P[i * 3 + 2] - q.z); if (dd < pd){ pd = dd; pv = i; } }
      const b = 0.3 + 0.65 * Math.min(1, (q.B + 0.06 + rnd() * 0.1) / 0.8); for (const i of g) out.set([d.P[pv * 3], d.P[pv * 3 + 1], d.P[pv * 3 + 2], b], i * 4); }
    writeGrow(leaves, d, i => out.subarray(i * 4, i * 4 + 4));
  }
  return {trunk, twigs, leaves};
}
await Promise.all(S.map((s, i) => loadTree(s.f).then(g => {
  const t = g.scene, uG = {value: 2}, uV = {value: 1}, uTn = {value: new THREE.Vector3(TONE[i][0] * Math.PI / 180, TONE[i][1], TONE[i][2])}, parts = prepGrowth(t, i + 1); t.userData.uGrow = uG; t.userData.uVis = uV; t.userData.uTone = uTn;
  t.traverse(o => { if (o.isMesh){ if ((o === parts.trunk || o === parts.twigs) && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();      // 줄기 결의 명암에 쓴다(BARK_GLSL)
    sway(o.material, false, o === parts.trunk ? 1 : o === parts.twigs ? 2 : o === parts.leaves ? 3 : 0, uG, uV, 0, uTn); o.frustumCulled = false; } });
  trees[i] = t; document.getElementById('lp').textContent = `${++loaded}/10`;
})));

/* 배경 숲: 시즌 나무의 잎을 초록으로 바꿔 인스턴싱. 줄기는 단순한 기둥 */
function bakeLeaves(tree){
  tree.updateMatrixWorld(true); const m = tree.getObjectByName('leaves'), g0 = m.geometry, p = g0.attributes.position, uv = g0.attributes.uv;
  const P = new Float32Array(p.count * 3), U = new Float32Array(p.count * 2), v2 = new THREE.Vector2();
  for (let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], i * 3); v2.fromBufferAttribute(uv, i); U.set([v2.x, v2.y], i * 2); }
  // 배경 나무는 수가 많으니 잎을 한 장 걸러 한 장만 쓰고, 남긴 잎을 1.3배로 키워 풍성함을 유지한다 (그릴 삼각형이 절반)
  const d = meshData(m), card = new Int32Array(p.count); components(d).forEach((c, ci) => { let cx = 0, cy = 0, cz = 0; for (const i of c){ card[i] = ci; cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2]; } cx /= c.length; cy /= c.length; cz /= c.length;
    for (const i of c){ P[i * 3] = cx + (P[i * 3] - cx) * 1.3; P[i * 3 + 1] = cy + (P[i * 3 + 1] - cy) * 1.3; P[i * 3 + 2] = cz + (P[i * 3 + 2] - cz) * 1.3; } });
  const src = g0.index.array, idx = []; for (let t = 0; t < src.length; t += 3) if (card[src[t]] % 2 === 0) idx.push(src[t], src[t + 1], src[t + 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(idx);
  // aLeaf = (잎마다 다른 값 0~1, 수관 안에서의 높이 0~1, 수관 가운데 축에서 바깥으로 0~1). 잎의 명암과 색조에 쓴다(BG_LEAF_GLSL)
  { const L = new Float32Array(p.count * 3); let y0 = 1e9, y1 = -1e9, ax = 0, az = 0, rm = 1e-6; for (let i = 0; i < p.count; i++){ const y = P[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; ax += P[i * 3]; az += P[i * 3 + 2]; } ax /= p.count; az /= p.count;
    for (let i = 0; i < p.count; i++) rm = Math.max(rm, Math.hypot(P[i * 3] - ax, P[i * 3 + 2] - az));
    for (let i = 0; i < p.count; i++){ const h = Math.sin(card[i] * 12.9898 + 4.1) * 43758.5453; L[i * 3] = h - Math.floor(h); L[i * 3 + 1] = (P[i * 3 + 1] - y0) / (y1 - y0 || 1); L[i * 3 + 2] = Math.hypot(P[i * 3] - ax, P[i * 3 + 2] - az) / rm; }
    g.setAttribute('aLeaf', new THREE.BufferAttribute(L, 3)); }
  const mat = new THREE.MeshBasicMaterial({map: m.material.map, alphaTest: 0.5, side: THREE.DoubleSide}); sway(mat, true, 0, null, uFade, 2);
  return {g, mat};
}
const mobile = Math.min(innerWidth, innerHeight) < 600;
const FILL_N = mobile ? 300 : 640;      // 빼곡한 숲
{
  const kinds = [3, 1, 4, 0].map(i => bakeLeaves(trees[i]));   // 가을 나무가 시즌 1 자리로 옮겨 가서 번호만 바꿨다 (배경 숲 모습은 그대로)
  // 배경 나뭇잎 색: 바닥(밝은 풀빛)보다 한 단계 깊고 차분한 청록 계열로 모았다. 전에는 바닥과 같은 밝기의 초록이 섞여 위에서 보면 바닥과 구분이 안 됐고, 노란 연두 두 색은 시즌 나무만큼 튀었다.
  // 앞쪽 색일수록 자주 뽑힌다. 끝의 둘은 드물게 섞이는 변주(가라앉힌 올리브와 이끼색)다
  const greens = ['#285a4e','#2f6657','#234f48','#357060','#2b5f58','#486f4c','#5a7a4a'];
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const spots = [[-0.95, 6.95, 2.3], [1.35, 5.6, 1.7], [-1.9, 4.6, 1.5], [1.9, 3.7, 1.25], [-1.75, 2.75, 1.1]];   // 입구에서 지나치는 앞쪽 나무
  let guard = 0;
  while (spots.length < FILL_N && guard++ < 60000){
    const a = rnd() * Math.PI * 2, r = 1.95 + Math.pow(rnd(), 1.35) * 10.5, x = CEN.x + Math.cos(a) * r, z = CEN.z + Math.sin(a) * r, sc = 0.95 + rnd() * 0.75;
    if (Math.abs(x) < 0.85 && z > 1.2) continue;                                   // 걸어 들어가는 길은 비워 둔다
    if (POS.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.8)) continue;
    if (spots.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.44 * (p[2] + sc) * 0.5 + 0.1)) continue;
    spots.push([x, z, sc]);
  }
  const per = kinds.map(() => []); spots.forEach((p, i) => per[i < 5 ? 0 : Math.floor(rnd() * kinds.length)].push(p));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  kinds.forEach((k, ki) => { const im = new THREE.InstancedMesh(k.g, k.mat, per[ki].length); im.frustumCulled = false;
    per[ki].forEach((p, i) => { q.setFromEuler(e.set(0, rnd() * 6.28, 0)); M.compose(v.set(p[0], 0, p[1]), q, new THREE.Vector3(p[2], p[2] * (0.92 + rnd() * 0.2), p[2])); im.setMatrixAt(i, M);
      col.set(greens[Math.floor(Math.pow(rnd(), 1.5) * greens.length)]).multiplyScalar(0.92 + rnd() * 0.16); im.setColorAt(i, col); });
    scene.add(im); forest.push(im); });
  // 줄기 모양: 주인공 나무처럼 몇 가닥이 꼬이며 올라간다. 밑동에서는 가닥이 뿌리처럼 벌어져 땅을 짚고, 몸통은 살짝 굽는다.
  // 둘레 24칸, 높이 12칸(한 그루에 삼각형 576개). 밑동의 굴곡이 살도록 높이 칸은 아래쪽에 몰았다
  const tg = new THREE.CylinderGeometry(0.03, 0.06, 0.66, 24, 12, true); tg.translate(0, 0.33, 0);
  { const tp = tg.attributes.position, tu = tg.attributes.uv; for (let i = 0; i < tp.count; i++){ const u = tu.getX(i), y = 0.66 * Math.pow(Math.min(1, Math.max(0, tp.getY(i) / 0.66)), 1.6), a = u * Math.PI * 2, r0 = 0.06 - 0.03 * y / 0.66;
      const flare = Math.exp(-y / 0.06), lobe = Math.cos((u + y * BG_TW.turn) * BG_TW.n * Math.PI * 2), r = r0 * (1 + 0.85 * flare) * (1 + (0.2 + 0.5 * flare) * lobe) * (1 + 0.06 * Math.sin(a * 3 + y * 9)), w = 1 - flare;
      tp.setXYZ(i, Math.sin(a) * r + 0.016 * Math.sin(y * 6.5) * w, y, Math.cos(a) * r + 0.012 * Math.sin(y * 4.3 + 1.2) * w); } }
  tg.computeVertexNormals();
  const tm = new THREE.MeshBasicMaterial({color: '#fff'}); sway(tm, false, 0, null, uFade, 1);
  const trunks = new THREE.InstancedMesh(tg, tm, spots.length); trunks.frustumCulled = false;
  // 그루마다 돌려 놓아 굽은 방향과 골이 서로 다르다
  spots.forEach((p, i) => { M.compose(v.set(p[0], 0, p[1]), q.setFromEuler(e.set(0, i * 2.399, 0)), new THREE.Vector3(p[2], p[2], p[2])); trunks.setMatrixAt(i, M); trunks.setColorAt(i, col.set(['#a98c7b','#9a8172','#b59a86'][i % 3])); });
  scene.add(trunks); forest.push(trunks);
}
/* 씨앗: 나무가 설 자리에 놓인 작은 씨와 빛. 싹이 트면 사라진다 */
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const seedGeo = new THREE.SphereGeometry(0.03, 14, 10).scale(0.85, 0.7, 1.25);
const seeds = S.map((s, i) => { const col = new THREE.Color(s.c), grp = new THREE.Group();
  const seed = new THREE.Mesh(seedGeo, new THREE.MeshBasicMaterial({color: col.clone().lerp(new THREE.Color('#6b4a2e'), 0.55), fog: false})); seed.position.y = 0.022; seed.rotation.y = i * 2.1;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, color: col.clone().lerp(new THREE.Color('#fff7d6'), 0.45), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, transparent: true})); glow.position.y = 0.06; glow.scale.setScalar(0.34);
  grp.add(seed, glow); grp.position.set(POS[i][0], 0, POS[i][1]); grp.userData = {seed, glow}; scene.add(grp); return grp; });
/* 시즌 나무 세우기 + 책 자리
   v15에는 책만 있다. 책마다 수관에 보이지 않는 받침(자리)을 하나 두고, treeBooks가 그 자리에 책을 단다.
   받침의 크기(scale)와 보이기(userData.vis)는 frame()이 스크롤에 맞춰 정한다 */
const BOOK_R = 0.08, seatGeo = new THREE.SphereGeometry(0.01, 4, 3), seatMat = new THREE.MeshBasicMaterial({visible: false});
/* 책이 잎에 가려지지 않게 하는 두 가지 (처음에는 잎 사이에 묻히게 했는데, 잎이 표지를 뚫고 나와 책이 찢긴 것처럼 보였다)
   (1) 수관 표면에 놓기: 책 방향에서 가장 바깥 잎을 찾고, 거기서 BOOK_SINK 만큼만 안에 놓는다 (나무마다 실제 잎 모양을 따른다).
       바깥으로 띄우면 책이 수관에서 떨어져 보이고 맨 위의 책이 시즌 제목에 닿는다. 잎에 가려지지 않는 것은 (2)가 맡는다
   (2) 깊이 여유: 그릴 때 깊이만 카메라 쪽으로 BOOK_BIAS 만큼 당긴다. 책 둘레로 늘어진 잎도 표지를 덮지 못한다.
       수관의 두께보다는 작아서, 나무를 돌려 책이 뒤로 가면 수관 전체에는 가려진다 */
const BOOK_SINK = 0.03, BOOK_BIAS = 0.22, uFruitBias = {value: BOOK_BIAS};
const BIAS_GLSL = '\n  { vec4 fb = projectionMatrix * (mvPosition + vec4(0.0, 0.0, uFruitBias, 0.0)); gl_Position.z = fb.z / fb.w * gl_Position.w; }\n';
function depthBias(mat){ mat.onBeforeCompile = sh => { sh.uniforms.uFruitBias = uFruitBias;
    sh.vertexShader = 'uniform float uFruitBias;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + BIAS_GLSL); };
  mat.customProgramCacheKey = () => 'book-bias'; return mat; }
function onSurface(tree, dirLocal, R){             // 책 방향의 좁은 기둥 안에 든 잎 정점 가운데 가장 먼 것 = 그 방향의 수관 표면
  const cn = tree.userData.canopy, P = tree.userData.leafP, base = dirLocal.clone().normalize(), bx = base.x, by = base.y, bz = base.z, rr = (R + 0.03) * (R + 0.03); let far = 0;
  for (let i = 0; i < P.length; i += 3){ const x = P[i] - cn.c.x, y = P[i + 1] - cn.c.y, z = P[i + 2] - cn.c.z, al = x * bx + y * by + z * bz; if (al <= far) continue;
    const px = x - al * bx, py = y - al * by, pz = z - al * bz; if (px * px + py * py + pz * pz < rr) far = al; }
  if (!far) far = 1 / Math.sqrt((bx / cn.r.x) ** 2 + (by / cn.r.y) ** 2 + (bz / cn.r.z) ** 2);       // 잎이 안 걸리면 수관 크기로 어림
  return cn.c.clone().addScaledVector(base, far - BOOK_SINK);
}
function makeSeat(tree, item, pos){
  const f = new THREE.Mesh(seatGeo, seatMat); f.position.copy(pos); f.scale.setScalar(0.001); f.userData = {item, home: pos.clone(), vis: 0, R: BOOK_R};
  f.layers.set(tree.userData.layer || 0); tree.add(f); tree.userData.fruits.push(f); tree.userData.byId[item.id] = f; return f;
}
const camDir = i => { const d = new THREE.Vector3(POS[i][0], 0, POS[i][1]).sub(CEN).setY(0).normalize().add(new THREE.Vector3(0, 0, 0.75)); d.z = Math.max(d.z, 0.5); return d.normalize(); };
/* 책: 목록 한 곳(lib)에서 나무에 놓인 책, 격자, 펼친 책이 같은 책과 표지를 받는다 */
const lib = createLibrary(SHELVES, i => ({c: S[i].c, axis: AX[S[i].ax[0]].c}), isbn => `${COVER_DIR}${isbn}.webp`, {markPlanned: true});      // 아직 열리지 않은 모임의 책은 표지를 옅게 하고 '예정' 띠를 두른다
const bookView = createBookView({dialog: document.getElementById('book'), library: lib, reduce, onOpen: () => grid.setPaused(true), onClose: () => grid.setPaused(false), onTurn: book => treeBooks.swap(book)});
const treeBooks = createTreeBooks({cam, treeScale: TREE_K, reduce, library: lib, material: m => depthBias(m), openSize: () => bookView.closedSize(), onArrive: b => bookView.open(b.book, treeBooks.source(b))});
/* 책 자리: 보는 쪽 수관에 고르게 벌려 놓는다. [보는 방향에서 벗어난 방위, 높이] (rad). 권수마다 따로 잡은 자리 */
const SLOTS = {
  4: [[-0.84, 0.22], [-0.28, 0.72], [0.3, 0.1], [0.86, 0.58]],
  5: [[-0.96, 0.5], [-0.5, -0.06], [0, 0.78], [0.5, 0], [0.96, 0.5]],
};
const slotsFor = n => SLOTS[n] || Array.from({length: n}, (_, k) => [n > 1 ? -0.96 + 1.92 * k / (n - 1) : 0, k % 2 ? 0.02 : 0.66]);
trees.forEach((t, i) => {
  t.position.set(POS[i][0], 0, POS[i][1]); t.scale.setScalar(TREE_K); t.rotation.y = t.userData.rot0 = i * 1.3; t.userData.fruits = []; t.userData.byId = {}; t.userData.layer = 0;      // rot0 = 책이 모두 보이는 처음 방향. 돌린 뒤 여기로 돌아온다
  const cn = t.userData.canopy, d = camDir(i), th = t.rotation.y, a0 = Math.atan2(d.x * Math.sin(th) + d.z * Math.cos(th), d.x * Math.cos(th) - d.z * Math.sin(th));   // 카메라를 향한 쪽에 놓는다
  t.userData.onCanopy = (az, el, k = 0.92) => new THREE.Vector3(cn.c.x + Math.cos(az) * Math.cos(el) * cn.r.x * k, cn.c.y + Math.sin(el) * cn.r.y * k * 0.9, cn.c.z + Math.sin(az) * Math.cos(el) * cn.r.z * k);
  const books = lib.shelf(i), slots = slotsFor(books.length);      // 그 시즌에 읽은 책 전부
  books.forEach((b, k) => { const [az, el] = slots[k];
    const f = makeSeat(t, {id: 'b' + k, type: 'book', k, th: 0.06 + k * 0.09, book: b}, onSurface(t, t.userData.onCanopy(a0 - az, el).sub(cn.c), BOOK_R));      // 방위가 커질수록 화면 왼쪽이라 부호를 뒤집는다: 목록 순서대로 왼쪽에서 오른쪽
    treeBooks.attach(t, f, b, az, el, k, books.length); });
  scene.add(t);
});

/* ---------- 카메라 샷: 영상 B(입구→전진→상승→위에서 본 숲), 영상 A(선택→하강→나무 전신) ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* 시즌 화면의 구도 맞추기: 나무 꼭대기의 책이 위쪽의 시즌 제목과 겹치지 않게 한다.
   카메라는 화면 비율만 보고 서는데, 제목은 px로 놓이고 나무마다 수관의 높이가 달라서, 넓고 낮은 화면에서 키 큰 나무(시즌 3의 버드나무 등)는 맨 위의 책이 제목 위로 올라왔다.
   겹치는 시즌만 고친다: 나무 밑동이 화면에 놓이는 높이는 그대로 두고, 맨 위의 책이 제목 아래로 내려올 때까지만 물러선다(물러선 만큼 위를 올려다봐서 밑동을 제자리에 둔다).
   D0·g0 = 원래 서는 거리와 바라보는 높이, capBottom = 그 시즌 제목이 끝나는 화면 높이(px). 돌려준 D·g가 새 거리와 바라보는 높이다 */
const FIT = {top: 0.1, gap: 28, far: 1.6};      // top = 책 가운데에서 위 끝까지(나무 키 = 1. 책 높이의 절반 0.0855에 기울기와 가리킬 때 커지는 몫을 더했다), gap = 제목과 책 사이에 둘 틈(px), far = 가장 멀리 물러서는 배수
function fitSeason(i, D0, g0, tv, capBottom){
  const c = 0.5 * TREE_K, limit = 1 - 2 * (capBottom + FIT.gap) / H;      // limit = 책의 위 끝이 넘으면 안 되는 높이(화면 가운데 0, 위 끝 1)
  // 카메라가 거리 D에서 높이 g를 볼 때, 나무 축에서 카메라 쪽으로 r만큼 나온 높이 y인 점이 화면의 어느 높이에 오는가
  const at = (D, g, y, r) => { const th = Math.atan2(g - c, D), d = D - r; return (-d * Math.sin(th) + (y - c) * Math.cos(th)) / ((d * Math.cos(th) + (y - c) * Math.sin(th)) * tv); };
  // 책마다 위 끝의 높이와 나무 축에서 떨어진 거리. 나무를 돌리면 책이 카메라 쪽으로 가장 가까이 올 때 가장 높이 보이므로 그때를 기준으로 잡는다
  const tops = trees[i].userData.fruits.map(f => [(f.userData.home.y + FIT.top) * TREE_K, Math.hypot(f.userData.home.x, f.userData.home.z) * TREE_K]);
  const top = (D, g) => Math.max(...tops.map(([y, r]) => at(D, g, y, r)));
  if (!tops.length || !(capBottom > 0) || top(D0, g0) <= limit) return {D: D0, g: g0};
  const base = at(D0, g0, 0, 0);      // 밑동이 지금 놓이는 높이. 이 높이를 지킨다
  const look = D => { let a = g0, b = g0 + TREE_K; for (let n = 0; n < 24; n++){ const m = (a + b) / 2; if (at(D, m, 0, 0) > base) a = m; else b = m; } return (a + b) / 2; };      // 더 위를 볼수록 밑동은 화면 아래로 내려간다
  let a = D0, b = D0 * FIT.far;
  for (let n = 0; n < 24; n++){ const m = (a + b) / 2; if (top(m, look(m)) > limit) a = m; else b = m; }
  return {D: b, g: look(b)};
}
/* 위에서 본 숲의 구도 맞추기: 위쪽의 안내 문구(.aerial-hint)가 나무와 겹치지 않게 한다.
   카메라 높이는 화면 비율만 보고 정하는데 문구는 px로 놓여서, 낮은 창과 휴대폰(문구가 두 줄)에서는 맨 뒷줄 나무의 수관이 문구 밑으로 들어갔다.
   겹칠 때만 차례로 한다: ① 카메라를 조금 올린다(나무가 최대 10% 작아진다) ② 그래도 겹치면 나무 무리를 화면 아래쪽으로 내린다(카메라와 보는 곳을 함께 옮긴다)
   ③ 내릴 자리가 모자라면(무리의 아래쪽이 화면 밖으로 나가면) 거기서 멈추고 카메라를 더 올린다. 처음에는 올리기만 했는데 휴대폰에서 나무가 18% 작아졌다.
   문구의 좌우 바깥에 있는 나무는 따지지 않는다. pose(h, s) = 높이 h, 내린 거리 s에서의 카메라 자리와 보는 곳. 돌려주는 값이 새 높이와 내린 거리다 */
const TOPFIT = {gap: 12, side: 8, zoom: 1 / 0.9, far: 1.6, drop: 1.5, foot: 12, n: 16};      // gap = 문구와 나무 사이에 둘 틈(px), side = 문구 좌우로 더 따지는 폭(px), zoom = 먼저 올리는 한도(배수), far = 끝까지 올리는 한도, drop = 가장 많이 내리는 거리(땅 위), foot = 화면 아래에 남길 틈(px), n = 수관 둘레에서 재는 점의 수
const topCam = new THREE.PerspectiveCamera(35, 1, 0.05, 80), topPts = [];
function fitTop(pose, h0){
  const hint = document.querySelector('.aerial-hint'), box = hint && hint.getBoundingClientRect();
  if (!box || box.width < 1 || !S.every((_, i) => trees[i] && trees[i].userData.canopy)) return {h: h0, s: 0};
  // 수관의 가장 넓은 둘레(위에서 보면 이 원이 나무의 윤곽이다)
  if (!topPts.length) trees.forEach(tr => { const cn = tr.userData.canopy; tr.updateWorldMatrix(true, false);
    for (let k = 0; k < TOPFIT.n; k++){ const a = k / TOPFIT.n * Math.PI * 2; topPts.push(new THREE.Vector3(cn.c.x + Math.cos(a) * cn.r.x, cn.c.y, cn.c.z + Math.sin(a) * cn.r.z).applyMatrix4(tr.matrixWorld)); } });
  const limit = box.bottom + TOPFIT.gap, x0 = box.left - TOPFIT.side, x1 = box.right + TOPFIT.side, q = new THREE.Vector3();
  const look = (h, s) => { const o = pose(h, s); topCam.aspect = ASP; topCam.updateProjectionMatrix(); topCam.position.copy(o.p); topCam.lookAt(o.t); topCam.updateMatrixWorld(); };
  const at = pt => { q.copy(pt).project(topCam); return [(q.x * 0.5 + 0.5) * W, (-q.y * 0.5 + 0.5) * H]; };
  const hits = (h, s) => { look(h, s); return topPts.some(pt => { const [x, y] = at(pt); return x > x0 && x < x1 && y < limit; }); };      // 문구에 닿는가
  const low = (h, s) => { look(h, s); return topPts.some(pt => at(pt)[1] > H - TOPFIT.foot); };                                          // 화면 아래로 나가는가
  const least = (bad, a, b) => { for (let n = 0; n < 20; n++){ const m = (a + b) / 2; if (bad(m)) a = m; else b = m; } return b; };      // bad가 풀리는 가장 작은 값
  if (!hits(h0, 0)) return {h: h0, s: 0};
  const h1 = h0 * TOPFIT.zoom;
  if (!hits(h1, 0)) return {h: least(h => hits(h, 0), h0, h1), s: 0};
  let s = hits(h1, TOPFIT.drop) ? TOPFIT.drop : least(v => hits(h1, v), 0, TOPFIT.drop);
  if (!low(h1, s) && !hits(h1, s)) return {h: h1, s};
  if (low(h1, s)){ let a = 0, b = s; for (let n = 0; n < 20; n++){ const m = (a + b) / 2; if (low(h1, m)) b = m; else a = m; } s = a; }      // 아래로 나가지 않는 데까지만 내린다
  return {h: least(h => hits(h, s), h1, h0 * TOPFIT.far), s};
}
function buildShots(){
  /* 위에서 본 숲의 방향: 시즌 나무 열 그루는 동서(x)로 2.65, 남북(z)으로 1.85 퍼져 있어 가로로 긴 무리다.
     가로 화면에서는 그대로 맞지만, 세로 화면(휴대폰)에서는 폭에 맞추느라 카메라가 높이 올라가 나무가 가운데에 작게 몰리고 위아래가 비었다.
     세로 화면에서는 나무를 옮기지 않고 카메라를 동쪽으로 돌려 선다. 무리의 긴 쪽이 화면 세로로 오고, 좁은 쪽이 폭에 맞으니 더 낮게 내려와 나무가 크게 보인다 */
  const tv = Math.tan(THREE.MathUtils.degToRad(17.5)), D = Math.max(2.9, 1.98 * TREE_K / ASP), tall = ASP < 0.8;
  const Ht0 = tall ? Math.max(6.6, 1.62 / (tv * ASP) + 0.6, 1.8 / tv + 0.6) : Math.max(6.6, 2.3 / (tv * ASP) + 0.6);
  // s = 나무 무리를 화면 아래로 내리는 거리. 화면의 위쪽은 카메라가 보는 방향(가로 화면은 -z, 세로 화면은 -x)이라, 카메라와 보는 곳을 그쪽으로 옮기면 무리가 내려간다
  const topPose = (h, s = 0) => tall ? {p: V(CEN.x + 0.75 - s, h, CEN.z - 0.14), t: V(CEN.x - s, 0, CEN.z - 0.14)} : {p: V(CEN.x, h, CEN.z + 0.75 - s), t: V(CEN.x, 0, CEN.z - s)};      // 세로 화면: 오른쪽의 덩굴 내비를 피해 무리를 조금 왼쪽에 둔다
  const topFit = fitTop(topPose, Ht0), Ht = topFit.h;
  const tp = i => V(POS[i][0], 0, POS[i][1]);
  // 나무를 바라보는 방향: 숲 중심에서 바깥쪽 + 입구 쪽(+z). 뒷줄 나무도 항상 앞쪽에서 보게 해서, 위에서 내려올 때 카메라가 나무를 넘어가며 뒤집히지 않는다.
  // (앞을 가리는 나무는 가림 뚫기가 열어 준다)
  const dir = i => { const d = tp(i).sub(CEN).setY(0).normalize().add(V(0, 0, 0.75)); d.z = Math.max(d.z, 0.5); return d.normalize(); };
  // 시즌마다 제목이 끝나는 화면 높이. 제목이 길면 좁은 화면에서 두 줄이 되므로 시즌마다 글을 넣어 보고 잰다(화면 크기가 바뀔 때만 한다)
  const capEl = document.getElementById('seasonCap'), capB = capEl.querySelector('b'), capText = capB.textContent;
  const capBottom = S.map(s => { capB.textContent = s.topic; return capEl.getBoundingClientRect().bottom; }); capB.textContent = capText;
  const g0 = (ASP < 0.8 ? 0.5 : 0.56) * TREE_K, fit = S.map((_, i) => fitSeason(i, D, g0, tv, capBottom[i]));
  const sh = {
    ENT: {p: V(-0.5, 0.38, 7.6), t: V(0.15, 0.62, 0.75)},
    WALK: {p: V(0.12, 0.42, 3.05), t: V(0.15, 0.6, 0.75)},
    TOP: topPose(Ht, topFit.s),
    S: S.map((_, i) => ({p: tp(i).add(dir(i).multiplyScalar(fit[i].D)).setY(0.5 * TREE_K), t: tp(i).setY(fit[i].g), D: fit[i].D})),
    H: [], Ht
  };
  // 나무 사이는 올라가지 않고 낮게 옆으로 미끄러진다: 떠나는 지점은 두 자리 사이의 22% 지점
  for (let i = 0; i < 9; i++) sh.H.push({p: sh.S[i].p.clone().lerp(sh.S[i + 1].p, 0.22), t: sh.S[i].t.clone().lerp(sh.S[i + 1].t, 0.22)});
  const kf = [[0, sh.ENT, 0], [60, sh.ENT, 0], [T_S0, sh.WALK, 0]];
  for (let i = 0; i < 10; i++){ kf.push([d0(i) + DESC, sh.S[i], 1], [A0(i) + HOLD, sh.S[i], 1]); if (i < 9) kf.push([d0(i + 1), sh.H[i], 0]); }
  kf.push([T_TOP2, sh.TOP, 0, true], [T_END, sh.TOP, 0]);      // true = 이 자리로 올 때는 돌아서 올라간다(sample의 arc)
  sh.kf = kf; return sh;
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
function sample(t){
  const kf = shots.kf; let i = 0; while (i < kf.length - 2 && t >= kf[i + 1][0]) i++;
  const a = kf[i], b = kf[i + 1], e = ss(a[0], b[0], t);
  if (b[3]){
    // 마지막 나무에서 위로 올라가는 길: 카메라가 보는 방향은 '바라보는 점에서 카메라까지의 수평 방향'으로 정해진다.
    // 위치를 직선으로 섞으면 그 방향이 끝까지 그대로이다가, 꼭대기에서 수평 거리가 0에 가까워지는 순간 한꺼번에 돌아간다(세로 화면은 도는 각이 커서 휙 돌았다).
    // 그래서 수평 방향(각도), 수평 거리, 높이를 따로 섞는다. 도는 각이 올라가는 내내 고르게 나뉜다
    const tg = a[1].t.clone().lerp(b[1].t, e), oa = a[1].p.clone().sub(a[1].t), ob = b[1].p.clone().sub(b[1].t);
    const a0 = Math.atan2(oa.z, oa.x); let da = Math.atan2(ob.z, ob.x) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    const ang = a0 + da * e, r = Math.hypot(oa.x, oa.z) + (Math.hypot(ob.x, ob.z) - Math.hypot(oa.x, oa.z)) * e;
    return {p: V(tg.x + Math.cos(ang) * r, tg.y + oa.y + (ob.y - oa.y) * e, tg.z + Math.sin(ang) * r), t: tg, f: a[2] + (b[2] - a[2]) * e};
  }
  return {p: a[1].p.clone().lerp(b[1].p, e), t: a[1].t.clone().lerp(b[1].t, e), f: a[2] + (b[2] - a[2]) * e};
}
/* 화면 크기가 바뀌어도 보던 자리를 지킨다.
   이 장면은 진행을 화면 높이 기준(scrollY / innerHeight)으로 계산하는데 스크롤 위치는 px로 남는다. 그래서 데스크탑 ↔ 휴대폰으로 바꾸면
   같은 px가 다른 시즌을 가리켜서, 보던 시즌이 넘어가고 펼쳐 둔 책이 닫혔다. 화면 폭이 바뀌면 기억해 둔 진행값에 맞는 자리로 옮긴다.
   휴대폰(손가락 입력)에서는 폭이 바뀔 때만 옮긴다: 주소창이 접히고 펴질 때마다 높이가 바뀌는데, 스크롤 중에 자리를 당기면 화면이 튄다 */
let camCut = false;      // 다음 프레임에 카메라를 목표 자리에 바로 둔다
const keep = {w: innerWidth, h: innerHeight, p: scrollY / innerHeight, coarse: matchMedia('(pointer: coarse)').matches, shelf: false};      // shelf = 책 목록이 한 번이라도 채워졌는가
addEventListener('scroll', () => { if (innerWidth === keep.w && innerHeight === keep.h) keep.p = scrollY / innerHeight; }, {passive: true});      // 크기가 바뀌는 도중의 스크롤(브라우저가 범위에 맞춰 당긴 것)은 기억하지 않는다
function resize(){
  if (innerWidth !== keep.w || (!keep.coarse && innerHeight !== keep.h)) jumpTo(keep.p * innerHeight, true);
  /* 화면 비율이 바뀌면 카메라가 설 자리도 달라진다(세로로 긴 화면은 나무에서 멀리 선다).
     그 자리로 쫓아가게 두면 가는 동안 '제자리에 가까운 정도'가 0이 되어 시즌 글자·책 목록·나무의 책이 사라졌다가 다시 나타난다.
     휴대폰 → 데스크탑은 멀리서 다가오는 쪽이라 그 끊김이 길게 보였다. 크기가 바뀐 프레임에는 카메라를 바로 새 자리에 둔다 */
  camCut = true;
  keep.w = innerWidth; keep.h = innerHeight; keep.p = scrollY / innerHeight;
  if (keep.shelf) measureShelf();      // 폭이 바뀌면 목록의 줄 수가 달라진다
  // 캔버스 배율: 최대 1.5배. 아주 큰 창에서는 총 픽셀이 400만을 넘지 않게 더 낮춘다(칠하는 양이 픽셀 수에 비례해서 큰 모니터에서 프레임이 떨어졌다). 노트북 전체 화면까지는 전과 같다
  W = innerWidth; H = innerHeight; ASP = W / H; const dpr = Math.min(devicePixelRatio || 1, 1.5, Math.max(1, Math.sqrt(4e6 / (W * H))));
  R.setPixelRatio(dpr); R.setSize(W, H, false); cam.aspect = ASP; cam.updateProjectionMatrix();
  bgc.width = Math.round((W + 96) * dpr * BG_K); bgc.height = Math.round((H + 96) * dpr * BG_K);
  { const lw = Math.round(W * BG_K * dpr), lh = Math.round(H * BG_K * dpr); for (const t of [bgA, bgB, bgC]) t.setSize(lw, lh); }
  olc.width = olTmp.width = glc.width; olc.height = olTmp.height = glc.height;
  shots = buildShots();
  document.getElementById('mt').setAttribute('font-size', Math.min(W * 0.155, H * 0.3)); document.getElementById('mt2').setAttribute('font-size', Math.min(W * 0.155, H * 0.3));
}
addEventListener('resize', resize); resize();

/* ---------- 화면 위의 글 ---------- */
const $ = id => document.getElementById(id), labels = $('labels'), dots = $('dots'), links = $('links');
const labEls = S.map((s, i) => { const b = document.createElement('button'); b.className = 'lab'; b.innerHTML = `<i style="color:${AX[s.ax[0]].c}">${i + 1}</i><span>${s.topic}</span>`; b.setAttribute('aria-label', `시즌 ${i + 1} ${s.topic}로 가기`);
  b.onclick = () => go(i); b.onpointerenter = () => hoverLab = i; b.onpointerleave = () => hoverLab = -1; b.onfocus = () => hoverLab = i; b.onblur = () => hoverLab = -1; labels.appendChild(b); return b; });
const dotEls = S.map((s, i) => { const b = document.createElement('button'); b.style.setProperty('--c', s.c); b.title = `시즌 ${i + 1} · ${s.topic}`; b.setAttribute('aria-label', b.title); b.onclick = () => go(i); dots.appendChild(b); return b; });

const seasonCap = $('seasonCap'), shelf = $('shelf'), shelfList = shelf.querySelector('ol');
const esc = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
// 아래 목록의 책 이름을 눌러도 그 책이 펼쳐진다 (키보드로 여는 길). 나무의 책이 다 놓여 있으면 그 책이 날아오고, 아니면 바로 펼친다
shelfList.addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b || shownSeason < 0 || treeBooks.busy || bookView.isOpen) return;
  const f = trees[shownSeason].userData.byId['b' + b.dataset.k]; if (!(f && treeBooks.open(f))) bookView.open(lib.shelf(shownSeason)[+b.dataset.k], null); });
// 목록에서 가리킨 책은 나무에서도 들린다
const pickFrom = e => { const b = e.target.closest && e.target.closest('button[data-k]'); fx.pick = b && shownSeason >= 0 ? trees[shownSeason].userData.byId['b' + b.dataset.k] || null : null; };
for (const ev of ['pointerover', 'focusin']) shelfList.addEventListener(ev, pickFrom);
for (const ev of ['pointerleave', 'focusout']) shelfList.addEventListener(ev, () => { fx.pick = null; });
// 격자에는 모든 시즌의 책이 섞여 있다. 여기서 펼친 책은 같은 시즌의 다른 책으로 넘기지 않고 그 책만 보여 준다(solo)
const grid = createBookGrid({section: $('lib'), library: lib, reduce, onPick: (book, source) => bookView.open(book, source, {solo: true})});
let hoverLab = -1, pointer = {x: -1, y: -1, on: false}, shownSeason = -1;
addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = e.pointerType === 'mouse'; });
// 마우스 바람: 가까이 본 나무 위를 쓸고 지나가면 그 자리와 방향을 자취로 남긴다 (휴대폰은 나무를 돌릴 때 닿은 자리)
const touch = {x: 0, y: 0, t: 0, sx: 0, sy: 0, n: 0, speed: 0, has: false};
addEventListener('pointermove', e => { if (reduce) return; const t = performance.now() / 1000, x = (e.clientX / W * 2 - 1) * (W / H), y = 1 - e.clientY / H * 2;
  if (!touch.has || t - touch.t > 0.3){ Object.assign(touch, {x, y, t, sx: x, sy: y, speed: 0, has: true}); return; }
  const dt = Math.max(t - touch.t, 0.004), v = Math.hypot(x - touch.x, y - touch.y) / dt; touch.speed += (v - touch.speed) * 0.4; touch.x = x; touch.y = y; touch.t = t;
  const dx = x - touch.sx, dy = y - touch.sy, d = Math.hypot(dx, dy); const live = spin.rect || mapOn; if (d < 0.07 || !live) { if (!live){ touch.sx = x; touch.sy = y; } return; }      // 자취는 시즌 화면과 위에서 본 숲에서만 남긴다
  const k = touch.n++ % TOUCH_N; uTouch.value[k].set((x + touch.sx) / 2, (y + touch.sy) / 2, t, Math.min(1, touch.speed / 2.2)); uTouchD.value[k].set(dx / d, dy / d); touch.sx = x; touch.sy = y; });
addEventListener('click', e => { if (mapOn && hoverTree >= 0 && !e.target.closest('button')) go(hoverTree); });
let mapOn = false;
/* 끝의 책 격자에서 바로 가기를 누르면: 격자를 먼저 옅게 걷은 뒤에 옮긴다.
   격자는 문서에 놓인 구역이라 스크롤 위치를 옮기는 순간 화면에서 통째로 빠져, 들어올 때(종이가 덮이고 책이 놓인다)와 달리 뚝 사라졌다.
   격자 밑에는 위에서 본 숲이 그대로 있으므로(끝까지 같은 구도다), 걷히는 동안 그 숲이 비쳐 나온다. 걷히는 동안에는 숲을 다시 그린다(libLeaving) */
const LIB_OUT = {ms: 520, ease: 'cubic-bezier(.4,0,.2,1)'};
let libLeaving = false;
function leaveLib(y, cut){
  const stage = document.querySelector('#lib .lib__stage');
  if (reduce || libLeaving || !stage || grid.veil < 0.5) return jumpTo(y, cut && grid.veil >= 0.5);
  libLeaving = true;
  const a = stage.animate([{opacity: 1}, {opacity: 0}], {duration: LIB_OUT.ms, easing: LIB_OUT.ease, fill: 'forwards'});
  const done = () => { jumpTo(y, cut); requestAnimationFrame(() => requestAnimationFrame(() => { a.cancel(); libLeaving = false; })); };      // 옮긴 뒤 격자가 화면에서 빠진 다음에 되돌린다(먼저 되돌리면 한 프레임 번쩍인다)
  a.finished.then(done, done);
}
$('jHome').onclick = () => leaveLib(0, false);
$('jTop').onclick = () => leaveLib((T_MAP + 40) / 100 * innerHeight, true);   // 숲으로 보기: 시즌 지도(가장 위에서 본 화면). 끝의 책 격자에서 숲으로 돌아가는 길도 이 단추다
function go(i){ jumpTo((A0(i) + STOP_AT) / 100 * innerHeight); }   // 책이 다 놓인 자리(걸림 턱)로 간다. v12처럼 구간의 처음으로 가면 책이 아직 없는 빈 나무에 도착한다
/* 걸림 턱: 시즌마다 글 네 개가 다 뜬 자리를 스크롤이 지나치려 하면 그 자리에 잠깐 붙잡는다.
   휠을 여러 칸 굴리든, 트랙패드·손가락으로 튕기든 같은 자리에서 멈추고, STOP_MS 뒤에 다시 내리면 지나간다. 버튼·점으로 건너뛸 때는 걸리지 않는다 */
const snap = {last: scrollY, lockY: 0, until: 0, skip: 0, from: -1, away: true, coarse: matchMedia('(pointer: coarse)').matches};
/* 카메라 비행: 단추로 멀리 건너뛸 때(시즌 점, 지도의 나무, 위에서 보기, 처음으로, 숲으로 돌아가기) 카메라가 정해진 시간 동안 호를 그리며 옮겨 간다.
   v12에서는 스크롤만 즉시 옮기고 카메라가 목표를 쫓아가서, 0.5초 안에 직선으로 휙 날아가 두 뷰가 이어진 공간으로 느껴지지 않았다.
   min·max = 비행 길이(초), per = 거리 1마다 더하는 길이(초), far = 이보다 멀리 건너뛸 때만 비행한다(진행값 vh. 가까운 이동은 평소처럼 따라간다),
   lead = 앞서는 쪽이 끝나는 지점(0~1. 오를 때는 높이가 먼저, 내릴 때는 수평이 먼저 움직여 호가 된다), look = 시선이 끝나는 지점,
   hop = 같은 높이끼리 옮길 때 살짝 떠오르는 높이(거리 1마다), sharp = 이 지점부터 초점(주변 흐림)이 돌아온다 */
const FLY = {min: 1.4, max: 2.4, per: 0.16, far: STEP * 0.5, lead: 0.78, look: 0.7, hop: 0.14, sharp: 0.55};
const fly = {on: false, at: 0, dur: 0, p: new THREE.Vector3(), t: new THREE.Vector3()};      // at = 비행한 시간(ms). 벽시계가 아니라 프레임마다 dt를 더한다: 숲이 처음 그려지며 프레임이 잠깐 멎어도 그만큼을 건너뛰지 않는다
function jumpTo(y, cut = false){      // cut = 날지 않고 바로 옮긴다(화면 크기가 바뀌었을 때)
  if (cut) fly.on = false;
  else if (!reduce && !first && Math.abs(y - scrollY) / innerHeight * 100 > FLY.far){ fly.on = true; fly.at = 0; fly.dur = 0; fly.p.copy(cp); fly.t.copy(ct); }      // 비행 중에 다시 건너뛰면 지금 자세에서 새 목표로 이어 간다
  snap.skip = performance.now() + 500; snap.until = 0; scrollTo({top: y, behavior: 'instant'}); snap.last = y; }
// 숲으로 들어가는 길(제목 뒤부터 1번 나무 앞까지)도 스크롤 위치가 진행률이다. v12~v15 초판은 이 구간에서 스크롤을 잠그고 5초 동안 저절로 흘려보냈는데,
// 읽는 속도를 정할 수 없고 되돌릴 수도 없어서 걷어 냈다(park의 작업을 옮김). 카메라, 자막, 1번 나무의 성장은 원래 스크롤 위치로 계산하므로 장면은 그대로다
function releaseSnap(){ document.documentElement.style.overflow = ''; document.documentElement.style.touchAction = ''; }
addEventListener('scroll', () => {
  const now = performance.now(), y = scrollY, vh = innerHeight / 100;
  if (now < snap.until){ if (Math.abs(y - snap.lockY) > 1) scrollTo(0, snap.lockY); snap.last = snap.lockY; return; }
  if (snap.from >= 0 && Math.abs(y - (A0(snap.from) + STOP_AT) * vh) > 30 * vh) snap.away = true;      // 충분히 벗어나야 같은 턱에 다시 걸린다
  if (now > snap.skip) for (let i = 0; i < 10; i++){ const sy = Math.round((A0(i) + STOP_AT) * vh);
    if (((snap.last < sy - 1 && y >= sy) || (snap.last > sy + 1 && y <= sy)) && (i !== snap.from || snap.away)){
      snap.lockY = sy; snap.until = now + STOP_MS; snap.from = i; snap.away = false; snap.last = sy;
      if (snap.coarse){ document.documentElement.style.overflow = 'hidden'; document.documentElement.style.touchAction = 'none'; setTimeout(releaseSnap, STOP_MS); }   // 손가락 관성 스크롤을 끊는다
      scrollTo(0, sy); return; } }
  snap.last = y;
}, {passive: true});

function fillSeason(i){
  shownSeason = i; fx.pick = null; shownHl = -1;
  seasonCap.querySelector('small').textContent = `시즌 ${i + 1}`; seasonCap.querySelector('b').textContent = S[i].topic;
  shelfList.style.setProperty('--cols', lib.shelf(i).length);      // 넓은 화면에서는 책 수만큼의 칸에 한 줄로 놓는다(books.css)
  shelfList.innerHTML = lib.shelf(i).map((b, k) => `<li><button type="button" data-k="${k}"${b.planned ? ' class="is-planned"' : ''}><i>${k + 1}</i><span>${esc(b.short)}</span>${b.planned ? '<em>예정</em>' : ''}</button></li>`).join('');
  measureShelf();
}
// 책 목록의 높이를 재어 넘긴다. 돌리기 안내가 그 바로 위에 놓인다(books.css의 --shelf-h)
function measureShelf(){ keep.shelf = true; $('ui').style.setProperty('--shelf-h', shelf.offsetHeight + 'px'); }
let shownHl = -1;   // 목록에서 지금 강조된 책
/* 글자 스크램블: 흩어진 글자가 제자리를 찾는다 */
// 글자 효과: 흐릿하게 번져 있던 글자가 스크롤을 따라 앞에서부터 한 자씩 또렷해진다 (낱말 단위로 묶어 줄바꿈은 낱말 사이에서만)
document.querySelectorAll('[data-s]').forEach(el => { const txt = el.textContent; el.setAttribute('aria-label', txt); el.textContent = ''; el._ch = [];
  txt.split(' ').forEach((w, wi, arr) => { const ws = document.createElement('span'); ws.style.cssText = 'display:inline-block;white-space:nowrap'; ws.setAttribute('aria-hidden', 'true');
    [...w].forEach(ch => { const c = document.createElement('span'); c.textContent = ch; c.style.cssText = 'display:inline-block;will-change:filter,opacity,transform'; ws.appendChild(c); el._ch.push(c); });
    el.appendChild(ws); if (wi < arr.length - 1) el.appendChild(document.createTextNode(' ')); }); });
function reveal(el, p){ const ch = el._ch, n = ch.length, SP = 0.75; p = reduce ? 1 : Math.min(1, Math.max(0, p)); if (el._p === p) return; el._p = p;
  ch.forEach((c, i) => { let a = Math.min(1, Math.max(0, (p * (1 + SP) - i / n * SP) / 0.42)); a = a * a * (3 - 2 * a);
    c.style.opacity = a.toFixed(3); c.style.filter = a > 0.995 ? 'none' : `blur(${((1 - a) * 0.42).toFixed(3)}em)`; c.style.transform = a > 0.995 ? 'none' : `translateY(${((1 - a) * 0.28).toFixed(3)}em) scale(${(1 + (1 - a) * 0.25).toFixed(3)})`; }); }
function show(el, a, p){ el.style.opacity = a; el.style.visibility = a < 0.01 ? 'hidden' : 'visible'; const sEl = el.querySelector?.('[data-s]'); if (sEl) reveal(sEl, p === undefined ? 1 : p); }
const win = (t, a, b, f = 14) => Math.min(ss(a, a + f, t), 1 - ss(b - f, b, t));
function project(p){ v.copy(p).project(cam); return {x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, z: v.z}; }
function curve(p, a, b, k){ const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, nx = -(b.y - a.y), ny = b.x - a.x; p.setAttribute('d', `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${(mx + nx * k).toFixed(1)} ${(my + ny * k).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`); }

let _io = null, _iw = 0;
function introOrigin(){ if (_io && _iw === W) return _io; const mt = $('mt'); mt.removeAttribute('transform'); try { const e = mt.getExtentOfChar(3); _io = {x: e.x + e.width * 0.2, y: e.y + e.height * 0.66}; } catch { _io = {x: W / 2, y: H * 0.47}; } _iw = W; return _io; }   // 둘째 n의 세로 획 안쪽으로 들어간다
/* 나무 돌려 보기: 시즌 화면에서 나무를 잡고 좌우로 끌면 제자리에서 돈다. 놓으면 조금 더 돌다 멈추고,
   잠시 뒤 처음 방향(rot0)으로 천천히 돌아온다. 책이 모두 보는 쪽에 놓여 있어서, 돌아와야 다시 다 보인다 */
const SPIN = {wait: 1, back: 2.4, fling: 26};   // 손을 뗀 뒤 돌아오기 시작할 때까지(초), 돌아오는 빠르기(1/초), 놓을 때 남는 속도의 상한(px/프레임. 세게 튕겨도 몇 바퀴씩 돌지 않게)
const spin = {on: false, i: -1, x: 0, vel: 0, used: false, rect: null, idle: 0};
const inTree = e => spin.rect && Math.abs(e.clientX - spin.rect.x) < spin.rect.hw && e.clientY > spin.rect.top && e.clientY < spin.rect.bottom;
/* 책 만지기: 올려 두면 들리고, 눌렀다 떼면 펼쳐진다. 책은 끌지 않는다(끌면 평소처럼 나무가 돈다)
   hover = 포인터가 올라간 책, pick = 아래 목록에서 가리킨 책, tap = 누르기 시작한 책 */
const fx = {hover: null, pick: null, tap: null, w: new THREE.Vector3(), w2: new THREE.Vector3()};
const TAN = Math.tan(THREE.MathUtils.degToRad(17.5));
function fruitScreen(f){ f.getWorldPosition(fx.w); const d = cam.position.distanceTo(fx.w), q = project(fx.w); return {x: q.x, y: q.y, r: f.userData.R * TREE_K * f.scale.x * H / (2 * d * TAN)}; }
function fruitAt(x, y){                                    // 화면에서 가장 가까운 책 (수관 뒤쪽으로 넘어간 것은 빼고)
  if (!spin.rect) return null; const tr = trees[spin.rect.i], cn = tr.userData.canopy; let best = null, bd = 1e9;
  const cw = tr.localToWorld(fx.w2.copy(cn.c)).clone(), toCam = cam.position.clone().sub(cw).normalize();
  for (const f of tr.userData.fruits){ if (f.userData.vis < 0.5) continue;
    if (f.getWorldPosition(fx.w).sub(cw).normalize().dot(toCam) < -0.2) continue;
    const q = fruitScreen(f), dd = Math.hypot(q.x - x, q.y - y); if (dd < Math.max(24, q.r * 1.7) && dd < bd){ bd = dd; best = f; } }
  return best;
}
glc.addEventListener('pointerdown', e => { if ((e.pointerType === 'mouse' && e.button !== 0) || treeBooks.busy) return;
  const hit = fruitAt(e.clientX, e.clientY); fx.tap = hit && treeBooks.ready(hit) ? {f: hit, x: e.clientX, y: e.clientY} : null;
  if (!inTree(e)) return; spin.on = true; spin.i = spin.rect.i; spin.x = e.clientX; spin.vel = 0; spin.idle = 0; spin.used = true; try { glc.setPointerCapture(e.pointerId); } catch {} glc.style.cursor = 'grabbing'; if (e.pointerType === 'mouse') e.preventDefault(); });
glc.addEventListener('pointermove', e => {
  if (spin.on){ const dx = e.clientX - spin.x; spin.x = e.clientX; spin.vel = dx; trees[spin.i].rotation.y += dx * 0.011; return; }
  fx.hover = e.pointerType === 'mouse' ? fruitAt(e.clientX, e.clientY) : null; glc.style.cursor = fx.hover && treeBooks.ready(fx.hover) ? 'pointer' : inTree(e) ? 'grab' : mapOn && hoverTree >= 0 ? 'pointer' : ''; });
const dragEnd = e => {
  if (fx.tap){ const tp = fx.tap; fx.tap = null; if (e && e.type === 'pointerup' && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 8) treeBooks.open(tp.f); }
  if (spin.on){ spin.on = false; spin.idle = 0; spin.vel = Math.max(-SPIN.fling, Math.min(SPIN.fling, spin.vel)); glc.style.cursor = ''; } };
glc.addEventListener('pointerup', dragEnd); glc.addEventListener('pointercancel', dragEnd); glc.addEventListener('lostpointercapture', dragEnd);
/* ---------- 매 프레임 ---------- */
let first0 = true;
const cp = new THREE.Vector3(), ct = new THREE.Vector3(); let first = true, sel = -1, focus = 0, hoverTree = -1, hoverF = 0, last = performance.now();
const tmp = new THREE.Vector3();
function setSel(i){ if (i === sel) return; if (sel >= 0){ trees[sel].traverse(o => o.layers.set(0)); seeds[sel].traverse(o => o.layers.set(0)); trees[sel].userData.layer = 0; } sel = i; if (sel >= 0){ trees[sel].traverse(o => o.layers.set(1)); seeds[sel].traverse(o => o.layers.set(1)); trees[sel].userData.layer = 1; } }
/* 위에서 본 숲에서 나무 고르기: 번호표만이 아니라 나무 전체(밑동부터 수관 꼭대기까지)가 가리키는 범위다.
   나무를 감싸는 상자를 화면에 비춰 그 안의 타원으로 판정하고, 겹치는 곳에서는 카메라에 가까운 나무가 이긴다 */
const boxes = S.map(() => ({x0: 0, y0: 0, x1: 0, y1: 0, z: 0}));
function treeBox(i){ const tr = trees[i], cn = tr.userData.canopy, b = boxes[i]; b.x0 = b.y0 = 1e9; b.x1 = b.y1 = -1e9; b.z = 0;
  for (let k = 0; k < 8; k++){ const p = project(tmp.set(cn.c.x + (k & 1 ? cn.r.x : -cn.r.x), k & 2 ? cn.c.y + cn.r.y : 0, cn.c.z + (k & 4 ? cn.r.z : -cn.r.z)).applyMatrix4(tr.matrixWorld));
    b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.y0 = Math.min(b.y0, p.y); b.y1 = Math.max(b.y1, p.y); b.z += p.z / 8; } }
function treeAt(x, y){ let hit = -1, z = 1e9; boxes.forEach((b, i) => { const dx = (x - (b.x0 + b.x1) / 2) / ((b.x1 - b.x0) / 2), dy = (y - (b.y0 + b.y1) / 2) / ((b.y1 - b.y0) / 2); if (dx * dx + dy * dy < 1 && b.z < z){ z = b.z; hit = i; } }); return hit; }
/* 가리킨 나무의 윤곽선. 주변을 흐리거나 어둡게 하지 않고, 그 나무의 테두리에만 밝은 선을 두른다.
   (1) 그 나무만 투명한 바탕에 그려 실루엣을 얻는다. 옆 나무에 가린 부분도 빼지 않는다: 빼면 옆 나무의 잎 틈으로 비치는 조각마다 작은 고리가 생겨 지저분했다
   (2) 실루엣을 사방으로 조금씩 옮겨 겹쳐 부풀리고 선 색으로 칠한 뒤, 덜 부풀린 실루엣만큼 파내면 테두리 띠가 남는다
   잎 사이의 작은 틈은 안쪽 부풀림(OL.gap)이 메워서 수관 안에 점점이 선이 생기지 않는다. 그리는 범위는 나무의 화면 상자로 좁힌다 */
const OL = {gap: 2, line: 3, pad: 12};      // 나무에서 선까지의 틈, 선 굵기, 상자 여백(CSS px)
function drawOutline(i){
  const dpr = R.getPixelRatio(), b = boxes[i], CW = olc.width, CH = olc.height, m = OL.pad + OL.gap + OL.line;
  const x = Math.max(0, Math.floor((b.x0 - m) * dpr)), y = Math.max(0, Math.floor((b.y0 - m) * dpr)), w = Math.min(CW, Math.ceil((b.x1 + m) * dpr)) - x, h = Math.min(CH, Math.ceil((b.y1 + m) * dpr)) - y;
  olx.globalCompositeOperation = 'source-over'; olx.clearRect(0, 0, CW, CH); if (w < 2 || h < 2) return;
  R.autoClear = false; R.setClearColor(0x000000, 0); R.clear(); uHoleZ.value.y = 0;
  cam.layers.set(1); R.render(scene, cam); R.autoClear = true;
  olTx.clearRect(0, 0, CW, CH); olTx.drawImage(glc, x, y, w, h, x, y, w, h);      // 통째로 지운다: 상자 밖에 앞서 그린 나무가 남아 있으면, 옮겨 그릴 때 상자 가장자리로 한 줄 번져 들어온다
  const ring = (r, n) => { for (let k = 0; k < n; k++){ const a = k / n * Math.PI * 2; olx.drawImage(olTmp, x, y, w, h, x + Math.cos(a) * r, y + Math.sin(a) * r, w, h); } };
  olx.save(); olx.beginPath(); olx.rect(x, y, w, h); olx.clip();
  ring((OL.gap + OL.line) * dpr, 20); ring((OL.gap + OL.line * 0.5) * dpr, 12);
  olx.globalCompositeOperation = 'source-in'; olx.fillStyle = OL_COLOR; olx.fillRect(x, y, w, h);
  olx.globalCompositeOperation = 'destination-out'; ring(OL.gap * dpr, 12); ring(OL.gap * dpr, 12); olx.drawImage(olTmp, x, y, w, h, x, y, w, h);
  olx.restore(); olx.globalCompositeOperation = 'source-over';
}
let olTree = -1;
/* 날리는 잎: 시즌 화면에서 그 나무의 잎 몇 장이 화면 전체에 걸쳐 천천히 떨어진다.
   잎은 그 나무의 잎 한 장(모양, 그림, 배색)을 그대로 쓰고, 한 번에 그리는 묶음(InstancedMesh) 하나라 그리는 횟수는 한 번 늘 뿐이다.
   자리는 카메라 앞의 상자 안에서 정한다(화면 기준 가로 u, 세로 v, 카메라에서의 거리 z). 아래로 빠져나가면 위에서 다시 들어온다. 선명한 겹(layer 1)에 그려서 흐린 배경 위에 또렷하게 뜬다 */
const DRIFT = {n: mobile ? 8 : 14, fall: 0.13, near: 1.5, far: 4.2};      // 잎 수, 떨어지는 빠르기(화면 높이의 절반 = 1, 초당), 카메라에서의 거리 범위
const drift = {meshes: [], M: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(),
  f: Array.from({length: DRIFT.n}, () => ({u: Math.random() * 2.4 - 1.2, v: Math.random() * 2.5 - 1.25, z: DRIFT.near + Math.random() * (DRIFT.far - DRIFT.near), sp: 0.7 + Math.random() * 0.6, ph: Math.random() * 6.28, w: 0.25 + Math.random() * 0.3, rx: 0.25 + Math.random() * 0.5, ry: 0.2 + Math.random() * 0.45, rz: 0.15 + Math.random() * 0.3, k: 0.85 + Math.random() * 0.5}))};
function driftMake(i){
  const m = trees[i].getObjectByName('leaves'), g = m.geometry, src = Array.from(g.index.array.slice(0, 6)), ids = [...new Set(src)], P = [], c = new THREE.Vector3(); m.updateWorldMatrix(true, false);
  ids.forEach(id => { const q = new THREE.Vector3().fromBufferAttribute(g.attributes.position, id).applyMatrix4(m.matrixWorld); P.push(q); c.add(q); }); c.multiplyScalar(1 / ids.length);
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(ids.length * 3), uv = new Float32Array(ids.length * 2), col = g.attributes.color ? new Float32Array(ids.length * g.attributes.color.itemSize) : null;
  ids.forEach((id, k) => { pos.set([P[k].x - c.x, P[k].y - c.y, P[k].z - c.z], k * 3); uv.set([g.attributes.uv.getX(id), g.attributes.uv.getY(id)], k * 2); if (col) for (let n = 0; n < g.attributes.color.itemSize; n++) col[k * g.attributes.color.itemSize + n] = g.attributes.color.getComponent(id, n); });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, g.attributes.color.itemSize)); geo.setIndex(src.map(id => ids.indexOf(id)));
  const mat = new THREE.MeshBasicMaterial({map: m.material.map, alphaTest: 0.5, side: THREE.DoubleSide, fog: false, vertexColors: !!col}), uTone = trees[i].userData.uTone;
  mat.onBeforeCompile = sh => { sh.uniforms.uTone = uTone; sh.fragmentShader = TONE_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = toneGrade(diffuseColor.rgb, uTone.x, uTone.y);'); };
  mat.customProgramCacheKey = () => 'drift-leaf';
  const im = new THREE.InstancedMesh(geo, mat, DRIFT.n); im.frustumCulled = false; im.layers.set(1); im.visible = false; scene.add(im); return drift.meshes[i] = im;
}
function driftUpdate(si, t, dt, near){
  let vis = 0; if (si >= 0 && !reduce){ const a0 = A0(si); vis = ss(a0 - 26, a0 - 4, t) * (1 - ss(a0 + HOLD + 2, a0 + HOLD + 22, t)) * near; }
  drift.meshes.forEach((m, i) => { if (m) m.visible = i === si && vis > 0.01; });
  if (!(vis > 0.01)) return;
  const im = drift.meshes[si] || driftMake(si), time = uTime.value, {M, q, e, p, s} = drift; im.visible = true; cam.updateMatrixWorld();
  drift.f.forEach((f, k) => { f.v -= dt * DRIFT.fall * f.sp; f.u += dt * 0.025 * f.sp; if (f.v < -1.25){ f.v = 1.25; f.u = Math.random() * 2.4 - 1.2; } if (f.u > 1.25) f.u = -1.25;
    const hh = f.z * 0.3153, hw = hh * ASP;      // 0.3153 = tan(시야각 35도의 절반)
    p.set((f.u + Math.sin(time * f.w + f.ph) * 0.1) * hw, (f.v + Math.sin(time * f.w * 1.7 + f.ph) * 0.03) * hh, -f.z);
    q.setFromEuler(e.set(time * f.rx + f.ph, time * f.ry + f.ph * 2, Math.sin(time * f.rz + f.ph) * 0.9)); s.setScalar(f.k * vis);
    im.setMatrixAt(k, M.compose(p, q, s).premultiply(cam.matrixWorld)); });
  im.instanceMatrix.needsUpdate = true;
}
function frame(now){
  const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!reduce) uTime.value = now / 1000; uAspect.value = W / H;
  const t = Math.min(T_END, scrollY / innerHeight * 100), g = sample(t);
  const libVeil = grid.update(dt), libOn = libVeil > 0.999 && !libLeaving;      // 끝의 책 격자. 종이 덮개가 다 덮이면 숲은 그리지 않는다
  let flying = 1;      // 비행이 얼마나 끝났는가(0~1). 비행 중이 아니면 1
  if (fly.on){
    if (!fly.dur) fly.dur = Math.min(FLY.max, Math.max(FLY.min, FLY.min + fly.p.distanceTo(g.p) * FLY.per)) * 1000;
    fly.at += dt * 1000; const u = Math.min(1, fly.at / fly.dur), early = ss(0, FLY.lead, u), late = ss(1 - FLY.lead, 1, u), up = g.p.y > fly.p.y + 1, down = g.p.y < fly.p.y - 1;
    const eh = up ? late : down ? early : ss(0, 1, u), ev = up ? early : down ? late : ss(0, 1, u), el = ss(0, FLY.look, u);      // 수평, 높이, 시선
    cp.set(fly.p.x + (g.p.x - fly.p.x) * eh, fly.p.y + (g.p.y - fly.p.y) * ev, fly.p.z + (g.p.z - fly.p.z) * eh);
    if (!up && !down) cp.y += Math.sin(Math.PI * u) * Math.min(0.9, Math.hypot(g.p.x - fly.p.x, g.p.z - fly.p.z) * FLY.hop);      // 나무에서 나무로: 살짝 떠올랐다 내려앉는다
    ct.copy(fly.t).lerp(g.t, el);
    flying = u; if (u >= 1) fly.on = false;
  } else {
    const k = first || reduce || camCut ? 1 : 1 - Math.exp(-dt * 4);      // 평소에는 스크롤이 가리키는 자리를 쫓아간다 (v12의 5.5보다 느슨하게: 휠을 한 칸씩 굴릴 때 덜 끊긴다)
    cp.lerp(g.p, k); ct.lerp(g.t, k);
  }
  first = camCut = false; cam.position.copy(cp); cam.lookAt(ct);
  const near = 1 - ss(0.1, 1.3, cp.distanceTo(g.p));          // 카메라가 제자리에 가까울수록 글이 뜬다

  // 어느 시즌인가
  const si = t >= T_S0 && t < T_LAST + 40 ? (t < d0(1) ? 0 : Math.min(9, 1 + Math.floor((t - d0(1)) / STEP))) : -1;
  const inMap = ss(T_TOP2 - 25, T_TOP2 + 5, t) * near;      // 위에서 본 숲. v12에서는 가운데 통계 판이 먼저 뜨고 뒤이어 나무를 고를 수 있었는데, v15는 판을 없애 올라오자마자 고른다
  // 성장: 차례가 온 나무만, 카메라가 그 자리에 닿은 뒤 스크롤만큼 씨앗에서 나무로 자란다
  // 보이기: 비추는 나무 한 그루와 땅만 남긴다. 떠난 나무는 흐려지며 사라지고, 나머지는 마지막에 올라가면서 한꺼번에 나타난다
  const endFade = ss(T_LAST + 8, T_LAST + 70, t), ease = first0 || reduce ? 1 : Math.min(1, dt * 3.2);      // ease = 보이기를 목표로 옮기는 빠르기. 건너뛸 때 숲과 나무가 한순간에 나타나거나 사라지지 않는다
  uFade.value += (Math.max(endFade, 1 - ss(T_S0 + 25, T_S0 + 80, t)) - uFade.value) * ease; if (uFade.value < 0.002) uFade.value = 0; forest.forEach(m => m.visible = uFade.value > 0.003);   // 배경 숲: 들어갈 때는 보이다가 1번 나무 앞에 서면서 사라지고, 마지막에 다시 나타난다
  trees.forEach((tr, i) => { const goal = Math.min(1, Math.max(0, i === 0 ? (t - walk(78)) / (T_S0 + 50 - walk(78)) : (t - (d0(i) + DESC - 6)) / GROW));      // 1번은 문구가 지나가는 동안 자란다
    gp[i] += (goal - gp[i]) * (first0 || reduce ? 1 : Math.min(1, dt * 4));
    const pi = gp[i]; tr.userData.uGrow.value = pi > 0.999 ? 2 : pi * 1.6;
    let vis = endFade; if (i === si || (t >= T_LAST && i === 9) || (i === 0 && t < T_S0)) vis = 1; else if (si > 0 && i === si - 1) vis = Math.max(vis, 1 - ss(d0(si), d0(si) + DESC * 0.45, t));
    const uv = tr.userData.uVis; uv.value += (vis - uv.value) * ease; if (Math.abs(vis - uv.value) < 0.002) uv.value = vis; tr.visible = uv.value > 0.003;
    const sd = seeds[i], sv = i === si || (i === 0 && t < T_S0) ? 1 - ss(0.02, 0.14, pi) : 0; sd.visible = sv > 0.01; if (sd.visible){ sd.userData.seed.scale.setScalar(Math.max(0.001, sv)); sd.userData.glow.material.opacity = sv * (0.8 + 0.2 * Math.sin(now / 420 + i * 1.7)); } });
  first0 = false;

  // 지도에서 가리킨 나무 찾기 (번호표 위 또는 나무 위의 포인터)
  hoverTree = -1;
  const proj = S.map((_, i) => project(tmp.set(POS[i][0], 0.85 * TREE_K, POS[i][1])));
  if (inMap > 0.6 && libVeil < 0.05){ S.forEach((_, i) => treeBox(i)); hoverTree = hoverLab >= 0 ? hoverLab : pointer.on ? treeAt(pointer.x, pointer.y) : -1; }
  mapOn = inMap > 0.6 && libVeil < 0.05; uMap.value = inMap;
  if (mapOn && !spin.on) glc.style.cursor = hoverTree >= 0 ? 'pointer' : '';      // 위에서 본 숲: 나무 어디에 올려도 누를 수 있다는 표시
  hoverF += ((hoverTree >= 0 ? 1 : 0) - hoverF) * Math.min(1, dt * 7);

  if (si >= 0) setSel(si); else if (hoverTree >= 0) setSel(hoverTree); else if (t > T_LAST && t < T_TOP2) setSel(9); else if (hoverF < 0.03) setSel(-1);
  focus = si >= 0 || (t > T_LAST && t < T_TOP2) ? g.f : 0;      // 지도에서 가리킨 나무는 주변을 흐리지 않고 윤곽선으로 알린다(drawOutline)
  if (hoverTree >= 0) olTree = hoverTree;
  if (sel < 0) focus = 0;
  focus *= ss(FLY.sharp, 1, flying);      // 비행 중에는 주변이 또렷하다가, 도착하면서 주인공 나무만 남기고 흐려진다

  driftUpdate(si, t, dt, near);
  // 렌더: 흐린 배경 겹 + 선명한 주인공 겹
  scene.fog.near = Math.max(8, cp.y * 1.15 + 2.5); scene.fog.far = scene.fog.near + 13;
  let olOn = false;
  if (libOn){ bgc.style.visibility = 'hidden'; }
  else if (focus > 0.015 && sel >= 0){
    // 구멍의 자리와 크기: 주인공 나무의 화면 위치, 블러와 같은 진행값으로 커진다
    const dpr = R.getPixelRatio(), tc = tmp.set(POS[sel][0], 0.6 * TREE_K, POS[sel][1]), sc = project(tc);
    const depth = -v.copy(tc).applyMatrix4(cam.matrixWorldInverse).z, ppu = H * dpr / (2 * Math.max(0.3, depth) * Math.tan(THREE.MathUtils.degToRad(17.5)));
    const k = si >= 0 || (t > T_LAST && t < T_TOP2) ? ss(0.03, 0.5, focus) : 0, grow = 0.08 + 0.92 * ss(0.03, 0.85, focus);
    uHole.value.set(sc.x * dpr, (H - sc.y) * dpr, 1.05 * TREE_K * ppu * grow, 1.18 * TREE_K * ppu * grow); uHoleZ.value.set(depth, k, 0.4);
    // (1) 흐려질 배경 겹: 가리는 나무에 구멍이 난 채로 그린다
    // 줄인 크기의 렌더 타깃에 그린다. 구멍(uHole)은 화면 픽셀 기준이라 같은 비율로 줄였다가 되돌린다
    cam.layers.set(0); R.setClearColor(SKY, 1);
    const lw = bgA.width, lh = bgA.height;
    uHole.value.multiplyScalar(BG_K); R.setRenderTarget(bgA); R.render(scene, cam); uHole.value.multiplyScalar(1 / BG_K);
    { // 흐림 반경(CSS px, 전의 blur()와 같은 값)을 줄인 그림의 픽셀로 바꾸고, 두 번 겹치므로 √2로 나눈다. 한 칸은 표준편차의 3분의 1이다
      const r = Math.max(0.3, focus * 0.011 * Math.min(W, H * 1.6) * (lw / W) / Math.SQRT2 / 3), sx = r / lw, sy = r / lh;      // 0.3 = 흐림이 막 시작될 때도 계단이 보이지 않게 하는 바닥값
      blurMat.uniforms.tone.value.set(1 - focus * 0.22, 1 + focus * 0.05, 0);
      blurPass(bgA, bgB, sx, 0); blurPass(bgB, bgC, 0, sy); blurPass(bgC, bgB, sx, 0); blurPass(bgB, null, 0, sy, true, lw, lh, dpr); }
    { const BW = bgc.width, BH = bgc.height, px = Math.round(48 * BW / (W + 96)), py = Math.round(48 * BH / (H + 96)), iw = BW - 2 * px, ih = BH - 2 * py;
      bgx.drawImage(glc, 0, glc.height - lh, lw, lh, px, py, iw, ih);      // WebGL의 왼쪽 아래 구석은 캔버스에서는 왼쪽 맨 아래 줄들이다
      bgx.drawImage(bgc, px, py, 1, ih, 0, py, px, ih); bgx.drawImage(bgc, px + iw - 1, py, 1, ih, px + iw, py, px, ih);          // 좌우 가장자리 늘리기(화면 크기가 바뀌는 순간에 가장자리가 비지 않게)
      bgx.drawImage(bgc, 0, py, BW, 1, 0, 0, BW, py); bgx.drawImage(bgc, 0, py + ih - 1, BW, 1, 0, py + ih, BW, py); }            // 위아래
    bgc.style.visibility = 'visible';
    // (2) 선명한 주인공 겹: 가리는 나무의 깊이만 먼저 그려서, 주인공이 구멍 안에서만 보이게 한다
    R.autoClear = false; R.setClearColor(0x000000, 0); R.clear();
    uHoleZ.value.z = 0.86;
    if (k > 0.001){ ground.visible = false; R.state.buffers.color.setMask(false); R.state.buffers.color.setLocked(true); R.render(scene, cam); R.state.buffers.color.setLocked(false); R.state.buffers.color.setMask(true); ground.visible = true; }
    uPatch.value.set(POS[sel][0], POS[sel][1], 0, si >= 0 || (t > T_LAST && t < T_TOP2) ? ss(0.2, 0.9, focus) : 0); patch.visible = uPatch.value.w > 0.01;
    uHoleZ.value.y = 0; cam.layers.set(1); R.render(scene, cam); R.autoClear = true; patch.visible = false;
  } else {
    bgc.style.visibility = 'hidden'; uHoleZ.value.y = 0;
    olOn = mapOn && hoverF > 0.02 && olTree >= 0 && sel === olTree; if (olOn) drawOutline(olTree);      // 윤곽선용 실루엣을 먼저 그리고, 같은 프레임에 장면을 다시 그린다
    cam.layers.enableAll(); R.setClearColor(SKY, 1); R.render(scene, cam);
  }

  olc.style.opacity = olOn ? hoverF.toFixed(3) : 0;
  // 1 입구: 제목 글자가 커지며 숲으로
  const ip = ss(4, 58, t); const intro = $('intro'), mt = $('mt');
  if (t < 62){ intro.style.display = ''; const o = introOrigin(); mt.setAttribute('transform', `translate(${W / 2} ${H / 2}) scale(${1 + ip * ip * ip * 140}) translate(${-o.x} ${-o.y})`.replace('translate(' + W / 2, 'translate(' + (o.x + (W / 2 - o.x) * ss(0, 0.5, ip)))); const m2 = $('mt2'); m2.setAttribute('transform', mt.getAttribute('transform')); m2.style.opacity = 1 - ss(0.04, 0.4, ip);   // 첫 화면에서는 짙은 초록 글자, 내리기 시작하면 글자가 창이 되어 숲이 비친다
    intro.style.opacity = 1 - ss(0.8, 1, ip); } else intro.style.display = 'none';
  show($('introSub'), 1 - ss(2, 14, t));
  // 숲으로 걸어 들어가는 동안의 자막은 하나다(전에는 둘이 차례로 나왔다). 걷는 길의 가운데에 길게 머문다(park의 작업을 옮김)
  // 숲으로 들어가는 자막: 왼쪽 글자부터 나타나고, 사라질 때는 거꾸로 오른쪽 글자부터 지워진다(덩어리째 흐려지면 나타날 때와 짝이 맞지 않았다).
  // reveal()은 진행률이 줄면 오른쪽 글자부터 흐려지므로, 끝(C1_B)까지 남은 거리를 진행률로 주면 된다. 0.67은 모든 글자가 다 보이는 진행률이다
  const C1_A = walk(80), C1_B = walk(236), C1_IN = 46 * WALK_K, C1_OUT = 30 * WALK_K;
  if (reduce) show($('c1'), win(t, C1_A, C1_B, 12));
  else show($('c1'), t > C1_A && t < C1_B ? 1 : 0, Math.min((t - C1_A) / C1_IN, 0.67 * (C1_B - t) / C1_OUT));
  show($('c3'), inMap);

  // 4 지도: 번호표
  const labA = inMap;
  labels.style.visibility = labA < 0.01 ? 'hidden' : 'visible'; labels.style.opacity = labA; labels.style.pointerEvents = labA > 0.5 ? '' : 'none';
  labels.classList.toggle('has-hot', hoverTree >= 0 && inMap > 0.5);
  if (labA > 0.01) labEls.forEach((el, i) => { el.style.left = proj[i].x + 'px'; el.style.top = proj[i].y + 'px'; el.classList.toggle('hot', i === hoverTree && inMap > 0.5); el.tabIndex = labA > 0.5 ? 0 : -1; el.style.pointerEvents = labA > 0.5 ? 'auto' : 'none'; });
  // (지도에서 나무를 가리키면 그 나무에 윤곽선이 둘린다. 주변은 그대로 둔다. 원형 커서는 쓰지 않는다)
  // 6 시즌 화면: 위에는 시즌 한 줄, 아래에는 책 목록. 책은 스크롤을 따라 한 권씩 잎 사이에 놓인다
  fx.vis = null;
  if (si >= 0){
    if (shownSeason !== si) fillSeason(si);
    const a0 = A0(si), u = (t - a0) / REVEAL, leave = 1 - ss(a0 + HOLD + 2, a0 + HOLD + 22, t), arrive = ss(a0 - 26, a0 - 4, t);
    const hub = project(tmp.set(POS[si][0], 0.72 * TREE_K, POS[si][1])), base = arrive * leave * near;
    { const top = project(tmp.set(POS[si][0], 1.08 * TREE_K, POS[si][1])), bot = project(tmp.set(POS[si][0], -0.04, POS[si][1])), hw = (bot.y - top.y) * 0.5;      // 잡을 수 있는 영역 = 나무가 화면에서 차지하는 자리
      spin.rect = base > 0.6 ? {i: si, x: hub.x, hw, top: top.y, bottom: bot.y} : null; }
    show($('spinHint'), spin.used ? 0 : base * ss(0.62, 0.78, u));      // 책이 다 놓인 뒤에 한 번만 알려 준다
    show(seasonCap, base); show(shelf, base * ss(0.02, 0.14, u)); shelf.style.pointerEvents = base > 0.6 ? 'auto' : 'none';
    fx.vis = it => ss(it.th, it.th + 0.1, u) * leave * near;
  } else { spin.rect = null; fx.hover = fx.pick = null; show($('spinHint'), 0); show(seasonCap, 0); show(shelf, 0); shelf.style.pointerEvents = 'none'; }
  // 나무 돌리기의 여운, 그리고 처음 방향으로 돌아오기 (가까운 쪽으로 돈다)
  if (!spin.on && spin.i >= 0 && Math.abs(spin.vel) > 0.05){ trees[spin.i].rotation.y += spin.vel * 0.011; spin.vel *= Math.pow(0.9, dt * 60); spin.idle = 0; } else if (!spin.on) spin.idle += dt;
  trees.forEach((tr, i) => { if (i === spin.i && i === si && (spin.on || spin.idle < SPIN.wait || bookView.isOpen)) return;
    let d = tr.userData.rot0 - tr.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 1e-4) return;
    tr.rotation.y += reduce || Math.abs(d) < 0.002 ? d : d * Math.min(1, dt * SPIN.back); });
  // 책 자리: 보이기와 크기. 올려 둔 책(또는 목록에서 가리킨 책)은 들리고, 목록의 그 항목도 강조된다
  trees.forEach((tr, i) => { for (const f of tr.userData.fruits){ const u = f.userData; u.vis = i === si && fx.vis ? fx.vis(u.item) : 0;
    const cur = f.scale.x; f.scale.setScalar(Math.max(0.001, cur + (u.vis - cur) * Math.min(1, dt * 8))); } });
  const lifted = treeBooks.busy ? null : fx.hover || fx.pick, hl = lifted ? lifted.userData.item.k : -1;
  treeBooks.update(dt, now / 1000, si, lifted);
  if (hl !== shownHl){ shownHl = hl; shelfList.querySelectorAll('button').forEach((b, k) => b.classList.toggle('hl', k === hl)); }

  const jOn = t > 66; $('jump').style.opacity = jOn ? 1 : 0; $('jump').style.pointerEvents = jOn ? 'auto' : 'none'; $('jHome').tabIndex = $('jTop').tabIndex = jOn ? 0 : -1;
  dots.style.opacity = t > T_S0 - 10 ? 1 : 0; dots.style.pointerEvents = t > T_S0 - 10 ? 'auto' : 'none'; dotEls.forEach((el, i) => el.classList.toggle('on', i === si));
  requestAnimationFrame(frame);
}
cp.copy(shots.ENT.p); ct.copy(shots.ENT.t);
$('load').classList.add('done'); window.__ready = true;
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { shots = buildShots(); });      // 글꼴이 바뀌면 시즌 제목의 줄 수가 달라질 수 있다. 제목 높이에 맞춘 구도를 다시 잡는다
window.__books = {lib, treeBooks, grid, bookView, jumpTo, spin, fly, timeline: {T_S0, DESC, GROW, HOLD, LEAVE, T_LAST, T_TOP2, T_MAP},      // timeline = 덩굴 내비(scripts/grove-books/vine-nav.ts)가 읽는 스크롤 시간표
  pose: () => cp.toArray().map(v => +v.toFixed(3)), turn: i => trees[i].rotation.y - trees[i].userData.rot0, at: (i, k) => fruitScreen(trees[i].userData.byId['b' + k])};   // 콘솔에서 확인할 때 쓰는 손잡이
/* 첫 프레임 전에 셰이더를 미리 컴파일한다. 그러지 않으면 처음 화면에 나오는 순간에 컴파일해서 그 프레임이 멎는다.
   날리는 잎은 1번 나무에 처음 닿을 때 만들어져서, 숲으로 들어가 나무 앞에 서는 바로 그 순간에 걸렸다. 1번 나무 것만 미리 만든다(나머지는 같은 프로그램을 쓴다) */
try { const im = driftMake(0); im.visible = true; cam.layers.enableAll(); R.compile(scene, cam); im.visible = false; } catch (e) { console.warn(e); }
requestAnimationFrame(frame);
