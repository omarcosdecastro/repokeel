<!-- repokeel:translation lang=fr source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Cette page est une traduction du README anglais ([README.md](README.md)). En cas de divergence, le README anglais fait foi.

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel, le système d'exploitation de dépôts qui garde le README honnête sur son code" width="100%" />
</div>

# RepoKeel

> Système d'exploitation de dépôts : crée, organise, prouve, publie et fait mûrir des dépôts GitHub sans laisser la page d'accueil mentir sur le code.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <b>Français</b> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="Licence : MIT, Version : 0.1.0, CI : GitHub Actions, Tests : inclus" />
</div>

## Pourquoi

- **Une page d'accueil fidèle** : empêche le README d'annoncer des affirmations non vérifiées, des badges orphelins ou des fonctions imaginaires.
- **Orchestration en 6 couches** : remplace des outils isolés à usage unique par un moteur unique qui couvre l'identité, le contenu, le signal, la gouvernance, l'architecture et le cycle de vie.
- **Gouvernance pensée pour les agents** : donne aux assistants de programmation IA des limites d'exécution strictes, un aperçu déterministe et des contrats lisibles par machine.

## Démarrage rapide

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## Ce que fait le projet

RepoKeel évalue n'importe quel dépôt GitHub selon 6 couches d'architecture et fournit aussitôt des tableaux de score sans esbroufe et des plans de correction automatiques :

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

### Comment RepoKeel s'appuie sur des travaux existants

- **oil-oil/beautify-github-readme** : a inspiré le modèle « aperçu d'abord », pour tout le README ou seulement les ressources, qui sépare le SVG pur du Markdown indexable.
- **RichardLitt/standard-readme** : a fourni l'ordre canonique en 12 sections et la sobriété de chaque section.
- **othneildrew/Best-README-Template** : a fourni un enchaînement efficace, du problème jusqu'au démarrage rapide.
- **kefranabg/readme-md-generator** : a fourni la collecte automatique de preuves depuis les manifestes de paquets et l'état de Git.
- **badges/shields** : a établi la règle des badges adossés à une source réelle et banni les badges orphelins sans preuve.
- **joelparkerhenderson/github-special-files-and-paths** : a fixé l'emplacement canonique des fichiers de gouvernance.
- **cncf/project-template** : a formé l'échelle de maturité de la gouvernance communautaire (MAINTAINERS, ADOPTERS, CONTRIBUTOR_LADDER).
- **microsoft/repo-templates** : a fourni la réutilisation de modèles par famille de projets.
- **pnpm / turborepo / nx** : ont fourni les frontières de workspace en monorepo, les cartes modulaires de paquets et les builds coordonnés.
- **renovatebot/renovate** : a normalisé le regroupement automatique des dépendances et la maintenance planifiée du lockfile.
- **changesets/changesets** : a établi des changelogs vérifiables, rédigés par des humains, avec un versionnage sémantique coordonné.

## Architecture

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

## Utilisation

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

| Volet | À utiliser pour | Commandes principales |
| :--- | :--- | :--- |
| Build | Créer ou refondre un dépôt à partir de preuves | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | Garder docs, codemap et dépendances justes après des changements | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | Publier des versions et mener les pull requests (sans jamais fusionner) | `release check`, `commit check`, `pr next` |
| Guard | Bloquer les mauvaises publications et les réglages faibles | `preflight`, `github check`, `gate` |
| Contribute | Préparer une pull request pour le dépôt de quelqu'un d'autre | `contrib check` |
| Share | Rendre un projet local sûr avant d'en faire un dépôt public | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## Configuration

| Option | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | Modèle à appliquer : `seed`, `library`, `app`, `monorepo`, `profile`, `docs`. |
| `--stage` | `string` | `public` | Stade de maturité : `seed`, `public`, `community`, `governed`. |
| `--preview` | `boolean` | `false` | Mode aperçu sûr qui écrit les fichiers dans `.repokeel/preview/`. |
| `--write` | `boolean` | `false` | Applique les changements prévus directement dans le workspace. |
| `--json` | `boolean` | `false` | Produit le tableau de score en JSON lisible par machine. |
| `--path` | `string` | `process.cwd()` | Dossier à inspecter ou à structurer. |

## État et limites

- **Maturité** : v0.1.0, version en développement actif.
- **Node.js requis** : Node.js >= 20.0.0.
- **Aucun poids web** : fonctionne uniquement comme CLI rapide et outil pour agents ; la v0 n'a besoin ni d'interface web ni de cloud.
- **Règle stricte de preuve** : RepoKeel refuse d'inventer des badges, des utilisateurs ou des chiffres de performance.

## Documentation

Les documents ci-dessous sont en anglais.

- [Spécification de l'architecture](docs/architecture.md) : découpage en paquets, raisons de conception et frontières des couches.
- [Spécification du contrat de sections](docs/section-contract.md) : règles et définitions des 12 sections canoniques.
- [Méthode de notation](docs/scoring.md) : poids de l'audit en 6 couches, déductions et modèle de notation sans esbroufe.
- [Matrice de gouvernance](docs/governance-matrix.md) : exigences des stades seed, public, community et governed.

## Contribuer

Lisez le [guide de contribution](CONTRIBUTING.md) et le [code de conduite](CODE_OF_CONDUCT.md). Chaque pull request lance toute la suite de tests et l'auto-audit de RepoKeel en CI.

## Licence

Publié sous la [licence MIT](LICENSE). Maintenu par Marcos de Castro.
