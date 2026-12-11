<!-- repokeel:translation lang=ko source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**사용자가 막히기 전에 설치 및 설정 안내에서 오류를 찾아보세요.** RepoKeel은 README의 내용을 저장소 파일과 대조합니다. CLI나 코딩 에이전트로 수정안을 미리 확인하고, GitHub Actions에서 읽기 전용 감사를 실행할 수 있습니다.

[빠른 시작](#빠른-시작) · [주요 기능](#주요-기능) · [작동 방식](#작동-방식) · [코딩 에이전트](#코딩-에이전트) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b></p>
<!-- /repokeel:langs -->

## 빠른 시작

Git과 Node.js 20 이상을 사용해 실제로 문서와 설정이 다른 곳을 찾아보세요. 검사 중에는 패키지를 설치하거나 예제 프로그램을 실행하지 않습니다.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

`README_MISSING_PACKAGE_SCRIPT`가 표시되고 문제 위치가 `README.md:13`으로 나오면 예상대로 작동한 것입니다. [예제 문서](examples/quick-start-drift/README.md#quick-start)에는 `npm run dev`를 실행하라고 적혀 있지만, [매니페스트](examples/quick-start-drift/package.json)에 정의된 스크립트는 `start`입니다. 문서의 명령을 `npm run start`로 바꾸고 검사를 다시 실행하세요.

![매니페스트에 정의된 스크립트는 start입니다. README에서 npm run dev를 npm run start로 바꿉니다.](assets/quick-start-drift.svg)

**내 저장소에서 테스트하려면** `examples/quick-start-drift`를 저장소 경로로 바꾸세요. 스크립트에서 결과를 처리하려면 `--json`을 추가하세요. 경고가 발생해도 검사를 실패로 처리하려면 `--strict`를 추가하세요.

## 주요 기능

| 작업 | RepoKeel로 확인할 수 있는 내용 |
| --- | --- |
| [README 개선](docs/section-contract.md) | 누락된 스크립트, 목적지가 불분명한 링크, 접근성 문제를 찾습니다. 프로젝트 파일을 바탕으로 만든 새 레이아웃을 미리 볼 수 있습니다. |
| [공개 저장소로 푸시 준비](docs/using-repokeel.md#check-files-before-a-public-push) | 작업 트리의 파일, 스테이징한 파일, HEAD에서 비공개 데이터로 의심되는 패턴을 찾습니다. `share push-check`로 푸시할 대상과 커밋을 확인할 수 있습니다. |
| [보안 관련 변경 사항 검토](docs/security-reports.md) | 두 커밋을 비교해 워크플로에서 새로 나타나거나 사라진 위험을 보여 줍니다. [스캐너 검사 범위](docs/security-reports.md#record-scanner-coverage)에서 실행 완료, 입력 누락, 실행 실패를 구분할 수 있습니다. |
| [PR 검토 진행](docs/pr-decisions.md) | `pr next`가 검토를 가로막는 원인을 설명하고 다음에 할 일을 제안합니다. 병합 여부는 사람이 결정합니다. |

**저장소를 감사할 때마다 양자내성암호 전환 준비 상태를 점검합니다.** 코드와 설정에서 암호 기술을 사용한 흔적을 찾고 어떤 파일을 검사했는지 확인하세요. `pqc check`로 해당 파일과 줄 번호를 확인할 수 있습니다. 지원되는 NGINX 및 OpenSSH 설정에서는 `pqc migrate`로 하이브리드 키 교환을 적용할 때 달라지는 내용을 미리 볼 수 있습니다. 스테이징 환경에서 실제로 협상된 알고리즘을 확인하세요. [전환 가이드](packages/repokeel/references/post-quantum.md)

## 작동 방식

![감사 후 미리 보기를 생성하고 초안을 검토한 다음 변경 사항을 적용하세요.](assets/review-flow.svg)

1. **감사.** RepoKeel이 체크아웃한 파일을 읽고 여섯 가지 항목에 점수를 매깁니다. 심각도가 가장 높은 문제와 수정 제안부터 확인하세요.
2. **미리 보기.** `.repokeel/preview/`에서 README, 거버넌스 문서, 워크플로 파일의 초안을 확인하고 원본과 비교하세요.
3. **적용.** 검토를 마친 후 `apply --write`를 실행하면 RepoKeel이 변경 계획을 다시 만듭니다. 기존 거버넌스 파일은 유지하고 교체할 파일은 미리 백업합니다. [파일 쓰기 방식 확인](docs/using-repokeel.md#preview-and-apply-fixes)

## 내 프로젝트에서 RepoKeel 사용하기

RepoKeel을 복제한 디렉터리에서 **pnpm 10.33.0**으로 다음 명령을 실행하세요. `../my-project`를 프로젝트를 체크아웃한 경로로 바꾸세요.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

전체 보고서를 보려면 `--top 3`을 생략하세요. 반복해서 검토하려면 [읽기 전용 GitHub Action을 추가](examples/workflows/repokeel-audit.yml)하고 풀 리퀘스트가 있을 때나 정해진 일정에 따라 실행하도록 설정하세요.

## 코딩 에이전트

코딩 도우미에 [RepoKeel 스킬](packages/repokeel/SKILL.md)과 검토할 프로젝트의 작업 사본을 제공하세요. 다음과 같이 요청해 보세요.

> 이 작업 사본을 감사해 주세요. 우선순위가 가장 높은 문제 세 가지를 파일 경로와 수정 제안과 함께 알려 주세요. 어떤 검사를 건너뛰었는지도 알려 주세요. 제가 검토할 때까지 파일을 수정하거나 PR을 열지 말고 기다려 주세요.

팀에서 설정을 공유하려면 [프로젝트에 사용할 RepoKeel 버전을 고정](docs/project-integration.md#pin-the-checkout)하세요. 그런 다음 프로젝트 루트에서 다음 명령으로 설치 내용을 미리 확인하세요.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

Codex, Claude Code, Cursor, Gemini CLI 등에서 [사용할 호스트를 선택](docs/project-integration.md#preview-and-install-the-project-skill)하세요. 경로를 확인한 후에 `--yes`를 추가하세요. [봇에 검토 맡기기](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [에이전트 참고 자료](llms.txt)

## 현재 상태와 한계

정적 검사로는 실행 시점의 동작을 놓칠 수 있습니다. [이전 커밋](docs/using-repokeel.md#check-unpublished-commits)은 별도로 검토하세요. 스캐너 보고서 원본은 비공개로 유지하세요. 사용할 커밋의 [CI 결과](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml)를 확인하세요.

[작업별 가이드](docs/using-repokeel.md) · [CLI 참고 자료](packages/repokeel/references/cli-commands.md) · [아키텍처](docs/architecture.md) · [채점 방식](docs/scoring.md)

## 기여하기

[기여 가이드](CONTRIBUTING.md) · [행동 강령](CODE_OF_CONDUCT.md) · [보안 문제 신고](SECURITY.md)

RepoKeel로 안내 문서에서 오류를 찾았다면 나중에 다시 찾기 쉽도록 저장소에 별표를 남기거나 [문제를 재현할 수 있는 예제를 공유](CONTRIBUTING.md)해 주세요.

## 라이선스

[MIT](LICENSE). Marcos de Castro가 유지 관리합니다. [라이선스 및 기여자 표기](docs/license-and-credit.md) · [RepoKeel 인용 방법](CITATION.cff)
