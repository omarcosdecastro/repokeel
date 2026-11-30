<!-- repokeel:translation lang=pt-BR source=README.md source-sha256=f7e4c93d46695c0b8df2798a04c3b31b87b69ec2639133cfff7dc70d1f07b9b7 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> Esta página é uma tradução do README em inglês ([README.md](README.md)). Se as duas versões divergirem, vale o README em inglês.

# RepoKeel

> O RepoKeel verifica um repositório do GitHub com base nos próprios arquivos. Quem mantém o projeto pode revisar mudanças no README, nas orientações e nos fluxos de CI antes de aplicá-las.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <b>Português (Brasil)</b> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="Fluxo de exemplo da auditoria à revisão e aplicação das mudanças" width="100%" />
</div>

## Início rápido

Use Node.js 20 ou superior e pnpm 10.33.0. No terminal, audite o exemplo incluído neste repositório.

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

O relatório JSON traz uma nota para cada uma das seis áreas e uma lista `findings`. Cada item identifica o arquivo afetado quando essa informação está disponível.

## Escolha uma tarefa

Execute os comandos na pasta do RepoKeel. Defina `REPO` com o caminho absoluto da cópia local do seu projeto.

| Tarefa | Por onde começar |
| --- | --- |
| Auditar sua cópia local sem alterar arquivos | `pnpm repokeel audit --path "${REPO:?}"` |
| Revisar as correções propostas | `pnpm repokeel apply --path "${REPO:?}" --preview` |
| Verificar mensagens de commit | `pnpm repokeel commit check --path "${REPO:?}"` |
| Preparar um pull request com os resultados dos testes | [Como preparar um pull request (em inglês)](docs/using-repokeel.md#draft-a-pull-request) |
| Rodar uma auditoria semanal no GitHub | [Configurar a auditoria no GitHub (em inglês)](docs/github-audit.md) |

O [guia de tarefas (em inglês)](docs/using-repokeel.md) traz comandos e exemplos de pedidos que você pode fazer a um agente.

## Arquitetura

A CLI lê os arquivos do projeto e coleta evidências. O planejador usa essas evidências para preparar mudanças. `apply --preview` grava os rascunhos em `.repokeel/preview/`. Após a revisão, `apply --write` atualiza o projeto e guarda uma cópia dos arquivos que substitui.

## Estado e limitações

[0.1.0](package.json) · [Licença MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [Testes](packages/core/test/)

Um arquivo de workflow indica que a CI está configurada. Consulte a execução do workflow para saber se um commit passou. As consultas a configurações do GitHub e a pull requests exigem acesso ao repositório de destino.

## Documentação

- [Comandos da CLI e arquivos que alteram](packages/repokeel/references/cli-commands.md)
- [Seções do README e recursos visuais acessíveis](docs/section-contract.md)
- [Skill para agentes e instruções de uso](packages/repokeel/SKILL.md)
- [Arquitetura dos pacotes](docs/architecture.md)

## Como contribuir

[Guia de contribuição](CONTRIBUTING.md) · [Código de conduta](CODE_OF_CONDUCT.md) · [Comunicar um problema de segurança](SECURITY.md)

## Licença

[MIT](LICENSE). Marcos de Castro mantém o projeto.

Consulte [licença e créditos (em inglês)](docs/license-and-credit.md) ou cite o RepoKeel com [CITATION.cff](CITATION.cff).
