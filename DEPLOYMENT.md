# 게시 및 배포

이 프로젝트의 소스는 [khmn0603hial/WorldConqueror](https://github.com/khmn0603hial/WorldConqueror), 실행 사이트는 [GitHub Pages](https://khmn0603hial.github.io/WorldConqueror/)를 사용한다.

## 자동 배포 흐름

1. 최신 `main` 변경을 확인하고 반영한다.
2. 변경한 소스와 `public/world.json`을 커밋한다. 지도 생성 규칙을 바꿨다면 지도도 재생성한다.
3. `main`에 push하면 `.github/workflows/deploy.yml`이 실행된다.
4. Node 테스트, 공간 데이터 검증, TypeScript 검사, Pages용 빌드가 성공하면 배포한다.
5. Actions의 `github-pages` 환경에서 배포 성공을 확인하고 실제 사이트를 연다.

Pull request에서는 같은 검증을 실행하되 배포하지 않는다. `workflow_dispatch`로 `main`을 선택해 수동 재배포할 수 있다.

## 빌드 구분

| 용도 | 명령 | 출력 | 기본 경로 |
| --- | --- | --- | --- |
| 로컬 게임 | `npm run build` | `dist/` | `./` |
| GitHub Pages | `npm run build:pages` | `dist-pages/` | `/WorldConqueror/` |

저장소 설정의 **Settings → Pages → Source**는 **GitHub Actions**여야 한다. 프로젝트를 다른 이름의 저장소로 옮길 때 `vite.config.ts`의 Pages base 경로도 수정한다.

## 인증과 소스 관리

- 저장소에 쓰기 권한이 있는 계정으로 Git에 로그인한다. 여러 계정을 사용한다면 이 저장소에 `khmn0603hial` 계정을 선택한다.
- 토큰·비밀번호를 저장소, Git remote URL, `.env` 예제에 넣지 않는다.
- `dist/`, `dist-pages/`, `node_modules/`, `.venv/`, `.cache/`, `test-results/`는 커밋하지 않는다. 배포 산출물은 Actions artifact로 전달한다.
- 지도 파생 데이터의 GPL-3.0 원본 라이선스와 재생성 코드를 유지한다.
- `main`에 대한 일반 push를 사용한다. 원격 변경을 강제로 덮어쓰지 않는다.

설정 근거: [Vite의 GitHub Pages 배포 안내](https://vite.dev/guide/static-deploy.html#github-pages), [GitHub Pages의 사용자 지정 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
