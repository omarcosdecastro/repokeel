<!-- repokeel:translation lang=de source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Diese Seite ist eine Übersetzung der englischen README ([README.md](README.md)). Bei Abweichungen gilt die englische README.

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel, das Betriebssystem für Repositorys, das die README ehrlich über ihren Code hält" width="100%" />
</div>

# RepoKeel

> Betriebssystem für Repositorys: erstellt, ordnet, belegt, veröffentlicht und pflegt GitHub-Repositorys, ohne dass die Startseite über den Code lügt.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <b>Deutsch</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="Lizenz: MIT, Version: 0.1.0, CI: GitHub Actions, Tests: enthalten" />
</div>

## Warum

- **Ehrliche Startseite**: verhindert, dass die README unbelegte Aussagen, verwaiste Badges oder erfundene Funktionen bewirbt.
- **Orchestrierung in 6 Schichten**: ersetzt verstreute Einzweck-Werkzeuge durch eine einzige Engine für Identität, Inhalt, Signal, Governance, Architektur und Lebenszyklus.
- **Governance für Agenten**: gibt KI-Programmierassistenten feste Ausführungsgrenzen, eine deterministische Vorschau und maschinenlesbare Verträge.

## Schnellstart

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## Was es tut

RepoKeel bewertet jedes GitHub-Repository in 6 Architekturschichten und liefert sofort nüchterne Bewertungen und automatische Korrekturpläne:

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

### Worauf RepoKeel aufbaut

- **oil-oil/beautify-github-readme**: lieferte das Modell „erst Vorschau“ für die ganze README oder nur für Assets, das reines SVG von durchsuchbarem Markdown trennt.
- **RichardLitt/standard-readme**: lieferte die kanonische Reihenfolge aus 12 Abschnitten und schlanke Abschnitte.
- **othneildrew/Best-README-Template**: lieferte einen wirksamen Aufbau vom Problem bis zum Schnellstart.
- **kefranabg/readme-md-generator**: lieferte das automatische Sammeln von Belegen aus Paketmanifesten und dem Git-Zustand.
- **badges/shields**: setzte den Standard für Badges mit echter Quelle und verbot verwaiste Badges ohne Beleg.
- **joelparkerhenderson/github-special-files-and-paths**: legte den kanonischen Ort der Governance-Dateien fest.
- **cncf/project-template**: formte die Reifestufen der Community-Governance (MAINTAINERS, ADOPTERS, CONTRIBUTOR_LADDER).
- **microsoft/repo-templates**: lieferte die Wiederverwendung von Vorlagen je Projektfamilie.
- **pnpm / turborepo / nx**: lieferten Workspace-Grenzen im Monorepo, modulare Paketkarten und abgestimmte Builds.
- **renovatebot/renovate**: vereinheitlichte das automatische Gruppieren von Abhängigkeiten und die geplante Lockfile-Pflege.
- **changesets/changesets**: setzte überprüfbare, von Menschen geschriebene Changelogs mit abgestimmter semantischer Versionierung durch.

## Architektur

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

## Verwendung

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

| Bereich | Wofür | Wichtige Befehle |
| :--- | :--- | :--- |
| Build | Ein Repository aus Belegen anlegen oder neu gestalten | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | Docs, Codemap und Abhängigkeiten nach Änderungen korrekt halten | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | Releases veröffentlichen und Pull Requests voranbringen (nie mergen) | `release check`, `commit check`, `pr next` |
| Guard | Schlechte Veröffentlichungen und schwache Einstellungen stoppen | `preflight`, `github check`, `gate` |
| Contribute | Einen Pull Request für das Repository einer anderen Person vorbereiten | `contrib check` |
| Share | Ein lokales Projekt sicher als öffentliches Repository vorbereiten | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## Konfiguration

| Option | Typ | Standard | Beschreibung |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | Anzuwendende Vorlage: `seed`, `library`, `app`, `monorepo`, `profile`, `docs`. |
| `--stage` | `string` | `public` | Reifestufe: `seed`, `public`, `community`, `governed`. |
| `--preview` | `boolean` | `false` | Sicherer Vorschaumodus, der Dateien in `.repokeel/preview/` ablegt. |
| `--write` | `boolean` | `false` | Wendet die geplanten Änderungen direkt im Workspace an. |
| `--json` | `boolean` | `false` | Gibt die Bewertung als maschinenlesbares JSON aus. |
| `--path` | `string` | `process.cwd()` | Ordner, der geprüft oder angelegt wird. |

## Status und Grenzen

- **Reife**: v0.1.0, Version in aktiver Entwicklung.
- **Node.js**: benötigt Node.js >= 20.0.0.
- **Kein Web-Ballast**: läuft nur als schnelles CLI und Werkzeug für Agenten; v0 braucht weder Web-Oberfläche noch Cloud.
- **Strenge Belegregel**: RepoKeel erfindet keine Badges, Nutzer oder Leistungszahlen.

## Dokumentation

Die folgenden Dokumente sind auf Englisch.

- [Architekturspezifikation](docs/architecture.md): Aufteilung in Pakete, Designgründe und Grenzen der Schichten.
- [Spezifikation des Abschnittsvertrags](docs/section-contract.md): Regeln und Definitionen der 12 kanonischen Abschnitte.
- [Bewertungsmethode](docs/scoring.md): Gewichte des Audits in 6 Schichten, Abzüge und das nüchterne Bewertungsmodell.
- [Governance-Matrix](docs/governance-matrix.md): Anforderungen der Stufen seed, public, community und governed.

## Mitwirken

Lies den [Leitfaden für Beiträge](CONTRIBUTING.md) und den [Verhaltenskodex](CODE_OF_CONDUCT.md). Jeder Pull Request führt die gesamte Testsuite und das Selbst-Audit von RepoKeel in der CI aus.

## Lizenz

Veröffentlicht unter der [MIT-Lizenz](LICENSE). Gepflegt von Marcos de Castro.
