import { defineConfig } from 'astro/config';

export default defineConfig({
  server: { port: 4321 },
  vite: {
    // 3D 장면이 나중에(동적 import로) 부르는 의존성을 미리 최적화한다.
    // 빠뜨리면 개발 서버가 처음 불러오는 순간 다시 최적화하면서 "Outdated Optimize Dep"(504)로 모듈 로드가 실패한다.
    optimizeDeps: {
      include: ['three', '@dgreenheck/ez-tree'],
    },
  },
});
