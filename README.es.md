<!-- repokeel:translation lang=es source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Esta página es una traducción del README en inglés ([README.md](README.md)). Si ambas versiones difieren, prevalece el README en inglés.

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel, el sistema operativo de repositorios que mantiene el README honesto sobre su código" width="100%" />
</div>

# RepoKeel

> Sistema Operativo de Repositorios: crea, organiza, comprueba, publica y hace madurar repositorios de GitHub sin dejar que la página principal mienta sobre el código.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <b>Español</b> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="Licencia: MIT, Versión: 0.1.0, CI: GitHub Actions, Pruebas: incluidas" />
</div>

## Por Qué

- **Página principal veraz**: evita que el README anuncie afirmaciones sin verificar, insignias huérfanas o funciones de fantasía.
- **Orquestación en 6 capas**: sustituye herramientas sueltas de un solo propósito por un motor único que cubre Identidad, Contenido, Señal, Gobernanza, Arquitectura y Ciclo de Vida.
- **Gobernanza pensada para agentes**: da a los asistentes de programación con IA límites de ejecución claros, vista previa determinista y contratos legibles por máquina.

## Inicio Rápido

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## Qué Hace

RepoKeel evalúa cualquier repositorio de GitHub en 6 capas de arquitectura y entrega al instante marcadores sin teatro y planes de corrección automáticos:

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

### Cómo se compuso RepoKeel a partir de trabajos previos

- **oil-oil/beautify-github-readme**: originó el modelo de vista previa primero, para el README completo o solo para los recursos, separando el SVG puro del Markdown buscable.
- **RichardLitt/standard-readme**: aportó el orden canónico de 12 secciones y el minimalismo de cada sección.
- **othneildrew/Best-README-Template**: aportó el flujo de estructura que convierte, del problema al inicio rápido.
- **kefranabg/readme-md-generator**: aportó la recogida automática de evidencias de los manifiestos de paquetes y del estado de Git.
- **badges/shields**: fijó el estándar de insignias con fuente real y prohibió las insignias huérfanas sin evidencia.
- **joelparkerhenderson/github-special-files-and-paths**: fijó la ubicación canónica de los archivos de gobernanza.
- **cncf/project-template**: formó la escalera de madurez de la gobernanza comunitaria (MAINTAINERS, ADOPTERS, CONTRIBUTOR_LADDER).
- **microsoft/repo-templates**: aportó la reutilización de plantillas por familia de proyectos.
- **pnpm / turborepo / nx**: aportaron los límites de workspace en monorepos, mapas modulares de paquetes y builds coordinados.
- **renovatebot/renovate**: estandarizó la agrupación automática de dependencias y el mantenimiento programado del lockfile.
- **changesets/changesets**: fijó changelogs verificables y escritos por personas, con versionado semántico coordinado.

## Arquitectura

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

| Carril | Úsalo para | Comandos principales |
| :--- | :--- | :--- |
| Build | Crear o rediseñar un repositorio a partir de evidencias | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | Mantener docs, codemap y dependencias correctos tras los cambios | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | Publicar versiones y llevar pull requests (nunca hace merge) | `release check`, `commit check`, `pr next` |
| Guard | Bloquear publicaciones malas y configuraciones débiles | `preflight`, `github check`, `gate` |
| Contribute | Preparar un pull request para el repositorio de otra persona | `contrib check` |
| Share | Dejar un proyecto local listo para publicarse como repositorio público | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## Configuración

| Opción | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | Plantilla a aplicar: `seed`, `library`, `app`, `monorepo`, `profile`, `docs`. |
| `--stage` | `string` | `public` | Etapa de madurez: `seed`, `public`, `community`, `governed`. |
| `--preview` | `boolean` | `false` | Modo de vista previa segura que deja los archivos en `.repokeel/preview/`. |
| `--write` | `boolean` | `false` | Aplica los cambios planificados directamente en el workspace. |
| `--json` | `boolean` | `false` | Genera el marcador en JSON legible por máquina. |
| `--path` | `string` | `process.cwd()` | Carpeta que se inspecciona o se estructura. |

## Estado y Limitaciones

- **Madurez**: v0.1.0, versión en desarrollo activo.
- **Requisito de Node.js**: requiere Node.js >= 20.0.0.
- **Sin peso web**: funciona solo como CLI rápido y herramienta para agentes; la v0 no necesita interfaz web ni nube.
- **Regla estricta de evidencia**: RepoKeel se niega a inventar insignias, usuarios o cifras de rendimiento.

## Documentación

Los documentos siguientes están en inglés.

- [Especificación de arquitectura](docs/architecture.md): división en paquetes, razones del diseño y límites de las capas.
- [Especificación del contrato de secciones](docs/section-contract.md): reglas y definiciones de las 12 secciones canónicas.
- [Metodología de puntuación](docs/scoring.md): pesos de la auditoría en 6 capas, deducciones y el modelo de puntuación sin teatro.
- [Matriz de gobernanza](docs/governance-matrix.md): requisitos de las etapas seed, public, community y governed.

## Cómo Contribuir

Lee la [Guía de contribución](CONTRIBUTING.md) y el [Código de conducta](CODE_OF_CONDUCT.md). Cada pull request ejecuta toda la suite de pruebas y la autoauditoría de RepoKeel en CI.

## Licencia

Publicado bajo la [Licencia MIT](LICENSE). Mantenido por Marcos de Castro.
