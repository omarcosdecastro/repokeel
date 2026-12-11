<!-- repokeel:translation lang=de source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**Finden Sie Fehler in der Einrichtungsanleitung, bevor Ihre Nutzer darauf stoßen.** RepoKeel gleicht die README mit den Dateien in Ihrem Repository ab. Prüfen Sie Korrekturvorschläge über die CLI oder mit einem Coding-Agenten. Führen Sie Audits in GitHub Actions mit reinem Lesezugriff aus.

[Schnellstart](#schnellstart) · [Wichtige Funktionen](#wichtige-funktionen) · [Funktionsweise](#funktionsweise) · [Coding-Agenten](#coding-agenten) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <b>Deutsch</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Schnellstart

Probieren Sie mit Git und Node.js ab Version 20 ein echtes Beispiel für widersprüchliche Angaben aus. Die Prüfung installiert keine Pakete und führt das Beispiel nicht aus.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Die Prüfung sollte `README_MISSING_PACKAGE_SCRIPT` an der Stelle `README.md:13` melden. Im [Beispiel](examples/quick-start-drift/README.md#quick-start) steht `npm run dev`. Das [Manifest](examples/quick-start-drift/package.json) definiert `start`. Ändern Sie den Befehl in `npm run start` und wiederholen Sie die Prüfung.

![Das Manifest definiert start. Ersetzen Sie in der README npm run dev durch npm run start.](assets/quick-start-drift.svg)

**Testen Sie Ihr eigenes Repository.** Ersetzen Sie `examples/quick-start-drift` durch den Pfad zum Repository. Mit `--json` können Sie die Ausgabe in Skripten verarbeiten. Mit `--strict` schlägt die Prüfung bereits bei Warnungen fehl.

## Wichtige Funktionen

| Ihre Aufgabe | Was RepoKeel Ihnen zeigt |
| --- | --- |
| [Eine README verbessern](docs/section-contract.md) | Fehlende Skripte, unklare Links und Probleme mit der Barrierefreiheit. Sehen Sie sich an, welche Gliederung RepoKeel anhand der Projektdateien vorschlägt. |
| [Einen öffentlichen Push vorbereiten](docs/using-repokeel.md#check-files-before-a-public-push) | Hinweise auf private Daten in Arbeitsdateien, in Dateien im Index und in HEAD. Prüfen Sie das vorgesehene Ziel und den Commit mit `share push-check`. |
| [Sicherheit prüfen](docs/security-reports.md) | Welche Risiken in Workflows zwischen zwei Commits hinzugekommen oder weggefallen sind. Die [Übersicht der Scans](docs/security-reports.md#record-scanner-coverage) unterscheidet abgeschlossene Prüfungen, fehlende Eingaben und Fehler. |
| [Einen PR voranbringen](docs/pr-decisions.md) | `pr next` erklärt, was das Review blockiert, und schlägt den nächsten Schritt vor. Ein Mensch entscheidet über den Merge. |

**Jedes Audit prüft, wie gut das Repository auf Post-Quanten-Kryptografie vorbereitet ist.** Suchen Sie in Code und Konfiguration nach Hinweisen auf Kryptografie. Prüfen Sie anschließend, welche Dateien der Scan erfasst hat. Mit `pqc check` erhalten Sie Details zu Dateien und Zeilen. Für unterstützte NGINX- und OpenSSH-Konfigurationen zeigt `pqc migrate` eine Vorschau des hybriden Schlüsselaustauschs. Überprüfen Sie den ausgehandelten Algorithmus in der Staging-Umgebung. [Migrationsleitfaden](packages/repokeel/references/post-quantum.md)

## Funktionsweise

![Prüfen Sie das Projekt, erstellen und prüfen Sie die Vorschau und wenden Sie die Änderungen an.](assets/review-flow.svg)

1. **Audit.** RepoKeel liest Ihre lokale Arbeitskopie und bewertet sechs Bereiche. Beginnen Sie mit den schwerwiegendsten Problemen und den zugehörigen Korrekturvorschlägen.
2. **Vorschau.** Prüfen Sie die Vorschläge für die README, die Governance-Dateien und die Workflows unter `.repokeel/preview/`. Vergleichen Sie die Entwürfe mit Ihren Texten.
3. **Anwenden.** Nach Ihrer Prüfung erstellt `apply --write` den Plan neu. Der Befehl behält vorhandene Governance-Dateien bei und sichert die Dateien, die er ersetzt. [Details zum Schreiben der Dateien](docs/using-repokeel.md#preview-and-apply-fixes)

## RepoKeel im eigenen Projekt nutzen

Verwenden Sie im RepoKeel-Klon **pnpm 10.33.0** und ersetzen Sie `../my-project` durch den Pfad zu Ihrer Arbeitskopie.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

Lassen Sie `--top 3` für den vollständigen Bericht weg. Für regelmäßige Prüfungen können Sie [die GitHub Action mit reinem Lesezugriff](examples/workflows/repokeel-audit.yml) bei Pull Requests oder nach einem Zeitplan ausführen.

## Coding-Agenten

Geben Sie Ihrem Assistenten den [RepoKeel-Skill](packages/repokeel/SKILL.md) und eine Arbeitskopie zur Prüfung. Beginnen Sie mit dieser Anfrage.

> Prüfe diese Arbeitskopie. Nenne die drei Befunde mit der höchsten Priorität, jeweils mit Dateipfad und Korrekturvorschlag. Sag mir, welche Prüfungen du ausgelassen hast. Warte auf meine Rückmeldung, bevor du Dateien änderst oder einen PR öffnest.

Für eine gemeinsame Einrichtung [legen Sie die RepoKeel-Revision im Projekt fest](docs/project-integration.md#pin-the-checkout). Führen Sie anschließend im Projektstamm diesen Befehl für die Vorschau aus.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

[Wählen Sie eine Umgebung](docs/project-integration.md#preview-and-install-the-project-skill) wie Codex, Claude Code, Cursor oder Gemini CLI. Prüfen Sie die Pfade, bevor Sie `--yes` hinzufügen. [Review an einen Bot übergeben](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [Referenz für Agenten](llms.txt)

## Status und Grenzen

Statische Prüfungen können Laufzeitverhalten übersehen. Prüfen Sie [ältere Commits](docs/using-repokeel.md#check-unpublished-commits) separat. Behandeln Sie die Rohberichte der Scanner vertraulich. Prüfen Sie die [CI-Ergebnisse](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) für den verwendeten Commit.

[Praxisleitfaden](docs/using-repokeel.md) · [CLI-Referenz](packages/repokeel/references/cli-commands.md) · [Architektur](docs/architecture.md) · [Bewertung](docs/scoring.md)

## Mitwirken

[Zum Projekt beitragen](CONTRIBUTING.md) · [Verhaltenskodex](CODE_OF_CONDUCT.md) · [Ein Sicherheitsproblem melden](SECURITY.md)

Wenn RepoKeel eine fehlerhafte Anweisung gefunden hat, markieren Sie das Repository mit einem Stern, um es wiederzufinden, oder [teilen Sie ein reproduzierbares Beispiel](CONTRIBUTING.md).

## Lizenz

[MIT](LICENSE). Marcos de Castro pflegt das Projekt. [Lizenz und Danksagung](docs/license-and-credit.md) · [RepoKeel zitieren](CITATION.cff)
