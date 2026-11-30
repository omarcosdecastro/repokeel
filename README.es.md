<!-- repokeel:translation lang=es source=README.md source-sha256=1ed021914bbe4e9ff05f94396a6a199d92c4c10902a4efa1e5d0938cecfc0b21 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

RepoKeel es una CLI y una skill para agentes de programación que ayuda a mantener repositorios de GitHub. Detecta un comando desactualizado en el README, comprueba archivos antes de un push público o revisa una vista previa de los cambios que un agente propone para tu proyecto.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <b>Español</b> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Mira lo que detecta una auditoría

El [README de ejemplo](examples/quick-start-drift/README.md#quick-start) indica a una persona que empieza a colaborar que ejecute `npm run dev`. El [package.json](examples/quick-start-drift/package.json) solo define `start`. RepoKeel señala la línea antes de que alguien ejecute el comando. Cambia el comando del README a `npm run start` para usar el script que define el proyecto.

![En README.md, cambia npm run dev por npm run start para que coincida con el script de package.json.](assets/quick-start-drift.svg)

## Inicio rápido

Con Git y Node.js 20 o posterior, prueba la comprobación del README directamente desde un clon. Funciona sin instalar dependencias ni ejecutar scripts del proyecto.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Busca `README_MISSING_PACKAGE_SCRIPT` en `README.md:13`. Para comprobar tu propio proyecto, sustituye la ruta del ejemplo por la de tu copia local. Añade `--json` para usar el resultado en un script o `--strict` para que una advertencia haga fallar la comprobación.

## Revisa los cambios de seguridad antes de compartir

| Comprobación | Alcance y evidencias |
| --- | --- |
| **Nativa: `security review`** | Compara sin conexión la configuración de workflows y actions de GitHub entre dos revisiones exactas ya confirmadas, incluidas las autorizaciones y las referencias inmutables de las actions. Distingue hallazgos nuevos, persistentes y ya no observados. [Revisión local y CI de solo lectura con un auditor fiable fijado](docs/github-audit.md). |
| **Importada: `security summarize --file`** | Lee localmente un informe SARIF existente. Una lista de resultados vacía y una ejecución fallida del escáner son estados distintos. RepoKeel no ejecuta el escáner. [Lee el informe y el estado de ejecución](docs/security-reports.md). |
| **Código de la aplicación** | CodeQL de GitHub analiza JavaScript y TypeScript en un runner alojado. RepoKeel resume el informe. [Workflow de CodeQL](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). |
| **Antes de publicar: `share check`** | Examina los archivos de trabajo, el índice de Git y HEAD en busca de patrones reconocidos de datos privados e informes de seguridad sin procesar. Mantén esos informes privados; los nombres personalizados y los commits antiguos necesitan otra revisión. [Comprobaciones de publicación y límites](docs/using-repokeel.md#check-files-before-a-public-push). |

Después de configurar la CLI completa que aparece abajo, compara el commit anterior con HEAD en tu proyecto. Sustituye `../my-project` por la ruta de su copia local. Mantén el archivo SARIF en otro directorio privado.

```sh
BASE_SHA=$(git -C ../my-project rev-parse HEAD~1)
HEAD_SHA=$(git -C ../my-project rev-parse HEAD)
pnpm repokeel security review --path ../my-project --base "$BASE_SHA" --head "$HEAD_SHA" --json
pnpm repokeel security summarize --path ../private-reports --file audit.sarif --json
pnpm repokeel share check --path ../my-project --strict
```

Para una PR, registra ambos SHA completos y las comprobaciones ejecutadas sobre la revisión exacta propuesta. Una persona revisa los hallazgos y las correcciones propuestas. La revisión nativa lee la configuración de los workflows. Verifica cada hallazgo de la aplicación en la revisión afectada.

## Usa RepoKeel en tu proyecto

| Cuando necesitas… | Qué obtienes |
| --- | --- |
| [Preparar el primer push público](docs/using-repokeel.md#check-files-before-a-public-push) | Comprueba el árbol de trabajo, los archivos preparados para commit y el último commit para detectar rutas privadas o credenciales. El informe oculta los valores coincidentes. |
| [Configurar o reparar un repositorio](docs/using-repokeel.md#preview-and-apply-fixes) | Revisa los archivos propuestos de README, gobernanza y workflows en `.repokeel/preview/`. Al aplicar el plan, se conservan los archivos de gobernanza existentes y se crean copias de seguridad de los archivos sustituidos. |
| [Preparar un pull request](docs/using-repokeel.md#draft-a-pull-request) | Comprueba los mensajes de commit y redacta la descripción de un PR con las comprobaciones realizadas y las omitidas. Tú decides cuándo hacer el push y abrir el PR. |
| [Auditar pull requests y ejecutar comprobaciones semanales](docs/github-audit.md) | Recibe un resumen de job de GitHub Actions con permisos de repositorio de solo lectura. Empieza en modo de informe y activa la aplicación de las reglas cuando tu equipo esté preparado. |

Para usar la CLI completa, instala primero **pnpm 10.33.0**. Desde la copia local de RepoKeel, audita tu proyecto sustituyendo `../my-project` por su ruta.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**¿Trabajas con un agente de programación?** Dale la [skill de RepoKeel](packages/repokeel/SKILL.md), la copia local de destino y una petición como esta.

> Audita esta copia local antes de su primer push público. Muéstrame hasta tres hallazgos prioritarios con las rutas de sus archivos. Genera una vista previa de las correcciones y espera mi revisión antes de editar archivos del proyecto o abrir un pull request.

Usa el botón **Star** de GitHub para guardar RepoKeel para tu próxima revisión de repositorio.

## Arquitectura

La CLI lee los archivos del proyecto. La auditoría informa de hallazgos en seis áreas. El planificador prepara cambios para su revisión y el aplicador los escribe cuando se solicita. [Arquitectura de los paquetes](docs/architecture.md) · [Referencia de comandos](packages/repokeel/references/cli-commands.md)

## Estado y limitaciones

Un archivo de workflow muestra que la CI está configurada. Consulta la ejecución del workflow para el commit que necesitas verificar. [Versión](package.json) · [Resultados de CI](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Pruebas](packages/core/test/)

## Documentación

[Guía de tareas](docs/using-repokeel.md) · [Secciones del README y elementos visuales accesibles](docs/section-contract.md) · [Ejemplo de workflow de GitHub](examples/workflows/repokeel-audit.yml) · [Revisar un informe de seguridad](docs/security-reports.md)

## Contribuir

[Guía de contribución](CONTRIBUTING.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Informar de un problema de seguridad](SECURITY.md)

## Licencia

[MIT](LICENSE). Mantenido por Marcos de Castro. [Licencia y créditos](docs/license-and-credit.md) · [Citar RepoKeel](CITATION.cff)

Esta página es una traducción del README en inglés ([README.md](README.md)). Si ambas versiones difieren, prevalece el README en inglés.
