<!-- repokeel:translation lang=ko source=README.md source-sha256=2de54bb0a7303ba59273375cf26a54a239a49baa70fb0547734323f8315a33aa -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

RepoKeel은 GitHub 저장소를 유지보수하는 CLI이자 코딩 에이전트용 스킬입니다. README의 오래된 명령을 찾고, 공개 푸시 전에 파일을 점검하거나, 에이전트가 프로젝트에 제안한 변경을 미리 볼 수 있습니다.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b></p>
<!-- /repokeel:langs -->

## 감사가 찾아내는 문제

[예제 README](examples/quick-start-drift/README.md#quick-start)는 새 기여자에게 `npm run dev`를 실행하라고 안내합니다. 하지만 [package.json](examples/quick-start-drift/package.json)에는 `start`만 정의되어 있습니다. RepoKeel은 누군가 명령을 실행하기 전에 해당 줄을 표시합니다. README의 명령을 `npm run start`로 바꾸면 프로젝트에 정의된 스크립트와 일치합니다.

![README.md에서 npm run dev를 npm run start로 바꿔 package.json의 스크립트와 일치시킵니다.](assets/quick-start-drift.svg)

## 빠른 시작

Git과 Node.js 20 이상이 있으면 복제한 저장소에서 README 검사를 바로 실행할 수 있습니다. 의존성을 설치하거나 프로젝트 스크립트를 실행할 필요가 없습니다.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

`README.md:13`의 `README_MISSING_PACKAGE_SCRIPT`를 확인하세요. 자신의 프로젝트를 검사하려면 예제 경로를 로컬 체크아웃 경로로 바꾸세요. 스크립트에서 쓰려면 `--json`을, 경고가 있으면 검사에 실패하도록 하려면 `--strict`를 추가하세요.

## 자신의 프로젝트에서 사용하기

| 필요한 작업 | 제공하는 결과 |
| --- | --- |
| [첫 공개 푸시 준비하기](docs/using-repokeel.md#check-files-before-a-public-push) | 작업 트리, 스테이징된 파일, 최신 커밋에서 비공개 경로나 자격 증명을 확인합니다. 보고서에서는 일치하는 값을 가립니다. |
| [저장소 구성 또는 복구하기](docs/using-repokeel.md#preview-and-apply-fixes) | 제안된 README, 프로젝트 규정, 워크플로 파일을 `.repokeel/preview/`에서 검토합니다. 계획을 적용하면 기존 규정 파일을 유지하고 교체하는 파일을 백업합니다. |
| [풀 리퀘스트 준비하기](docs/using-repokeel.md#draft-a-pull-request) | 커밋 메시지를 검사하고 실행한 검사와 건너뛴 검사를 담은 PR 본문 초안을 만듭니다. 푸시하고 PR을 여는 시점은 사용자가 결정합니다. |
| [풀 리퀘스트 감사와 주간 검사 실행하기](docs/github-audit.md) | 저장소 읽기 전용 권한으로 GitHub Actions 작업 요약을 받습니다. 보고 모드로 시작하고 팀이 준비되면 강제 적용으로 전환하세요. |

CLI의 전체 기능을 쓰려면 **pnpm 10.33.0**을 먼저 설치하세요. RepoKeel 체크아웃에서 `../my-project`를 대상 프로젝트 경로로 바꿔 감사를 실행하세요.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**코딩 에이전트를 사용하나요?** [RepoKeel 스킬](packages/repokeel/SKILL.md), 대상 체크아웃, 다음과 같은 요청을 전달하세요.

> 첫 공개 푸시 전에 이 체크아웃을 감사해 주세요. 우선 처리할 문제를 최대 세 개까지 파일 경로와 함께 보여 주세요. 수정 내용을 미리 보여 주고, 프로젝트 파일을 변경하거나 풀 리퀘스트를 열기 전에 제 검토를 기다려 주세요.

다음 저장소 검토 때 쉽게 찾도록 GitHub의 **Star** 버튼으로 RepoKeel을 저장해 두세요.

## 아키텍처

CLI는 프로젝트 파일을 읽습니다. 감사는 여섯 영역의 발견 사항을 보고합니다. 플래너는 검토할 변경안을 준비하고, 적용기는 요청을 받으면 파일에 씁니다. [패키지 아키텍처](docs/architecture.md) · [명령 참조](packages/repokeel/references/cli-commands.md)

## 상태 및 제한 사항

워크플로 파일은 CI가 설정되어 있음을 보여 줍니다. 검증하려는 커밋의 워크플로 실행 결과를 확인하세요. [버전](package.json) · [CI 실행 결과](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [테스트](packages/core/test/)

## 문서

[작업 안내서](docs/using-repokeel.md) · [README 구성과 접근성 높은 시각 자료](docs/section-contract.md) · [GitHub 워크플로 예제](examples/workflows/repokeel-audit.yml) · [보안 보고서 검토](docs/security-reports.md)

## 기여하기

[기여 안내](CONTRIBUTING.md) · [행동 강령](CODE_OF_CONDUCT.md) · [보안 문제 신고](SECURITY.md)

## 라이선스

[MIT](LICENSE). Marcos de Castro가 유지보수합니다. [라이선스 및 저자 표기](docs/license-and-credit.md) · [RepoKeel 인용하기](CITATION.cff)

이 페이지는 영어 README([README.md](README.md))의 번역본입니다. 두 내용이 다를 경우 영어 README가 우선합니다.
