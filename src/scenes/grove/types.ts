/** 숲길 장면의 바깥 약속(페이지가 넘기는 데이터와 받는 콜백) */
import type { Frame } from './camera';

export interface GroveBook {
  title: string;
  author: string;
  isbn?: string;
  date: string;
  /** 시즌 안에서 몇 번째 모임인가(1부터) */
  meeting: number;
}

export interface GroveSeason {
  no: number;
  theme: string;
  books: GroveBook[];
}

export interface GroveOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  seasons: GroveSeason[];
  /**
   * 'perch'(기본): 책이 나무에 놓인다. 누르면 onPick으로 알린다.
   * 'none': 3D에는 나무·풀·숲만 둔다(책은 페이지의 DOM이 맡거나 없다).
   */
  showcase?: 'none' | 'perch';
  /**
   * v7: 숲을 풍성하게. 꽃·덤불·돌·떨어지는 잎·나비, 시즌마다 다른 빛과 하늘,
   * 끝에서 흙길과 물가가 보이는 넓은 뷰.
   */
  rich?: boolean;
  /** 'seasonal': 시즌마다 수종·잎 색·잎의 양이 다른 나무(모임이 열린 계절을 따른다). 기본은 초록 위주의 나무 */
  canopy?: 'seasonal';
  /** 'tale'(v7-B): 단계진 명암과 윤곽선의 그림책 표현 */
  look?: 'real' | 'tale';
  /** showcase:'perch'에서 가지 위의 책을 눌렀을 때. season은 1부터, index는 시즌 안의 순서(0부터) */
  onPick?(season: number, index: number): void;
  /**
   * v8: 가지 위의 책을 어떻게 놓을지.
   * size: 책 크기 배율(기본 1.7). arrange 'branch'(기본)는 가지 위 서로 먼 자리,
   * 'row'는 수관 앞면에 왼쪽부터 모임 순서대로.
   */
  perch?: {
    size?: number;
    /** 'crown'(v10): 수관 겉에 고르게 */
    arrange?: 'branch' | 'row' | 'crown';
    /** v10: 책이 나무에서 내려와 밑동 앞에 읽은 순서대로 크게 늘어선다. 숲길에서는 열 그루 모두 늘어서 있다 */
    display?: boolean;
  };
  /**
   * v8: 숲길 파노라마. 항공뷰 뒤에 setWalk로 눈높이 숲길로 내려오고, 좌우로 끌어 시즌 나무를 옮겨 본다.
   * 켜면 항공뷰에서 나무를 눌러도 내려가지 않고 onTreePick으로 알린다.
   */
  stroll?: boolean;
  /** 파노라마에서 가운데 온 시즌(1부터). 파노라마가 아니면 0 */
  onStroll?(season: number): void;
  /** stroll일 때 항공뷰에서 누른 나무의 시즌(1부터) */
  onTreePick?(season: number): void;
  /**
   * 'pin'(기본): 장면을 화면에 고정하고 그동안의 스크롤을 진행률로 쓴다.
   * 'external'(v6): 고정하지 않는다. 페이지가 setProgress로 진행률을 넘긴다.
   */
  drive?: 'pin' | 'external';
  /** 시즌 나무를 화면 어디에 둘지(showcase:'none'에서 버전마다 다르게) */
  frame?: Frame;
  /** 카메라가 머무는 시즌(1부터)과 그 시즌 나무가 자란 정도(0~1). 항공뷰에서는 season = 0 */
  onProgress?(season: number, growth: number): void;
  /** 항공뷰에서 마우스가 올라간 나무의 시즌(없으면 0) */
  onHoverTree?(season: number): void;
  /** 나무로 내려갔으면 그 시즌, 숲으로 돌아왔으면 0 */
  onDive?(season: number): void;
  /** 항공뷰에서 시즌 나무가 화면 어디에 있는지(CSS px). 항공뷰가 아니면 null */
  onMarkers?(points: { x: number; y: number }[] | null): void;
}
