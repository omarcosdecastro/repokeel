<!-- repokeel:translation lang=fr source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**Repérez les erreurs dans les instructions de configuration avant vos utilisateurs.** RepoKeel compare le README aux fichiers de votre dépôt. Examinez les corrections proposées en ligne de commande ou avec un agent de développement. Lancez des audits en lecture seule dans GitHub Actions.

[Démarrage rapide](#démarrage-rapide) · [Points forts](#points-forts) · [Fonctionnement](#fonctionnement) · [Agents de développement](#agents-de-développement) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <b>Français</b> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Démarrage rapide

Testez un cas réel d’incohérence avec Git et Node.js 20 ou une version ultérieure. La vérification n’installe aucun paquet et n’exécute pas l’exemple.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Vous devriez voir `README_MISSING_PACKAGE_SCRIPT` à l’emplacement `README.md:13`. L’[exemple](examples/quick-start-drift/README.md#quick-start) indique `npm run dev`. Le [manifeste](examples/quick-start-drift/package.json) définit `start`. Remplacez la commande par `npm run start` et relancez la vérification.

![Le manifeste définit start. Dans le README, remplacez npm run dev par npm run start.](assets/quick-start-drift.svg)

**Testez votre propre dépôt** en remplaçant `examples/quick-start-drift` par son chemin. Ajoutez `--json` pour traiter la sortie dans un script ou `--strict` pour faire échouer la vérification en cas d’avertissement.

## Points forts

| Votre tâche | Ce que RepoKeel vous montre |
| --- | --- |
| [Améliorer un README](docs/section-contract.md) | Scripts manquants, liens ambigus et problèmes d’accessibilité. Prévisualisez une nouvelle structure à partir des fichiers du projet. |
| [Préparer un push public](docs/using-repokeel.md#check-files-before-a-public-push) | Indices de présence de données privées dans les fichiers de travail, les fichiers indexés et HEAD. Vérifiez la destination et le commit proposés avec `share push-check`. |
| [Examiner une modification de sécurité](docs/security-reports.md) | Risques apparus ou disparus dans les workflows entre deux commits. Le [bilan de couverture des scanners](docs/security-reports.md#record-scanner-coverage) distingue les analyses terminées, les données d’entrée manquantes et les échecs. |
| [Faire avancer une PR](docs/pr-decisions.md) | `pr next` explique ce qui bloque la revue et propose la prochaine étape. Une personne décide de la fusion. |

**Chaque audit évalue le degré de préparation du dépôt à la cryptographie post-quantique.** Repérez les indices d’utilisation de la cryptographie dans le code et la configuration. Vérifiez ensuite quels fichiers ont été analysés. Utilisez `pqc check` pour obtenir le détail par fichier et par ligne. Avec `pqc migrate`, prévisualisez l’échange de clés hybride pour les configurations NGINX et OpenSSH prises en charge. Vérifiez l’algorithme négocié en préproduction. [Guide de migration](packages/repokeel/references/post-quantum.md)

## Fonctionnement

![Lancez l’audit, générez un aperçu, vérifiez le brouillon et appliquez les modifications.](assets/review-flow.svg)

1. **Audit.** RepoKeel lit votre copie locale et évalue six domaines. Commencez par les problèmes les plus graves et les corrections proposées.
2. **Aperçu.** Examinez les propositions pour le README, les fichiers de gouvernance et les workflows dans `.repokeel/preview/`. Comparez les versions proposées à vos textes.
3. **Application.** Après la revue, `apply --write` régénère le plan. La commande conserve les fichiers de gouvernance existants et sauvegarde les fichiers qu’elle remplace. [Consulter les règles d’écriture](docs/using-repokeel.md#preview-and-apply-fixes)

## Utiliser RepoKeel dans votre projet

Depuis le clone de RepoKeel, utilisez **pnpm 10.33.0** et remplacez `../my-project` par le chemin de votre copie locale.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

Omettez `--top 3` pour obtenir le rapport complet. Pour des revues régulières, [ajoutez l’action GitHub en lecture seule](examples/workflows/repokeel-audit.yml) aux pull requests ou planifiez son exécution.

## Agents de développement

Donnez à votre assistant la [skill RepoKeel](packages/repokeel/SKILL.md) et une copie locale à examiner. Commencez par cette demande.

> Audite cette copie locale. Donne-moi les trois problèmes prioritaires, avec les chemins des fichiers et les corrections proposées. Indique les vérifications que tu as omises. Attends que j’aie vérifié les résultats avant de modifier des fichiers ou d’ouvrir une PR.

Pour partager la configuration, [fixez la révision de RepoKeel dans votre projet](docs/project-integration.md#pin-the-checkout). Lancez ensuite cette commande depuis la racine du projet pour obtenir un aperçu.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

[Choisissez un environnement](docs/project-integration.md#preview-and-install-the-project-skill) comme Codex, Claude Code, Cursor ou Gemini CLI. Vérifiez les chemins avant d’ajouter `--yes`. [Confier la revue à un bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [Référence pour les agents](llms.txt)

## État et limites

Certains comportements à l’exécution peuvent échapper aux vérifications statiques. Examinez les [commits antérieurs](docs/using-repokeel.md#check-unpublished-commits) séparément. Gardez les rapports bruts des scanners confidentiels. Consultez les [résultats de l’intégration continue](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) pour le commit que vous utilisez.

[Guide pratique](docs/using-repokeel.md) · [Référence de la CLI](packages/repokeel/references/cli-commands.md) · [Architecture](docs/architecture.md) · [Notation](docs/scoring.md)

## Contribuer

[Participer au projet](CONTRIBUTING.md) · [Code de conduite](CODE_OF_CONDUCT.md) · [Signaler un problème de sécurité](SECURITY.md)

Si RepoKeel a repéré une instruction erronée, ajoutez une étoile au dépôt pour le retrouver ou [partagez un exemple reproductible](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). Maintenance assurée par Marcos de Castro. [Licence et crédits](docs/license-and-credit.md) · [Citer RepoKeel](CITATION.cff)
