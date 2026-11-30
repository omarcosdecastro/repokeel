<!-- repokeel:translation lang=fr source=README.md source-sha256=2de54bb0a7303ba59273375cf26a54a239a49baa70fb0547734323f8315a33aa -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

RepoKeel est une CLI et une skill pour agents de programmation qui aide à maintenir les dépôts GitHub. Repérez une commande obsolète dans le README, vérifiez les fichiers avant un push public ou prévisualisez les modifications qu’un agent propose pour votre projet.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <b>Français</b> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Découvrez ce qu’un audit détecte

Le [README d’exemple](examples/quick-start-drift/README.md#quick-start) indique à une nouvelle personne qui contribue d’exécuter `npm run dev`. Le [package.json](examples/quick-start-drift/package.json) ne définit que `start`. RepoKeel signale la ligne avant que quelqu’un exécute la commande. Remplacez la commande du README par `npm run start` pour utiliser le script défini dans le projet.

![Dans README.md, remplacez npm run dev par npm run start pour correspondre au script de package.json.](assets/quick-start-drift.svg)

## Démarrage rapide

Avec Git et Node.js 20 ou une version ultérieure, essayez la vérification du README directement depuis un clone. Elle fonctionne sans installer de dépendances ni exécuter les scripts du projet.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Recherchez `README_MISSING_PACKAGE_SCRIPT` à `README.md:13`. Pour vérifier votre propre projet, remplacez le chemin de l’exemple par celui de votre copie locale. Ajoutez `--json` pour exploiter le résultat dans un script ou `--strict` pour qu’un avertissement fasse échouer la vérification.

## Utilisez RepoKeel sur votre projet

| Quand vous devez… | Ce que vous obtenez |
| --- | --- |
| [Préparer un premier push public](docs/using-repokeel.md#check-files-before-a-public-push) | Vérifiez l’arbre de travail, les fichiers indexés et le dernier commit pour détecter des chemins privés ou des identifiants secrets. Le rapport masque les valeurs correspondantes. |
| [Configurer ou réparer un dépôt](docs/using-repokeel.md#preview-and-apply-fixes) | Examinez les fichiers README, de gouvernance et de workflow proposés dans `.repokeel/preview/`. L’application du plan conserve les fichiers de gouvernance existants et sauvegarde les fichiers remplacés. |
| [Préparer une pull request](docs/using-repokeel.md#draft-a-pull-request) | Vérifiez les messages de commit et rédigez une description de PR avec les vérifications effectuées et celles ignorées. Vous décidez quand effectuer le push et ouvrir la PR. |
| [Auditer les pull requests et lancer des vérifications hebdomadaires](docs/github-audit.md) | Obtenez un résumé de job GitHub Actions avec des permissions de dépôt en lecture seule. Commencez en mode rapport, puis activez l’application des règles lorsque votre équipe est prête. |

Pour utiliser la CLI complète, installez d’abord **pnpm 10.33.0**. Depuis votre copie locale de RepoKeel, auditez votre projet en remplaçant `../my-project` par son chemin.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**Vous travaillez avec un agent de programmation ?** Donnez-lui la [skill RepoKeel](packages/repokeel/SKILL.md), la copie locale cible et une demande comme celle-ci.

> Audite cette copie locale avant son premier push public. Présente-moi jusqu’à trois constats prioritaires avec les chemins des fichiers. Prévisualise les corrections et attends ma relecture avant de modifier les fichiers du projet ou d’ouvrir une pull request.

Utilisez le bouton **Star** de GitHub pour retrouver RepoKeel lors de votre prochaine revue de dépôt.

## Architecture

La CLI lit les fichiers du projet. L’audit présente les constats dans six domaines. Le planificateur prépare les modifications pour relecture, et l’applicateur les écrit sur demande. [Architecture des packages](docs/architecture.md) · [Référence des commandes](packages/repokeel/references/cli-commands.md)

## État et limites

Un fichier de workflow montre que la CI est configurée. Consultez l’exécution du workflow pour le commit à vérifier. [Version](package.json) · [Résultats de la CI](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Tests](packages/core/test/)

## Documentation

[Guide des tâches](docs/using-repokeel.md) · [Sections du README et visuels accessibles](docs/section-contract.md) · [Exemple de workflow GitHub](examples/workflows/repokeel-audit.yml) · [Examiner un rapport de sécurité](docs/security-reports.md)

## Contribution

[Guide de contribution](CONTRIBUTING.md) · [Code de conduite](CODE_OF_CONDUCT.md) · [Signaler un problème de sécurité](SECURITY.md)

## Licence

[MIT](LICENSE). Maintenu par Marcos de Castro. [Licence et crédits](docs/license-and-credit.md) · [Citer RepoKeel](CITATION.cff)

Cette page est une traduction du README anglais ([README.md](README.md)). En cas de divergence, le README anglais fait foi.
