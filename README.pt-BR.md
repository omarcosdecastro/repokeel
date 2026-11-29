<!-- repokeel:translation lang=pt-BR source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Esta página é uma tradução do README em inglês ([README.md](README.md)). Se as duas versões divergirem, vale o README em inglês.

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel, o sistema operacional de repositórios que mantém o README honesto sobre o código" width="100%" />
</div>

# RepoKeel

> Sistema Operacional de Repositórios — cria, organiza, comprova, publica e amadurece repositórios do GitHub sem deixar a página inicial mentir sobre o código.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <b>Português (Brasil)</b> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="Licença: MIT, Versão: 0.1.0, CI: GitHub Actions, Testes: incluídos" />
</div>

## Por Que

- **Página inicial verdadeira**: impede que o README anuncie afirmações não comprovadas, badges órfãos ou recursos de fantasia.
- **Orquestração em 6 camadas**: troca ferramentas avulsas de propósito único por um motor único que cobre Identidade, Conteúdo, Sinal, Governança, Arquitetura e Ciclo de Vida.
- **Governança pensada para agentes**: dá aos assistentes de programação com IA limites claros de execução, prévia determinística e contratos legíveis por máquina.

## Início Rápido

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## O Que Ele Faz

O RepoKeel avalia qualquer repositório do GitHub em 6 camadas de arquitetura e entrega, na hora, placares sem teatro e planos de correção automáticos:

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

### Como o RepoKeel foi composto a partir de trabalhos anteriores

- **oil-oil/beautify-github-readme**: originou o modelo de prévia primeiro, para o README inteiro ou só para os assets, separando SVG puro do Markdown pesquisável.
- **RichardLitt/standard-readme**: forneceu a ordem canônica de 12 seções e o minimalismo de cada seção.
- **othneildrew/Best-README-Template**: forneceu o fluxo de estrutura que converte, do problema ao início rápido.
- **kefranabg/readme-md-generator**: forneceu a coleta automática de evidências dos manifestos de pacote e do estado do Git.
- **badges/shields**: fixou o padrão de badges com fonte real e proibiu badges órfãos sem evidência.
- **joelparkerhenderson/github-special-files-and-paths**: fixou o lugar canônico dos arquivos de governança.
- **cncf/project-template**: formou a escada de maturidade da governança comunitária (MAINTAINERS, ADOPTERS, CONTRIBUTOR_LADDER).
- **microsoft/repo-templates**: forneceu o reúso de templates por família de projetos.
- **pnpm / turborepo / nx**: forneceram os limites de workspace em monorepos, mapas modulares de pacotes e builds coordenados.
- **renovatebot/renovate**: padronizou o agrupamento automático de dependências e a manutenção agendada do lockfile.
- **changesets/changesets**: fixou changelogs verificáveis e escritos por pessoas, com versionamento semântico coordenado.

## Arquitetura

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

## Uso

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

| Trilha | Use para | Comandos principais |
| :--- | :--- | :--- |
| Build | Criar ou redesenhar um repositório a partir de evidências | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | Manter docs, codemap e dependências corretos depois de mudanças | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | Lançar versões e conduzir pull requests (nunca faz merge) | `release check`, `commit check`, `pr next` |
| Guard | Bloquear publicações ruins e configurações fracas | `preflight`, `github check`, `gate` |
| Contribute | Preparar um pull request para o repositório de outra pessoa | `contrib check` |
| Share | Deixar um projeto local seguro para virar repositório público | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## Configuração

| Opção | Tipo | Padrão | Descrição |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | Modelo a aplicar: `seed`, `library`, `app`, `monorepo`, `profile`, `docs`. |
| `--stage` | `string` | `public` | Estágio de maturidade: `seed`, `public`, `community`, `governed`. |
| `--preview` | `boolean` | `false` | Modo de prévia segura, que grava os arquivos em `.repokeel/preview/`. |
| `--write` | `boolean` | `false` | Aplica as mudanças planejadas direto no workspace. |
| `--json` | `boolean` | `false` | Gera o placar em JSON legível por máquina. |
| `--path` | `string` | `process.cwd()` | Pasta a inspecionar ou a estruturar. |

## Status e Limitações

- **Maturidade**: v0.1.0, versão em desenvolvimento ativo.
- **Requisito de Node.js**: exige Node.js >= 20.0.0.
- **Sem peso web**: funciona só como CLI rápido e ferramenta de agentes; a v0 não precisa de interface web nem de nuvem.
- **Regra estrita de evidência**: o RepoKeel se recusa a inventar badges, usuários ou números de desempenho.

## Documentação

Os documentos abaixo estão em inglês.

- [Especificação de arquitetura](docs/architecture.md) — divisão em pacotes, razões do design e limites das camadas.
- [Especificação do contrato de seções](docs/section-contract.md) — regras e definições das 12 seções canônicas.
- [Metodologia de pontuação](docs/scoring.md) — pesos da auditoria em 6 camadas, descontos e o modelo de pontuação sem teatro.
- [Matriz de governança](docs/governance-matrix.md) — requisitos dos estágios seed, public, community e governed.

## Como Contribuir

Leia o [Guia de Contribuição](CONTRIBUTING.md) e o [Código de Conduta](CODE_OF_CONDUCT.md). Todo pull request roda a suíte completa de testes e a autoauditoria do RepoKeel na CI.

## Licença

Publicado sob a [Licença MIT](LICENSE). Mantido por Marcos de Castro.
