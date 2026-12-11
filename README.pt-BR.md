<!-- repokeel:translation lang=pt-BR source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**Identifique erros nas instruções de configuração antes que seus usuários os encontrem.** O RepoKeel compara o README com os arquivos do repositório. Veja as correções propostas na CLI ou com um agente de programação. Execute auditorias em modo somente leitura no GitHub Actions.

[Início rápido](#início-rápido) · [Destaques](#destaques) · [Como funciona](#como-funciona) · [Agentes de programação](#agentes-de-programação) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <b>Português (Brasil)</b> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Início rápido

Use o Git e o Node.js 20 ou superior para testar um caso real de divergência. A verificação dispensa a instalação de pacotes e não executa o exemplo.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

A verificação deve indicar `README_MISSING_PACKAGE_SCRIPT` em `README.md:13`. O [exemplo](examples/quick-start-drift/README.md#quick-start) recomenda `npm run dev`. O [manifesto](examples/quick-start-drift/package.json) define `start`. Troque o comando por `npm run start` e repita a verificação.

![O manifesto define start. No README, troque npm run dev por npm run start.](assets/quick-start-drift.svg)

**Teste seu repositório** substituindo `examples/quick-start-drift` pelo caminho dele. Adicione `--json` para usar a saída em scripts ou `--strict` para tratar avisos como falhas.

## Destaques

| Sua tarefa | O que o RepoKeel mostra |
| --- | --- |
| [Melhorar um README](docs/section-contract.md) | Scripts ausentes, links pouco claros e problemas de acessibilidade. Veja uma prévia da nova estrutura com base nos arquivos do projeto. |
| [Preparar um push público](docs/using-repokeel.md#check-files-before-a-public-push) | Padrões que indicam dados privados nos arquivos de trabalho, nos arquivos preparados para o commit e em HEAD. Confira o destino e o commit propostos com `share push-check`. |
| [Revisar uma mudança de segurança](docs/security-reports.md) | Quais riscos nos fluxos de trabalho surgiram ou desapareceram entre dois commits. A [cobertura dos scanners](docs/security-reports.md#record-scanner-coverage) distingue execuções concluídas, dados de entrada ausentes e falhas. |
| [Dar andamento a um PR](docs/pr-decisions.md) | `pr next` explica o que impede a revisão e sugere a próxima ação. Uma pessoa decide se faz o merge. |

**Toda auditoria do repositório avalia o preparo para a criptografia pós-quântica.** Identifique indícios de uso de criptografia no código e nas configurações. Confira quais arquivos a análise cobriu. Use `pqc check` para ver detalhes por arquivo e linha. Para configurações compatíveis do NGINX e do OpenSSH, veja uma prévia da troca híbrida de chaves com `pqc migrate`. Verifique o algoritmo negociado no ambiente de homologação. [Guia de migração](packages/repokeel/references/post-quantum.md)

## Como funciona

![Audite, gere a prévia, revise o rascunho e aplique as mudanças.](assets/review-flow.svg)

1. **Auditoria.** O RepoKeel lê sua cópia local e dá uma nota a cada uma das seis áreas. Comece pelos problemas mais graves e pelas correções sugeridas.
2. **Prévia.** Confira as propostas para o README, os arquivos de governança e os fluxos de trabalho em `.repokeel/preview/`. Compare os rascunhos com seus textos.
3. **Aplicação.** Após a revisão, `apply --write` refaz o plano. O comando mantém os arquivos de governança existentes e cria cópias de segurança dos arquivos que substitui. [Confira como o comando grava os arquivos](docs/using-repokeel.md#preview-and-apply-fixes)

## Use o RepoKeel no seu projeto

No clone do RepoKeel, use o **pnpm 10.33.0** e substitua `../my-project` pelo caminho da sua cópia local.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

Omita `--top 3` para ver o relatório completo. Para revisões recorrentes, [adicione a ação do GitHub em modo somente leitura](examples/workflows/repokeel-audit.yml) aos pull requests ou agende a execução.

## Agentes de programação

Forneça ao assistente a [skill do RepoKeel](packages/repokeel/SKILL.md) e uma cópia local para revisar. Comece com este pedido.

> Audite esta cópia local. Liste os três problemas prioritários com os caminhos dos arquivos e as correções propostas. Informe quais verificações você pulou. Aguarde minha revisão antes de editar arquivos ou abrir um PR.

Para compartilhar a configuração, [fixe uma revisão do RepoKeel no projeto](docs/project-integration.md#pin-the-checkout). Depois, execute este comando na raiz do projeto para ver a prévia.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

[Escolha um ambiente](docs/project-integration.md#preview-and-install-the-project-skill), como Codex, Claude Code, Cursor ou Gemini CLI. Revise os caminhos antes de adicionar `--yes`. [Delegar a revisão a um bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [Referência para agentes](llms.txt)

## Estado atual e limitações

As verificações estáticas podem deixar passar problemas que só aparecem durante a execução. Revise [commits anteriores](docs/using-repokeel.md#check-unpublished-commits) separadamente. Mantenha os relatórios brutos dos scanners em sigilo. Confira os [resultados da integração contínua](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) do commit que você usa.

[Guia de tarefas](docs/using-repokeel.md) · [Referência da CLI](packages/repokeel/references/cli-commands.md) · [Arquitetura](docs/architecture.md) · [Pontuação](docs/scoring.md)

## Como contribuir

[Contribuir](CONTRIBUTING.md) · [Código de conduta](CODE_OF_CONDUCT.md) · [Relatar um problema de segurança](SECURITY.md)

Se o RepoKeel detectou uma instrução incorreta, marque o repositório com uma estrela para encontrá-lo de novo ou [compartilhe um exemplo reproduzível](CONTRIBUTING.md).

## Licença

[MIT](LICENSE). Mantido por Marcos de Castro. [Licença e créditos](docs/license-and-credit.md) · [Como citar o RepoKeel](CITATION.cff)
