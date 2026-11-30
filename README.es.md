<!-- repokeel:translation lang=es source=README.md source-sha256=f7e4c93d46695c0b8df2798a04c3b31b87b69ec2639133cfff7dc70d1f07b9b7 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Esta página es una traducción del README en inglés ([README.md](README.md)). Si ambas versiones difieren, prevalece el README en inglés.

# RepoKeel

> RepoKeel comprueba un repositorio de GitHub a partir de sus propios archivos. Quienes mantienen el proyecto pueden revisar los cambios propuestos en el README, las guías y los flujos de CI antes de aplicarlos.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <b>Español</b> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="Ejemplo del proceso de auditoría, revisión y aplicación de cambios" width="100%" />
</div>

## Inicio rápido

Usa Node.js 20 o posterior y pnpm 10.33.0. Desde una terminal, audita el ejemplo incluido en este repositorio.

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

El informe JSON contiene una puntuación para cada una de las seis áreas y una lista `findings`. Cada hallazgo indica el archivo afectado cuando se conoce.

## Elige una tarea

Ejecuta estos comandos desde la copia local de RepoKeel. Asigna a `REPO` la ruta absoluta a la copia local de tu proyecto.

| Tarea | Por dónde empezar |
| --- | --- |
| Auditar tu copia local sin modificarla | `pnpm repokeel audit --path "${REPO:?}"` |
| Revisar las correcciones propuestas | `pnpm repokeel apply --path "${REPO:?}" --preview` |
| Comprobar los mensajes de commit | `pnpm repokeel commit check --path "${REPO:?}"` |
| Preparar un pull request con los resultados de tus pruebas | [Guía para preparar un pull request (en inglés)](docs/using-repokeel.md#draft-a-pull-request) |
| Ejecutar una auditoría semanal en GitHub | [Configurar la auditoría en GitHub (en inglés)](docs/github-audit.md) |

La [guía de tareas (en inglés)](docs/using-repokeel.md) incluye comandos y ejemplos de lo que puedes pedirle a un agente.

## Arquitectura

La CLI reúne datos de los archivos del proyecto. El planificador usa esos datos para preparar cambios. `apply --preview` guarda los borradores en `.repokeel/preview/`. Tras revisarlos, `apply --write` actualiza el proyecto y guarda una copia de los archivos que sustituye.

## Estado y limitaciones

[0.1.0](package.json) · [Licencia MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [Pruebas](packages/core/test/)

Un archivo de flujo de trabajo indica que la CI está configurada. Consulta la ejecución correspondiente para ver si un commit superó las pruebas. Las consultas sobre la configuración de GitHub y las pull requests requieren acceso al repositorio de destino.

## Documentación

- [Comandos de la CLI y archivos que modifican](packages/repokeel/references/cli-commands.md)
- [Secciones del README y elementos visuales accesibles](docs/section-contract.md)
- [Skill para agentes y procedimientos](packages/repokeel/SKILL.md)
- [Arquitectura de los paquetes](docs/architecture.md)

## Cómo contribuir

[Guía de contribución](CONTRIBUTING.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Comunicar un problema de seguridad](SECURITY.md)

## Licencia

[MIT](LICENSE). Marcos de Castro mantiene el proyecto.

Consulta [la licencia y los créditos (en inglés)](docs/license-and-credit.md) o cita RepoKeel con [CITATION.cff](CITATION.cff).
