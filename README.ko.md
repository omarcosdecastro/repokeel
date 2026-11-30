<!-- repokeel:translation lang=ko source=README.md source-sha256=2a8d42f867d6825de7cbcfbed31758976c6035d1e79a8de4b94522eaa9c01322 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> 이 페이지는 영어 README([README.md](README.md))의 번역본입니다. 두 내용이 다를 경우 영어 README가 우선합니다.

# RepoKeel

> RepoKeel은 GitHub 저장소의 파일을 근거로 프로젝트를 점검합니다. 유지보수자는 README, 프로젝트 지침, CI 워크플로의 변경안을 적용하기 전에 검토할 수 있습니다.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="파일 점검부터 변경안 검토와 적용까지의 예시 흐름" width="100%" />
</div>

## 빠른 시작

Node.js 20 이상과 pnpm 10.33.0을 사용하세요. 터미널에서 이 저장소에 포함된 예제 프로젝트를 점검하세요.

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

JSON 보고서는 여섯 영역의 점수와 점검 결과 목록인 `findings`를 제공합니다. 관련 파일을 확인할 수 있으면 각 항목에 표시합니다.

## 주요 기능

RepoKeel 디렉터리에서 이 명령을 실행하세요. 다른 프로젝트를 선택하려면 `--path DIR`를 추가하세요.

| 작업 선택 | 명령 |
| --- | --- |
| 프로젝트와 문서 점검 | `pnpm repokeel audit` |
| README 링크, 이미지, 가독성 점검 | `pnpm repokeel readme check` |
| 제안된 파일 미리 보기 | `pnpm repokeel apply --preview` |
| 공유할 때 공개될 수 있는 정보 점검 | `pnpm repokeel share check` |

## 아키텍처

CLI가 프로젝트 파일에서 근거를 수집하고 플래너가 이를 바탕으로 변경안을 만듭니다. `apply --preview`는 초안을 `.repokeel/preview/`에 저장합니다. 검토 후 `apply --write`를 실행하면 대상 프로젝트를 갱신하고 교체할 파일을 백업합니다.

## 상태 및 제한 사항

[0.1.0](package.json) · [라이선스 MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [테스트](packages/core/test/)

워크플로 파일이 있으면 CI가 설정되어 있다는 뜻입니다. 특정 커밋의 검사 통과 여부는 해당 워크플로 실행 결과에서 확인하세요. GitHub 설정과 풀 리퀘스트를 점검하려면 대상 저장소에 접근할 권한이 필요합니다.

## 문서

- [CLI 명령과 파일 변경 범위](packages/repokeel/references/cli-commands.md)
- [README 구성과 접근성 높은 시각 자료](docs/section-contract.md)
- [에이전트 스킬과 사용 절차](packages/repokeel/SKILL.md)
- [패키지 아키텍처](docs/architecture.md)

## 기여하기

[기여 안내](CONTRIBUTING.md) · [행동 강령](CODE_OF_CONDUCT.md) · [보안 문제 신고](SECURITY.md)

## 라이선스

[MIT](LICENSE). Marcos de Castro가 프로젝트를 관리합니다.
