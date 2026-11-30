<!-- repokeel:translation lang=fr source=README.md source-sha256=2a8d42f867d6825de7cbcfbed31758976c6035d1e79a8de4b94522eaa9c01322 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Cette page est une traduction du README anglais ([README.md](README.md)). En cas de divergence, le README anglais fait foi.

# RepoKeel

> RepoKeel vérifie un dépôt GitHub à partir de ses propres fichiers. Les responsables peuvent examiner les modifications proposées au README, aux consignes du projet et aux workflows de CI avant de les appliquer.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <b>Français</b> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="Exemple de parcours de l’audit des fichiers à l’examen puis à l’application des modifications" width="100%" />
</div>

## Démarrage rapide

Utilisez Node.js 20 ou une version ultérieure et pnpm 10.33.0. Dans un terminal, lancez l’audit de l’exemple fourni.

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

Le rapport JSON contient un score pour chacun des six domaines et une liste `findings`. Chaque constat indique le fichier concerné lorsque cette information est disponible.

## Fonctionnalités

Exécutez ces commandes depuis le répertoire de RepoKeel. Ajoutez `--path DIR` pour sélectionner un autre projet.

| Choisir une tâche | Commande |
| --- | --- |
| Examiner le projet et sa documentation | `pnpm repokeel audit` |
| Vérifier les liens, les images et la lisibilité du README | `pnpm repokeel readme check` |
| Prévisualiser les fichiers proposés | `pnpm repokeel apply --preview` |
| Vérifier ce qui risque d’être exposé lors du partage | `pnpm repokeel share check` |

## Architecture

La CLI recueille des informations dans les fichiers du projet. Le planificateur s’en sert pour préparer les modifications. `apply --preview` écrit les brouillons dans `.repokeel/preview/`. Après vérification, `apply --write` met à jour le projet et sauvegarde les fichiers remplacés.

## État et limites

[0.1.0](package.json) · [Licence MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [Tests](packages/core/test/)

La présence d’un fichier de workflow indique que la CI est configurée. Consultez son exécution pour connaître le résultat d’un commit précis. Vérifier les paramètres GitHub et les pull requests nécessite un accès au dépôt concerné.

## Documentation

- [Commandes de la CLI et fichiers modifiés](packages/repokeel/references/cli-commands.md)
- [Sections du README et visuels accessibles](docs/section-contract.md)
- [Compétence et procédures pour les agents](packages/repokeel/SKILL.md)
- [Architecture des paquets](docs/architecture.md)

## Contribuer

[Guide de contribution](CONTRIBUTING.md) · [Code de conduite](CODE_OF_CONDUCT.md) · [Signaler un problème de sécurité](SECURITY.md)

## Licence

[MIT](LICENSE). Marcos de Castro assure la maintenance du projet.
