<!-- repokeel:translation lang=de source=README.md source-sha256=1ed021914bbe4e9ff05f94396a6a199d92c4c10902a4efa1e5d0938cecfc0b21 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

RepoKeel ist eine CLI und ein Skill für Programmieragenten zur Pflege von GitHub-Repositories. Finden Sie veraltete README-Befehle, prüfen Sie Dateien vor einem öffentlichen Push oder sehen Sie sich die Änderungen an, die ein Agent für Ihr Projekt vorschlägt.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <b>Deutsch</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Was ein Audit erkennt

Die [Beispiel-README](examples/quick-start-drift/README.md#quick-start) fordert neue Mitwirkende auf, `npm run dev` auszuführen. Die [package.json](examples/quick-start-drift/package.json) definiert nur `start`. RepoKeel meldet die Zeile, bevor jemand den Befehl ausführt. Ändern Sie den Befehl in der README in `npm run start`. Damit entspricht die Anleitung dem vorhandenen Skript.

![In README.md npm run dev durch npm run start ersetzen, damit der Befehl zum Skript in package.json passt.](assets/quick-start-drift.svg)

## Schnellstart

Mit Git und Node.js 20 oder neuer können Sie die README-Prüfung direkt in einem Klon ausprobieren. Sie läuft ohne die Installation von Abhängigkeiten oder die Ausführung von Projektskripten.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Achten Sie auf `README_MISSING_PACKAGE_SCRIPT` bei `README.md:13`. Ersetzen Sie den Beispielpfad durch den Pfad Ihrer lokalen Projektkopie, um Ihr eigenes Projekt zu prüfen. Ergänzen Sie `--json` zur Verwendung in einem Skript oder `--strict`, damit eine Warnung zum Fehlschlagen der Prüfung führt.

## Sicherheitsänderungen vor dem Teilen prüfen

| Prüfung | Umfang und Nachweise |
| --- | --- |
| **Nativ: `security review`** | Vergleichen Sie offline die eingecheckte GitHub-Workflow- und Action-Konfiguration zweier exakter Revisionen, einschließlich Berechtigungen und unveränderlicher Action-Referenzen. Unterscheiden Sie neue, fortbestehende und nicht mehr beobachtete Befunde. [Lokale Prüfung und schreibgeschützte CI mit vertrauenswürdigem, fest referenziertem Prüfer](docs/github-audit.md). |
| **Importiert: `security summarize --file`** | Lesen Sie einen vorhandenen SARIF-Bericht lokal. Eine leere Ergebnisliste und ein fehlgeschlagener Scanner-Lauf sind unterschiedliche Zustände. RepoKeel führt den Scanner nicht aus. [Bericht und Ausführungsstatus lesen](docs/security-reports.md). |
| **Anwendungscode** | GitHub CodeQL prüft JavaScript und TypeScript auf einem gehosteten Runner. RepoKeel fasst den Bericht zusammen. [CodeQL-Workflow](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). |
| **Vor Veröffentlichung: `share check`** | Prüfen Sie Arbeitsdateien, den Git-Index und HEAD auf unterstützte Muster für private Daten und unverarbeitete Sicherheitsberichte. Halten Sie Rohberichte privat; eigene Dateinamen und ältere Commits benötigen eine gesonderte Prüfung. [Prüfungen vor dem Teilen und Grenzen](docs/using-repokeel.md#check-files-before-a-public-push). |

Vergleichen Sie nach der unten beschriebenen Einrichtung der vollständigen CLI den vorherigen Commit mit HEAD in Ihrem Projekt. Ersetzen Sie `../my-project` durch dessen lokalen Pfad. Bewahren Sie die SARIF-Datei in einem separaten privaten Verzeichnis auf.

```sh
BASE_SHA=$(git -C ../my-project rev-parse HEAD~1)
HEAD_SHA=$(git -C ../my-project rev-parse HEAD)
pnpm repokeel security review --path ../my-project --base "$BASE_SHA" --head "$HEAD_SHA" --json
pnpm repokeel security summarize --path ../private-reports --file audit.sarif --json
pnpm repokeel share check --path ../my-project --strict
```

Halten Sie für einen PR beide vollständigen SHA-Werte und die auf der exakt vorgeschlagenen Revision ausgeführten Prüfungen fest. Eine Person prüft Befunde und vorgeschlagene Korrekturen. Die native Prüfung liest die Workflow-Konfiguration. Prüfen Sie Befunde im Anwendungscode an der betroffenen Revision.

## RepoKeel für Ihr Projekt verwenden

| Wenn Sie … möchten | Das erhalten Sie |
| --- | --- |
| [Den ersten öffentlichen Push vorbereiten](docs/using-repokeel.md#check-files-before-a-public-push) | Prüfen Sie Arbeitsverzeichnis, vorgemerkte Dateien und den letzten Commit auf private Pfade oder Zugangsdaten. Der Bericht blendet gefundene Werte aus. |
| [Ein Repository einrichten oder reparieren](docs/using-repokeel.md#preview-and-apply-fixes) | Prüfen Sie vorgeschlagene README-, Governance- und Workflow-Dateien in `.repokeel/preview/`. Beim Anwenden des Plans bleiben vorhandene Governance-Dateien erhalten. Ersetzte Dateien werden zuvor gesichert. |
| [Einen Pull Request vorbereiten](docs/using-repokeel.md#draft-a-pull-request) | Prüfen Sie Commit-Nachrichten und entwerfen Sie eine PR-Beschreibung mit ausgeführten und ausgelassenen Prüfungen. Sie entscheiden, wann Sie pushen und den PR öffnen. |
| [Pull Requests auditieren und wöchentliche Prüfungen ausführen](docs/github-audit.md) | Erhalten Sie eine Job-Zusammenfassung in GitHub Actions mit Repository-Berechtigungen nur zum Lesen. Beginnen Sie im Berichtsmodus und aktivieren Sie die Durchsetzung der Regeln, sobald Ihr Team bereit ist. |

Installieren Sie für die vollständige CLI zuerst **pnpm 10.33.0**. Auditieren Sie Ihr Projekt aus der lokalen RepoKeel-Kopie. Ersetzen Sie dafür `../my-project` durch den Projektpfad.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**Arbeiten Sie mit einem Programmieragenten?** Geben Sie ihm den [RepoKeel-Skill](packages/repokeel/SKILL.md), die lokale Zielkopie und eine Anfrage wie diese.

> Prüfe diese lokale Projektkopie vor ihrem ersten öffentlichen Push. Zeige mir bis zu drei vorrangige Befunde mit ihren Dateipfaden. Erstelle eine Vorschau der Korrekturen und warte auf meine Prüfung, bevor du Projektdateien bearbeitest oder einen Pull Request öffnest.

Nutzen Sie die **Star**-Schaltfläche von GitHub, um RepoKeel für Ihre nächste Repository-Prüfung zu speichern.

## Architektur

Die CLI liest Projektdateien. Das Audit meldet Befunde in sechs Bereichen. Der Planer bereitet Änderungen zur Prüfung vor, und der Applier schreibt sie auf Anforderung. [Paketarchitektur](docs/architecture.md) · [Befehlsreferenz](packages/repokeel/references/cli-commands.md)

## Status und Grenzen

Eine Workflow-Datei zeigt, dass CI konfiguriert ist. Prüfen Sie den Workflow-Lauf für den Commit, den Sie verifizieren müssen. [Version](package.json) · [CI-Ergebnisse](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Tests](packages/core/test/)

## Dokumentation

[Aufgabenleitfaden](docs/using-repokeel.md) · [README-Abschnitte und barrierefreie Grafiken](docs/section-contract.md) · [Beispiel für einen GitHub-Workflow](examples/workflows/repokeel-audit.yml) · [Sicherheitsbericht prüfen](docs/security-reports.md)

## Mitwirken

[Leitfaden für Beiträge](CONTRIBUTING.md) · [Verhaltenskodex](CODE_OF_CONDUCT.md) · [Ein Sicherheitsproblem melden](SECURITY.md)

## Lizenz

[MIT](LICENSE). Gepflegt von Marcos de Castro. [Lizenz und Danksagung](docs/license-and-credit.md) · [RepoKeel zitieren](CITATION.cff)

Diese Seite ist eine Übersetzung der englischen README ([README.md](README.md)). Bei Abweichungen gilt die englische README.
