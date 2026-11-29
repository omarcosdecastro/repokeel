<!-- repokeel:translation lang=ko source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> 이 페이지는 영어 README([README.md](README.md))의 번역본입니다. 두 내용이 다를 경우 영어 README가 우선합니다.

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel, README가 코드에 대해 정직하도록 지키는 저장소 운영체제" width="100%" />
</div>

# RepoKeel

> 저장소 운영체제: GitHub 저장소를 만들고, 정리하고, 증명하고, 공개하고, 성숙시킵니다. 홈페이지가 코드에 대해 거짓말을 하게 두지 않습니다.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="라이선스: MIT, 버전: 0.1.0, CI: GitHub Actions, 테스트: 포함" />
</div>

## 왜

- **정직한 홈페이지**: README가 검증되지 않은 주장, 근거 없는 배지, 존재하지 않는 기능을 내세우지 못하게 합니다.
- **6계층 통합**: 흩어진 단일 목적 도구를 정체성, 콘텐츠, 신호, 거버넌스, 아키텍처, 수명 주기를 다루는 하나의 엔진으로 바꿉니다.
- **에이전트 중심 거버넌스**: AI 코딩 도우미에게 엄격한 실행 범위, 결정적인 미리보기, 기계가 읽을 수 있는 계약을 제공합니다.

## 빠른 시작

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## 하는 일

RepoKeel은 모든 GitHub 저장소를 6개의 아키텍처 계층으로 평가하고, 과장 없는 점수표와 자동 수정 계획을 바로 제공합니다.

```text
Composite Health Score: 100/100 (Stage: PUBLIC)

  Identity             [██████████] 100/100
  Content              [██████████] 100/100
  Signal & Trust       [██████████] 100/100
  Governance           [██████████] 100/100
  Architecture         [██████████] 100/100
  Lifecycle            [██████████] 100/100

Audit Findings (0):
  ✓ All 6 layers pass without any findings.
```

### RepoKeel이 참고한 선행 사례

- **oil-oil/beautify-github-readme**: README 전체 또는 자산만 먼저 미리 보는 모델을 가져와, 순수 SVG와 검색 가능한 Markdown을 분리했습니다.
- **RichardLitt/standard-readme**: 표준 12개 섹션 순서와 간결한 섹션 구성을 가져왔습니다.
- **othneildrew/Best-README-Template**: 문제 제시에서 빠른 시작까지 이어지는 효과적인 구조를 가져왔습니다.
- **kefranabg/readme-md-generator**: 패키지 매니페스트와 Git 상태에서 근거를 자동으로 모으는 방법을 가져왔습니다.
- **badges/shields**: 배지에는 실제 출처가 있어야 한다는 기준을 세우고, 근거 없는 배지를 금지했습니다.
- **joelparkerhenderson/github-special-files-and-paths**: 거버넌스 파일의 표준 위치를 정했습니다.
- **cncf/project-template**: 커뮤니티 거버넌스의 성숙도 단계(MAINTAINERS, ADOPTERS, CONTRIBUTOR_LADDER)를 만들었습니다.
- **microsoft/repo-templates**: 프로젝트 유형별로 템플릿을 재사용하는 방법을 가져왔습니다.
- **pnpm / turborepo / nx**: 모노레포의 워크스페이스 경계, 모듈형 패키지 구조, 조율된 빌드를 가져왔습니다.
- **renovatebot/renovate**: 의존성 자동 그룹화와 정기적인 lockfile 관리를 표준화했습니다.
- **changesets/changesets**: 검증 가능하고 사람이 작성하는 변경 기록과 조율된 시맨틱 버저닝을 정했습니다.

## 아키텍처

```text
repokeel/
├── packages/
│   ├── cli/          # Executable 'repokeel' binary and terminal interface
│   ├── core/         # Project detector, audit engine, scorecard calculator, planner
│   ├── content/      # 12-section README contract, markdown assembler, jargon filter
│   ├── governance/   # File matrix by stage (seed -> public -> community -> governed)
│   ├── identity/     # Pure SVG hero, proof-strip, and section-rule generators
│   ├── lifecycle/    # GitHub Actions workflows, Renovate, Changesets configs
│   ├── presets/      # Blueprint presets (seed, library, app, monorepo, profile, docs)
│   └── repokeel/     # Agent skill: SKILL.md, references, scripts (folder = skill name)
├── examples/
│   └── demo-lib/     # Reference library generated with RepoKeel at stage 'public'
└── docs/             # Technical specifications (Architecture, Section Contract, Scoring)
```

