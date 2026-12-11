<!-- repokeel:translation lang=es source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**Detecta errores en las instrucciones de configuración antes de que los encuentren tus usuarios.** RepoKeel compara el README con los archivos del repositorio. Revisa las correcciones propuestas desde la CLI o con un agente de programación. Ejecuta auditorías de solo lectura en GitHub Actions.

[Inicio rápido](#inicio-rápido) · [Funciones destacadas](#funciones-destacadas) · [Cómo funciona](#cómo-funciona) · [Agentes de programación](#agentes-de-programación) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <b>Español</b> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Inicio rápido

Prueba un caso real de discrepancia con Git y Node.js 20 o posterior. La comprobación no instala paquetes ni ejecuta el ejemplo.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Deberías ver `README_MISSING_PACKAGE_SCRIPT` en `README.md:13`. El [ejemplo](examples/quick-start-drift/README.md#quick-start) indica que ejecutes `npm run dev`. El [manifiesto](examples/quick-start-drift/package.json) define `start`. Cambia el comando por `npm run start` y repite la comprobación.

![El manifiesto define start. En el README, sustituye npm run dev por npm run start.](assets/quick-start-drift.svg)

**Prueba tu propio repositorio** sustituyendo `examples/quick-start-drift` por su ruta. Añade `--json` para procesar la salida con scripts o `--strict` para que la comprobación falle si hay advertencias.

## Funciones destacadas

| Tu tarea | Qué te muestra RepoKeel |
| --- | --- |
| [Mejorar un README](docs/section-contract.md) | Scripts que faltan, enlaces poco claros y problemas de accesibilidad. Consulta la vista previa de una nueva estructura basada en los archivos del proyecto. |
| [Preparar un push público](docs/using-repokeel.md#check-files-before-a-public-push) | Patrones que indican posibles datos privados en los archivos de trabajo, en los preparados para el commit y en HEAD. Comprueba el destino y el commit propuestos con `share push-check`. |
| [Revisar un cambio de seguridad](docs/security-reports.md) | Qué riesgos han aparecido o desaparecido en los flujos de trabajo entre dos commits. La [cobertura de los escáneres](docs/security-reports.md#record-scanner-coverage) distingue las ejecuciones completadas, los datos de entrada que faltan y los fallos. |
| [Hacer avanzar una PR](docs/pr-decisions.md) | `pr next` explica qué bloquea la revisión y sugiere el siguiente paso. Una persona decide si se fusionan los cambios. |

**Cada auditoría evalúa si el repositorio está preparado para la criptografía poscuántica.** Busca indicios de uso de criptografía en el código y la configuración. Comprueba qué archivos se analizaron. Usa `pqc check` para consultar los detalles por archivo y línea. Con `pqc migrate`, previsualiza el intercambio híbrido de claves en las configuraciones compatibles de NGINX y OpenSSH. Verifica el algoritmo negociado en el entorno de preproducción. [Guía de migración](packages/repokeel/references/post-quantum.md)

## Cómo funciona

![Audita, genera una vista previa, revisa el borrador y aplica los cambios.](assets/review-flow.svg)

1. **Auditoría.** RepoKeel lee tu copia local y puntúa seis áreas. Empieza por los problemas más graves y las correcciones sugeridas.
2. **Vista previa.** Revisa las propuestas para el README, los archivos de gobernanza y los flujos de trabajo en `.repokeel/preview/`. Compara los borradores con tus textos.
3. **Aplicación.** Tras la revisión, `apply --write` vuelve a generar el plan. Conserva los archivos de gobernanza existentes y crea copias de seguridad de los que sustituye. [Consulta cómo se escriben los archivos](docs/using-repokeel.md#preview-and-apply-fixes)

## Usa RepoKeel en tu proyecto

Desde el clon de RepoKeel, usa **pnpm 10.33.0** y sustituye `../my-project` por la ruta de tu copia local.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

Omite `--top 3` para ver el informe completo. Para hacer revisiones periódicas, [añade la acción de GitHub de solo lectura](examples/workflows/repokeel-audit.yml) a las pull requests o programa su ejecución.

## Agentes de programación

Dale a tu asistente la [skill de RepoKeel](packages/repokeel/SKILL.md) y una copia local para revisar. Empieza con esta petición.

> Audita esta copia local. Indica los tres problemas de mayor prioridad, con las rutas de los archivos y las correcciones propuestas. Dime qué comprobaciones omitiste. Espera a que lo revise antes de editar archivos o abrir una PR.

Para compartir la configuración, [fija una revisión de RepoKeel en tu proyecto](docs/project-integration.md#pin-the-checkout). Después, ejecuta este comando desde la raíz del proyecto para obtener una vista previa.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

[Elige un entorno](docs/project-integration.md#preview-and-install-the-project-skill) como Codex, Claude Code, Cursor o Gemini CLI. Revisa las rutas antes de añadir `--yes`. [Delegar la revisión en un bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [Referencia para agentes](llms.txt)

## Estado y limitaciones

Las comprobaciones estáticas pueden pasar por alto comportamientos que solo se observan durante la ejecución. Revisa los [commits anteriores](docs/using-repokeel.md#check-unpublished-commits) por separado. Mantén en privado los informes sin procesar de los escáneres. Consulta los [resultados de la integración continua](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) del commit que utilizas.

[Guía de tareas](docs/using-repokeel.md) · [Referencia de la CLI](packages/repokeel/references/cli-commands.md) · [Arquitectura](docs/architecture.md) · [Puntuación](docs/scoring.md)

## Cómo contribuir

[Contribuir](CONTRIBUTING.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Informar de un problema de seguridad](SECURITY.md)

Si RepoKeel detectó una instrucción incorrecta, marca el repositorio con una estrella para volver a encontrarlo o [comparte un ejemplo reproducible](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE). Marcos de Castro se encarga del mantenimiento. [Licencia y créditos](docs/license-and-credit.md) · [Cómo citar RepoKeel](CITATION.cff)
