<!-- repokeel:translation lang=es source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

Antes de publicar, detecta comandos de inicio rápido que apuntan a scripts ausentes, busca datos privados en los archivos y permite revisar correcciones con la CLI o un agente de programación. **Cada auditoría del repositorio incluye un inventario para la migración a la criptografía poscuántica.**

[Inicio rápido](#inicio-rápido) · [Añade RepoKeel a tu proyecto](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <b>Español</b> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Inicio rápido

Prueba la comprobación del README con Git y Node.js 20 o posterior. La comprobación lee directamente el README y el manifiesto del paquete.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Verás la advertencia `README_MISSING_PACKAGE_SCRIPT` en `README.md:13`. El [README de ejemplo](examples/quick-start-drift/README.md#quick-start) indica `npm run dev`. Su [package.json](examples/quick-start-drift/package.json) define `start`. El comando correcto es `npm run start`.

![Sustituye npm run dev por npm run start en README.md para usar el script definido en package.json.](assets/quick-start-drift.svg)

Para comprobar tu propio repositorio, indica la ruta de su copia local en `--path`. Añade `--json` para obtener una salida estructurada o `--strict` para que las advertencias hagan fallar la comprobación.

## Usa RepoKeel en tu proyecto

[Añade RepoKeel a tu proyecto](docs/project-integration.md) como submódulo Git en `tools/repokeel`. Fija el submódulo a un commit que tu equipo haya revisado para que todos usen la misma versión.

Para una auditoría puntual, ejecuta la CLI completa con **pnpm 10.33.0** desde el clon de RepoKeel creado arriba. Sustituye `../my-project` por la ruta de la copia local de tu proyecto.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### Planifica la migración a la criptografía poscuántica

Los datos del tráfico capturado hoy pueden seguir siendo sensibles durante años. Empieza por la configuración TLS y SSH que controla tu equipo. La auditoría indica qué señales criptográficas encontró y dónde la cobertura fue incompleta. Este comando muestra los archivos, las líneas y los algoritmos.

```sh
pnpm repokeel pqc check --path ../my-project
```

En fragmentos de configuración compatibles de NGINX u OpenSSH, `pqc migrate` permite previsualizar un intercambio de claves híbrido. Para escribir se requiere el hash del archivo revisado. Verifica el algoritmo negociado en preproducción antes del despliegue. [Guía de migración y comandos de verificación](packages/repokeel/references/post-quantum.md)

### Usa RepoKeel con un agente de programación

Desde la raíz del proyecto, revisa la vista previa de los archivos de la skill. [Elige tu asistente de código](docs/project-integration.md#preview-and-install-the-project-skill) o [encarga una revisión a un bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant). Después de revisar la vista previa, añade `--yes`.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

También puedes indicar al agente dónde está la [skill de RepoKeel](packages/repokeel/SKILL.md). Dale la ruta de la copia local del proyecto y un encargo como este.

> Audita esta copia local antes de su primer push público. Muéstrame hasta tres hallazgos prioritarios con las rutas de los archivos. Prepara una vista previa de las correcciones y espera mi revisión antes de editar archivos del proyecto o abrir un pull request.

### Qué puedes hacer

- [Revisa los archivos antes del primer push público](docs/using-repokeel.md#check-files-before-a-public-push). `share check` busca patrones reconocidos de datos privados en el árbol de trabajo, el índice y HEAD. Oculta los valores detectados. Revisa por separado los commits anteriores.
- [Consulta las correcciones propuestas](docs/using-repokeel.md#preview-and-apply-fixes). Revisa las propuestas de cambios para el README, los archivos de gobernanza y los flujos de trabajo en `.repokeel/preview/`. Al aplicar el plan, RepoKeel conserva los archivos de gobernanza existentes y hace una copia de los que sustituye.
- [Prepara un pull request](docs/using-repokeel.md#draft-a-pull-request). Comprueba los mensajes de commit y redacta una descripción que indique qué comprobaciones se hicieron y cuáles se omitieron. Una vez abierto el PR, [usa `pr next`](docs/pr-decisions.md) para saber por qué está en espera o qué hacer a continuación.
- [Ejecuta auditorías periódicas con GitHub Actions](docs/github-audit.md). Consulta el resumen generado en cada pull request o ejecución programada. Empieza en modo de informe con el [flujo de trabajo de ejemplo, fijado a un commit y con acceso de solo lectura](examples/workflows/repokeel-audit.yml).

Usa el botón **Star** de GitHub para guardar RepoKeel y encontrarlo cuando vuelvas a revisar un repositorio.

### Revisa los cambios de seguridad

- [Compara cambios en los flujos de trabajo](docs/security-reports.md#compare-committed-workflow-configurations). `security review` compara dos revisiones exactas de Git sin conexión. Busca referencias mutables a acciones y permisos amplios de escritura. Señala los hallazgos nuevos, los que persisten y los que ya no aparecen. Consulta el [flujo de revisión de PR con acceso de solo lectura](docs/github-audit.md#review-security-changes-in-pull-requests).
- [Lee un informe SARIF](docs/security-reports.md#review-an-existing-security-report). `security summarize --file` lee un informe existente en local y distingue una lista de resultados vacía de un fallo del escáner. Mantén los informes sin procesar en privado.
- [Analiza JavaScript o TypeScript con CodeQL](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). Los proyectos que cumplan los requisitos pueden ejecutar CodeQL con un flujo opcional en un runner alojado por GitHub. RepoKeel resume el informe generado.

Para un PR, registra los SHA completos de los dos commits y las comprobaciones ejecutadas en la revisión propuesta. Una persona revisa los hallazgos y las correcciones propuestas. Verifica los hallazgos del código de la aplicación en la revisión afectada.

## Documentación

[Guía por tareas](docs/using-repokeel.md) · [Secciones del README e ilustraciones accesibles](docs/section-contract.md)

### Arquitectura

La CLI audita una copia local en seis áreas, prepara cambios y los aplica cuando se lo pides. [Arquitectura de los paquetes](docs/architecture.md) · [Referencia de comandos](packages/repokeel/references/cli-commands.md)

### Estado y limitaciones

Consulta la ejecución de CI del commit que necesitas verificar. [Versión](package.json) · [Resultados de CI](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Pruebas](packages/core/test/)

### Contribuir

[Guía de contribución](CONTRIBUTING.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Informa de un problema de seguridad](SECURITY.md)

### Licencia

[MIT](LICENSE). Marcos de Castro mantiene RepoKeel. [Licencia y créditos](docs/license-and-credit.md) · [Cita RepoKeel](CITATION.cff)

Esta página es una traducción del README en inglés ([README.md](README.md)). Si ambas versiones difieren, prevalece el README en inglés.
