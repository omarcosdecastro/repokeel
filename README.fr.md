<!-- repokeel:translation lang=fr source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

Avant de publier, repérez les commandes de démarrage qui appellent un script absent, recherchez les données privées dans les fichiers et examinez les corrections avec la CLI ou un agent de développement. **Chaque audit de dépôt inclut un inventaire pour la migration vers la cryptographie post-quantique.**

[Démarrage rapide](#démarrage-rapide) · [Ajouter à votre projet](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <b>Français</b> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Démarrage rapide

Testez la vérification du README avec Git et Node.js 20 ou une version plus récente. Elle lit directement le README et le manifeste du paquet.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

La vérification affiche l’avertissement `README_MISSING_PACKAGE_SCRIPT` à la ligne `README.md:13`. Le [README d’exemple](examples/quick-start-drift/README.md#quick-start) indique `npm run dev`. Le fichier [package.json](examples/quick-start-drift/package.json) définit le script `start`. La commande correcte est `npm run start`.

![Remplacez npm run dev par npm run start dans README.md pour utiliser le script défini dans package.json.](assets/quick-start-drift.svg)

Pour vérifier votre dépôt, passez le chemin de sa copie locale à `--path`. Ajoutez `--json` pour obtenir une sortie structurée ou `--strict` pour que tout avertissement fasse échouer la vérification.

## Utiliser RepoKeel dans votre projet

[Ajoutez RepoKeel à votre projet](docs/project-integration.md) comme sous-module Git dans `tools/repokeel`. Épinglez le sous-module sur un commit vérifié par votre équipe pour que tout le monde utilise la même version.

Pour un audit ponctuel, utilisez la CLI complète avec **pnpm 10.33.0** depuis le clone de RepoKeel créé ci-dessus. Remplacez `../my-project` par le chemin de la copie locale de votre projet.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### Préparer la migration vers la cryptographie post-quantique

Les données d’un trafic intercepté aujourd’hui peuvent rester sensibles pendant des années. Commencez par les paramètres TLS et SSH que votre équipe contrôle. L’audit indique les usages cryptographiques détectés et les limites de sa couverture. Cette commande affiche les fichiers, les lignes et les algorithmes.

```sh
pnpm repokeel pqc check --path ../my-project
```

Pour un fragment de configuration NGINX ou OpenSSH pris en charge, `pqc migrate` propose un échange de clés hybride. L’écriture exige l’empreinte du fichier examiné. Vérifiez l’algorithme négocié en préproduction avant le déploiement. [Guide de migration et commandes de vérification](packages/repokeel/references/post-quantum.md)

### Utiliser RepoKeel avec un agent de développement

À la racine du projet, prévisualisez les fichiers du skill. [Choisissez votre assistant de code](docs/project-integration.md#preview-and-install-the-project-skill) ou [confiez une revue à un bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant). Après avoir vérifié l’aperçu, ajoutez `--yes`.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

Vous pouvez aussi indiquer directement le [skill RepoKeel](packages/repokeel/SKILL.md) à l’agent. Précisez où se trouve la copie locale du projet et formulez une demande comme celle-ci.

> Audite cette copie locale avant son premier push public. Présente jusqu’à trois constats prioritaires et indique le chemin des fichiers concernés. Donne-moi un aperçu des corrections et attends ma validation avant de modifier les fichiers du projet ou d’ouvrir une pull request.

### Ce que vous pouvez faire

- [Vérifier les fichiers avant le premier push public](docs/using-repokeel.md#check-files-before-a-public-push). La commande `share check` recherche des motifs connus de données privées dans l’arborescence de travail, l’index et HEAD. Elle masque les valeurs détectées. Examinez les commits antérieurs séparément.
- [Examiner les corrections proposées](docs/using-repokeel.md#preview-and-apply-fixes). Retrouvez les propositions pour le README, les fichiers de gouvernance et les workflows dans `.repokeel/preview/`. Quand vous appliquez le plan, RepoKeel conserve les fichiers de gouvernance existants et sauvegarde les fichiers qu’il remplace.
- [Préparer une pull request](docs/using-repokeel.md#draft-a-pull-request). Vérifiez les messages de commit et rédigez une description qui recense les vérifications effectuées et celles qui ont été omises. Une fois la PR ouverte, [utilisez `pr next`](docs/pr-decisions.md) pour savoir pourquoi elle est en attente ou quelle est la prochaine étape.
- [Lancer des audits récurrents avec GitHub Actions](docs/github-audit.md). Consultez un résumé sur les pull requests ou après une exécution planifiée. Commencez en mode rapport avec le [workflow d’exemple épinglé et doté d’un accès en lecture seule](examples/workflows/repokeel-audit.yml).

Utilisez le bouton **Star** de GitHub pour retrouver RepoKeel lors de votre prochain audit de dépôt.

### Examiner les changements de sécurité

- [Comparer les modifications de workflows](docs/security-reports.md#compare-committed-workflow-configurations). La commande `security review` compare hors ligne deux révisions Git précises. Elle relève les références d’actions modifiables et les autorisations d’écriture étendues. Elle distingue les constats nouveaux, persistants et disparus. Voir le [workflow de revue des PR en lecture seule](docs/github-audit.md#review-security-changes-in-pull-requests).
- [Lire un rapport SARIF](docs/security-reports.md#review-an-existing-security-report). La commande `security summarize --file` lit un rapport existant en local et distingue une liste de résultats vide d’un échec du scanner. Gardez les rapports bruts dans un espace privé.
- [Analyser du JavaScript ou du TypeScript avec CodeQL](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). Les projets éligibles peuvent lancer CodeQL sur un runner hébergé par GitHub avec un workflow facultatif. RepoKeel résume le rapport produit.

Pour une PR, consignez les SHA complets des deux commits et les vérifications effectuées sur la révision proposée. Une personne examine les constats et les corrections proposées. Vérifiez les constats liés au code applicatif sur la révision concernée.

## Documentation

[Guide par tâche](docs/using-repokeel.md) · [Sections du README et illustrations accessibles](docs/section-contract.md)

### Architecture

La CLI audite une copie locale selon six axes, prépare les modifications et les applique à votre demande. [Architecture des paquets](docs/architecture.md) · [Référence des commandes](packages/repokeel/references/cli-commands.md)

### État et limites

Consultez l’exécution de la CI qui correspond au commit à vérifier. [Version](package.json) · [Résultats de la CI](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Tests](packages/core/test/)

### Contribution

[Guide de contribution](CONTRIBUTING.md) · [Code de conduite](CODE_OF_CONDUCT.md) · [Signaler un problème de sécurité](SECURITY.md)

### Licence

[MIT](LICENSE). RepoKeel est maintenu par Marcos de Castro. [Licence et crédits](docs/license-and-credit.md) · [Citer RepoKeel](CITATION.cff)

Cette page est une traduction du README anglais ([README.md](README.md)). En cas de divergence, le README anglais fait foi.
