<!-- repokeel:translation lang=de source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

Finden Sie vor der Veröffentlichung Schnellstartbefehle, die auf fehlende Skripte verweisen, prüfen Sie Dateien auf private Daten und sehen Sie sich Korrekturen per CLI oder mit einem Coding-Agenten an. **Jedes Repository-Audit enthält eine Bestandsaufnahme für die Migration zur Post-Quanten-Kryptografie.**

[Schnellstart](#schnellstart) · [Zum Projekt hinzufügen](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <b>Deutsch</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Schnellstart

Probieren Sie die README-Prüfung mit Git und Node.js 20 oder neuer aus. Die Prüfung liest direkt aus der README und dem Paketmanifest.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Sie erhalten die Warnung `README_MISSING_PACKAGE_SCRIPT` bei `README.md:13`. Die [Beispiel-README](examples/quick-start-drift/README.md#quick-start) nennt `npm run dev`. Die zugehörige [package.json](examples/quick-start-drift/package.json) definiert `start`. Der richtige Befehl lautet `npm run start`.

![Ersetzen Sie npm run dev in README.md durch npm run start, damit der Befehl zum Skript in package.json passt.](assets/quick-start-drift.svg)

Geben Sie für Ihr eigenes Repository mit `--path` den Pfad zur lokalen Kopie an. Ergänzen Sie `--json` für eine strukturierte Ausgabe oder `--strict`, wenn eine Warnung die Prüfung fehlschlagen lassen soll.

## RepoKeel im eigenen Projekt nutzen

[Fügen Sie RepoKeel zu Ihrem Projekt hinzu](docs/project-integration.md), indem Sie es unter `tools/repokeel` als Git-Submodul einbinden. Legen Sie das Submodul auf einen vom Team geprüften Commit fest. So arbeiten alle mit derselben Version.

Für ein einzelnes Audit führen Sie die vollständige CLI mit **pnpm 10.33.0** in dem oben erstellten RepoKeel-Klon aus. Ersetzen Sie `../my-project` durch den Pfad zu Ihrer lokalen Projektkopie.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### Migration zur Post-Quanten-Kryptografie planen

Heute aufgezeichneter Datenverkehr kann noch Jahre später sensible Informationen enthalten. Beginnen Sie mit den TLS- und SSH-Einstellungen, die Ihr Team verwaltet. Das Audit zeigt erkannte kryptografische Verfahren und Lücken in der Prüfung. Dateien, Zeilen und Algorithmen zeigt dieser Befehl.

```sh
pnpm repokeel pqc check --path ../my-project
```

Für unterstützte NGINX- oder OpenSSH-Konfigurationsfragmente zeigt `pqc migrate` eine Umstellung auf hybriden Schlüsselaustausch an. Zum Schreiben ist der Hash der geprüften Datei erforderlich. Prüfen Sie den ausgehandelten Algorithmus vor dem Rollout in der Staging-Umgebung. [Migrationsleitfaden und Prüfbefehle](packages/repokeel/references/post-quantum.md)

### Mit einem Programmieragenten arbeiten

Prüfen Sie im Projektstamm die Vorschau der Skill-Dateien. [Wählen Sie Ihren Programmierassistenten](docs/project-integration.md#preview-and-install-the-project-skill) oder [übergeben Sie eine Prüfung an einen Bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant). Fügen Sie nach der Prüfung der Vorschau `--yes` hinzu.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

Sie können einem Agenten auch direkt den [RepoKeel-Skill](packages/repokeel/SKILL.md) nennen. Geben Sie den Pfad zur Projektkopie an und formulieren Sie einen Auftrag wie diesen.

> Prüfe diese lokale Projektkopie vor ihrem ersten öffentlichen Push. Zeige mir bis zu drei vorrangige Befunde mit den zugehörigen Dateipfaden. Zeige eine Vorschau der Korrekturen und warte auf meine Prüfung, bevor du Projektdateien änderst oder einen Pull Request öffnest.

### Was Sie mit RepoKeel tun können

- [Dateien vor dem ersten öffentlichen Push prüfen](docs/using-repokeel.md#check-files-before-a-public-push). `share check` sucht im Arbeitsverzeichnis, im Git-Index und in HEAD nach bekannten Mustern für private Daten. Gefundene Werte werden in der Ausgabe ausgeblendet. Prüfen Sie ältere Commits separat.
- [Vorgeschlagene Korrekturen prüfen](docs/using-repokeel.md#preview-and-apply-fixes). Prüfen Sie die Entwürfe für README, Governance-Dateien und Workflows in `.repokeel/preview/`. Beim Anwenden des Plans behält RepoKeel vorhandene Governance-Dateien bei und sichert Dateien vor dem Ersetzen.
- [Einen Pull Request vorbereiten](docs/using-repokeel.md#draft-a-pull-request). Prüfen Sie Commit-Nachrichten und entwerfen Sie eine PR-Beschreibung mit den ausgeführten und ausgelassenen Prüfungen. Sobald der PR offen ist, [zeigt `pr next`](docs/pr-decisions.md), warum er wartet oder welcher Schritt ansteht.
- [Regelmäßige Audits mit GitHub Actions ausführen](docs/github-audit.md). Lesen Sie die Job-Zusammenfassung zu Pull Requests oder geplanten Läufen. Beginnen Sie im Berichtsmodus mit dem [auf Commit-SHAs festgelegten Beispielworkflow mit reinem Lesezugriff](examples/workflows/repokeel-audit.yml).

Speichern Sie RepoKeel mit der Schaltfläche **Star** auf GitHub, damit Sie es bei Ihrer nächsten Repository-Prüfung wiederfinden.

### Sicherheitsänderungen prüfen

- [Workflow-Änderungen vergleichen](docs/security-reports.md#compare-committed-workflow-configurations). `security review` vergleicht offline zwei konkrete Git-Revisionen. Der Befehl erkennt veränderliche Action-Referenzen und weitreichende Schreibrechte. Er zeigt neue, fortbestehende und nicht mehr auftretende Befunde. Siehe [PR-Prüfworkflow mit reinem Lesezugriff](docs/github-audit.md#review-security-changes-in-pull-requests).
- [Einen SARIF-Bericht lesen](docs/security-reports.md#review-an-existing-security-report). `security summarize --file` liest einen vorhandenen Bericht lokal ein und unterscheidet eine leere Ergebnisliste von einem Scannerfehler. Bewahren Sie Rohberichte an einem privaten Ort auf.
- [JavaScript oder TypeScript mit CodeQL analysieren](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). Berechtigte Projekte können CodeQL mit einem optionalen Workflow auf einem von GitHub gehosteten Runner ausführen. RepoKeel fasst den Bericht zusammen.

Halten Sie für einen PR die vollständigen SHAs beider Commits und die Prüfungen auf der vorgeschlagenen Revision fest. Eine Person prüft die Befunde und Korrekturvorschläge. Überprüfen Sie Befunde im Anwendungscode an der betroffenen Revision.

## Dokumentation

[Aufgabenleitfaden](docs/using-repokeel.md) · [README-Abschnitte und barrierefreie Grafiken](docs/section-contract.md)

### Architektur

Die CLI prüft eine lokale Kopie in sechs Bereichen, plant Änderungen und wendet sie auf Anforderung an. [Paketarchitektur](docs/architecture.md) · [Befehlsreferenz](packages/repokeel/references/cli-commands.md)

### Status und Grenzen

Sehen Sie sich den CI-Lauf für den Commit an, den Sie verifizieren möchten. [Version](package.json) · [CI-Ergebnisse](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Tests](packages/core/test/)

### Mitwirken

[Leitfaden für Beiträge](CONTRIBUTING.md) · [Verhaltenskodex](CODE_OF_CONDUCT.md) · [Ein Sicherheitsproblem melden](SECURITY.md)

### Lizenz

[MIT](LICENSE). Marcos de Castro betreut RepoKeel. [Lizenz und Danksagung](docs/license-and-credit.md) · [RepoKeel zitieren](CITATION.cff)

Diese Seite ist eine Übersetzung der englischen README ([README.md](README.md)). Bei Abweichungen gilt die englische README.
