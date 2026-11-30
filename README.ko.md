<!-- repokeel:translation lang=ko source=README.md source-sha256=f7e4c93d46695c0b8df2798a04c3b31b87b69ec2639133cfff7dc70d1f07b9b7 -->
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

## 작업 선택

RepoKeel을 체크아웃한 디렉터리에서 명령을 실행하세요. `REPO`에는 대상 프로젝트의 로컬 체크아웃 절대 경로를 지정하세요.

| 작업 | 시작 방법 |
| --- | --- |
| 파일을 변경하지 않고 로컬 체크아웃 감사하기 | `pnpm repokeel audit --path "${REPO:?}"` |
| 제안된 수정 사항 검토하기 | `pnpm repokeel apply --path "${REPO:?}" --preview` |
| 커밋 메시지 검사하기 | `pnpm repokeel commit check --path "${REPO:?}"` |
| 테스트 결과를 바탕으로 풀 리퀘스트 초안 작성하기 | [풀 리퀘스트 작성 방법(영어)](docs/using-repokeel.md#draft-a-pull-request) |
| GitHub에서 매주 감사 실행하기 | [GitHub 감사 설정(영어)](docs/github-audit.md) |

[작업 안내서(영어)](docs/using-repokeel.md)에는 명령과 에이전트에게 요청할 때 쓸 예시가 있습니다.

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

[라이선스 및 저자 표기(영어)](docs/license-and-credit.md)를 참고하세요. RepoKeel을 인용할 때는 [CITATION.cff](CITATION.cff)를 사용할 수 있습니다.