## 사용법

```bash
# Scaffold a new library repository
repokeel init --preset library --stage public

# Audit repository health with optional JSON output
repokeel audit
repokeel audit --json

# Inspect proposed modifications without modifying disk
repokeel plan

# Preview changes in .repokeel/preview/ before writing
repokeel apply --preview

# Apply changes directly to workspace
repokeel apply --write

# Generate deterministic SVG identity assets
repokeel identity --out ./assets

# Offload bloated README sections into docs/
repokeel docs sync --write

# Check README clarity: plain language, alt text, first screen, badge walls
repokeel readme check

# Make the 1280x640 link-preview card (upload it in Settings > Social preview)
repokeel identity social

# Read-only GitHub settings check: About box, security reporting, rulesets, releases
repokeel github check --repo owner/name

# Before contributing to someone else's repository: rules, AI policy, duplicates, fork sync
repokeel contrib check --repo owner/name --issue 123 --body-out pr-body.md

# Lint commit messages (Conventional Commits and DCO when the repository asks for them)
repokeel commit check

# At most 3 priorities for today from git and GitHub state; next morning: repokeel brief check
repokeel brief --write

# README in other languages: English stays the source; each translation records what it translates
repokeel i18n add --recommended   # pt-BR, fr, es, de, zh-CN, ja, ko, marked not translated yet
repokeel i18n stamp --all         # after translating; then repokeel i18n check

# Before the first push: agent files, SKILL.md, llms.txt, pinned actions, translations,
# invisible characters, private files, home paths, secrets and your private terms
repokeel share check

# Link the RepoKeel skill into the AI tools you have installed (prints the plan without --yes)
repokeel skill install --yes
```

| 영역 | 용도 | 주요 명령 |
| :--- | :--- | :--- |
| Build | 근거를 바탕으로 저장소를 만들거나 다시 설계 | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | 변경 후에도 문서, codemap, 의존성을 정확하게 유지 | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | 릴리스를 내고 풀 리퀘스트를 진행(병합은 하지 않음) | `release check`, `commit check`, `pr next` |
| Guard | 잘못된 공개와 약한 설정을 차단 | `preflight`, `github check`, `gate` |
| Contribute | 다른 사람의 저장소에 보낼 풀 리퀘스트 준비 | `contrib check` |
| Share | 로컬 프로젝트를 공개 저장소로 안전하게 올릴 준비 | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## 설정

| 옵션 | 타입 | 기본값 | 설명 |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | 적용할 템플릿: `seed`, `library`, `app`, `monorepo`, `profile`, `docs`. |
| `--stage` | `string` | `public` | 성숙도 단계: `seed`, `public`, `community`, `governed`. |
| `--preview` | `boolean` | `false` | 파일을 `.repokeel/preview/`에 두는 안전한 미리보기 모드. |
| `--write` | `boolean` | `false` | 계획한 변경을 워크스페이스에 바로 적용합니다. |
| `--json` | `boolean` | `false` | 점수표를 기계가 읽을 수 있는 JSON으로 출력합니다. |
| `--path` | `string` | `process.cwd()` | 검사하거나 구성할 폴더. |

## 상태와 한계

- **성숙도**: v0.1.0, 활발히 개발 중인 버전입니다.
- **Node.js 요구 사항**: Node.js >= 20.0.0이 필요합니다.
- **웹 부담 없음**: 빠른 CLI와 에이전트 도구로만 동작합니다. v0은 웹 UI나 클라우드가 필요 없습니다.
- **엄격한 근거 규칙**: RepoKeel은 배지, 사용자, 성능 수치를 지어내지 않습니다.

## 문서

아래 문서는 영어로 되어 있습니다.

- [아키텍처 명세](docs/architecture.md): 패키지 구성, 설계 이유, 계층 경계.
- [섹션 계약 명세](docs/section-contract.md): 12개 표준 섹션의 규칙과 정의.
- [점수 산정 방법](docs/scoring.md): 6계층 감사의 가중치, 감점, 과장 없는 점수 모델.
- [거버넌스 매트릭스](docs/governance-matrix.md): seed, public, community, governed 단계별 요구 사항.

## 기여하기

[기여 가이드](CONTRIBUTING.md)와 [행동 강령](CODE_OF_CONDUCT.md)을 읽어 주세요. 모든 풀 리퀘스트는 CI에서 전체 테스트와 RepoKeel 자체 감사를 실행합니다.

## 라이선스

[MIT 라이선스](LICENSE)로 공개합니다. Marcos de Castro가 관리합니다.
