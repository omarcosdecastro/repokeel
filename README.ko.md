<!-- repokeel:translation lang=ko source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

저장소를 공개하기 전에 빠른 시작 문서에서 존재하지 않는 스크립트를 호출하는 명령을 찾고, 파일에 비공개 데이터가 있는지 확인하고, CLI나 코딩 에이전트로 수정안을 검토할 수 있습니다. **모든 저장소 감사에 양자내성암호 전환을 위한 암호 사용 현황 조사가 포함됩니다.**

[빠른 시작](#빠른-시작) · [프로젝트에 추가](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b></p>
<!-- /repokeel:langs -->

## 빠른 시작

Git과 Node.js 20 이상으로 README 점검을 실행해 보세요. 이 점검은 README와 패키지 매니페스트를 직접 읽습니다.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

`README.md:13`에서 `README_MISSING_PACKAGE_SCRIPT` 경고가 표시됩니다. [예제 README](examples/quick-start-drift/README.md#quick-start)는 `npm run dev`를 안내합니다. [package.json](examples/quick-start-drift/package.json)에는 `start` 스크립트가 정의되어 있습니다. 올바른 명령은 `npm run start`입니다.

![package.json의 스크립트에 맞게 README.md의 npm run dev를 npm run start로 바꾸세요.](assets/quick-start-drift.svg)

자신의 저장소를 점검하려면 `--path`에 로컬 체크아웃 경로를 지정하세요. 구조화된 출력은 `--json`으로 얻습니다. 경고가 나올 때 점검을 실패로 처리하려면 `--strict`를 추가하세요.

## 자신의 프로젝트에서 RepoKeel 사용하기

[프로젝트에 RepoKeel을 추가하려면](docs/project-integration.md) `tools/repokeel`에 Git 서브모듈로 두세요. 팀에서 검토한 커밋으로 서브모듈을 고정하면 모두 같은 버전을 사용할 수 있습니다.

한 번만 감사하려면 위에서 복제한 RepoKeel 디렉터리에서 **pnpm 10.33.0**으로 전체 CLI를 실행하세요. `../my-project`를 프로젝트의 로컬 체크아웃 경로로 바꾸세요.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### 양자내성암호 전환 계획

오늘 수집된 통신 데이터는 몇 년 뒤에도 민감할 수 있습니다. 팀에서 관리하는 TLS와 SSH 설정부터 살펴보세요. 기본 감사는 발견한 암호 사용 흔적과 점검 범위의 누락을 보고합니다. 파일, 줄 번호, 알고리즘을 보려면 다음 명령을 실행하세요.

```sh
pnpm repokeel pqc check --path ../my-project
```

지원되는 NGINX 또는 OpenSSH 설정 조각에서는 `pqc migrate`로 하이브리드 키 교환으로의 변경을 미리 볼 수 있습니다. 파일을 쓰려면 검토한 파일의 해시가 필요합니다. 배포 전에 스테이징 환경에서 실제로 협상된 알고리즘을 확인하세요. [전환 가이드와 검증 명령](packages/repokeel/references/post-quantum.md)

### 코딩 에이전트와 함께 사용하기

프로젝트 루트에서 스킬 파일을 미리 확인하세요. [코딩 어시스턴트를 선택하거나](docs/project-integration.md#preview-and-install-the-project-skill) [봇에 검토를 맡길 수 있습니다](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant). 미리 보기를 확인한 뒤 `--yes`를 추가하세요.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

에이전트에게 [RepoKeel 스킬](packages/repokeel/SKILL.md)을 직접 알려 줄 수도 있습니다. 프로젝트의 체크아웃 경로를 지정하고 다음과 같이 요청하세요.

> 처음으로 공개 저장소에 푸시하기 전에 이 체크아웃을 감사해 줘. 우선순위가 높은 지적 사항을 최대 세 개까지 파일 경로와 함께 보여 줘. 수정안을 미리 보여 주고, 내가 검토할 때까지 프로젝트 파일을 수정하거나 풀 리퀘스트를 열지 말아 줘.

### 할 수 있는 일

- [첫 공개 푸시 전에 파일 점검하기](docs/using-repokeel.md#check-files-before-a-public-push). `share check`는 작업 트리, Git 인덱스, HEAD에서 지원하는 비공개 데이터 패턴을 찾습니다. 감지한 값은 출력에서 가립니다. 이전 커밋은 별도로 검토하세요.
- [저장소 수정안 미리 보기](docs/using-repokeel.md#preview-and-apply-fixes). `.repokeel/preview/`에서 README, 저장소 운영 규칙 파일, 워크플로의 변경안을 검토하세요. 계획을 적용할 때 RepoKeel은 기존 운영 규칙 파일을 보존하고 교체하는 파일을 백업합니다.
- [풀 리퀘스트 준비하기](docs/using-repokeel.md#draft-a-pull-request). 커밋 메시지를 점검하고 실행한 점검과 건너뛴 점검을 담은 PR 본문을 작성하세요. PR을 연 뒤에는 [`pr next`](docs/pr-decisions.md)로 대기 이유나 다음에 할 일을 확인하세요.
- [GitHub Actions로 주기적 감사 실행하기](docs/github-audit.md). 풀 리퀘스트 또는 예약 실행의 작업 요약을 확인할 수 있습니다. [커밋에 고정된 읽기 전용 예시 워크플로](examples/workflows/repokeel-audit.yml)를 보고 모드에서 먼저 실행해 보세요.

GitHub의 **Star** 버튼을 누르면 다음 저장소 검토 때 RepoKeel을 다시 찾기 쉽습니다.

### 보안 관련 변경 검토하기

- [워크플로 변경 비교하기](docs/security-reports.md#compare-committed-workflow-configurations). `security review`는 지정한 Git 리비전 두 개를 오프라인으로 비교해 변경 가능한 액션 참조와 광범위한 쓰기 권한을 찾습니다. 새로 발견된 항목, 계속 남아 있는 항목, 더 이상 나타나지 않는 항목을 구분합니다. [읽기 전용 PR 검토 워크플로](docs/github-audit.md#review-security-changes-in-pull-requests)도 사용할 수 있습니다.
- [SARIF 보고서 읽기](docs/security-reports.md#review-an-existing-security-report). `security summarize --file`은 기존 보고서를 로컬에서 읽고 결과 목록이 비어 있는 경우와 스캐너 실행에 실패한 경우를 구분합니다. 원본 보고서는 비공개 위치에 보관하세요.
- [CodeQL로 JavaScript 또는 TypeScript 검사하기](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). 요건을 충족하는 프로젝트는 선택 사항인 워크플로를 사용해 GitHub 호스팅 러너에서 CodeQL을 실행할 수 있습니다. RepoKeel은 생성된 보고서를 요약합니다.

PR을 검토할 때 두 커밋의 전체 SHA와 제안된 리비전에서 실행한 점검을 기록하세요. 지적 사항과 수정 제안은 사람이 검토합니다. 애플리케이션 코드의 지적 사항은 영향을 받는 리비전에서 확인하세요.

## 문서

[작업별 사용 안내](docs/using-repokeel.md) · [README 섹션과 접근성을 고려한 그림](docs/section-contract.md)

### 아키텍처

CLI는 체크아웃을 여섯 영역으로 나눠 감사하고 변경안을 만듭니다. 요청하면 변경안을 적용합니다. [패키지 구성](docs/architecture.md) · [명령 참고 문서](packages/repokeel/references/cli-commands.md)

### 상태와 한계

확인할 커밋에 해당하는 CI 실행을 확인하세요. [버전](package.json) · [CI 결과](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [테스트](packages/core/test/)

### 기여하기

[기여 안내](CONTRIBUTING.md) · [행동 강령](CODE_OF_CONDUCT.md) · [보안 문제 신고하기](SECURITY.md)

### 라이선스

[MIT](LICENSE). Marcos de Castro가 RepoKeel을 유지 관리합니다. [라이선스 및 크레딧](docs/license-and-credit.md) · [RepoKeel 인용하기](CITATION.cff)

이 페이지는 영어 README([README.md](README.md))의 번역본입니다. 두 내용이 다를 경우 영어 README가 우선합니다.
