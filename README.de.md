<!-- repokeel:translation lang=de source=README.md source-sha256=2a8d42f867d6825de7cbcfbed31758976c6035d1e79a8de4b94522eaa9c01322 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Diese Seite ist eine Übersetzung der englischen README ([README.md](README.md)). Bei Abweichungen gilt die englische README.

# RepoKeel

> RepoKeel prüft ein GitHub-Repository anhand seiner eigenen Dateien. Wer das Projekt betreut, kann vorgeschlagene Änderungen am README, an den Projektrichtlinien und an CI-Workflows vor der Übernahme prüfen.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <b>Deutsch</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="Beispielablauf von der Prüfung der Dateien über die Vorschau bis zur Übernahme" width="100%" />
</div>

## Schnellstart

Verwende Node.js ab Version 20 und pnpm 10.33.0. Prüfe im Terminal das Beispiel aus diesem Repository.

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

Der JSON-Bericht enthält für jeden der sechs Bereiche eine Punktzahl und die Liste `findings`. Jeder Befund nennt die betroffene Datei, sofern sie bekannt ist.

## Funktionen

Führe diese Befehle im RepoKeel-Verzeichnis aus. Mit `--path DIR` wählst du ein anderes Projekt aus.

| Aufgabe auswählen | Befehl |
| --- | --- |
| Projekt und Dokumentation prüfen | `pnpm repokeel audit` |
| Links, Bilder und Lesbarkeit des README prüfen | `pnpm repokeel readme check` |
| Vorgeschlagene Dateien in der Vorschau ansehen | `pnpm repokeel apply --preview` |
| Vor der Freigabe auf möglicherweise offengelegte Daten prüfen | `pnpm repokeel share check` |

## Architektur

Die CLI liest Informationen aus den Projektdateien. Der Planer leitet daraus Änderungen ab. `apply --preview` legt Entwürfe unter `.repokeel/preview/` ab. Nach der Prüfung aktualisiert `apply --write` das Zielprojekt und sichert die ersetzten Dateien.

## Stand und Grenzen

[0.1.0](package.json) · [Lizenz MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [Tests](packages/core/test/)

Eine Workflow-Datei zeigt, dass CI eingerichtet ist. Ob ein bestimmter Commit die Prüfungen bestanden hat, steht im zugehörigen Workflow-Lauf. Für Abfragen zu GitHub-Einstellungen und Pull Requests brauchst du Zugriff auf das Ziel-Repository.

## Dokumentation

- [CLI-Befehle und Schreibzugriffe](packages/repokeel/references/cli-commands.md)
- [README-Abschnitte und barrierefreie Abbildungen](docs/section-contract.md)
- [Agenten-Skill und Arbeitsabläufe](packages/repokeel/SKILL.md)
- [Paketarchitektur](docs/architecture.md)

## Mitwirken

[Leitfaden für Beiträge](CONTRIBUTING.md) · [Verhaltenskodex](CODE_OF_CONDUCT.md) · [Sicherheitsproblem melden](SECURITY.md)

## Lizenz

[MIT](LICENSE). Marcos de Castro betreut das Projekt.
