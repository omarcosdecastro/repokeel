<!-- repokeel:translation lang=pt-BR source=README.md source-sha256=1ed021914bbe4e9ff05f94396a6a199d92c4c10902a4efa1e5d0938cecfc0b21 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

O RepoKeel ajuda a manter repositórios do GitHub pela linha de comando ou com um agente de programação. Encontre comandos desatualizados no README, revise arquivos antes de um push público e veja as mudanças propostas pelo agente antes de aplicá-las.

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <b>Português (Brasil)</b> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Veja o que uma auditoria detecta

O [README de exemplo](examples/quick-start-drift/README.md#quick-start) orienta um novo colaborador a executar `npm run dev`. O [package.json](examples/quick-start-drift/package.json) define apenas `start`. O RepoKeel sinaliza a linha antes que alguém execute o comando. No README, troque o comando por `npm run start` para usar o script que o projeto oferece.

![No README.md, troque npm run dev por npm run start para corresponder ao script em package.json.](assets/quick-start-drift.svg)

## Início rápido

Com Git e Node.js 20 ou superior, experimente a verificação do README diretamente em um clone. Ela funciona sem instalar dependências nem executar scripts do projeto.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Procure `README_MISSING_PACKAGE_SCRIPT` em `README.md:13`. Para verificar seu próprio projeto, substitua o caminho do exemplo pelo caminho da sua cópia local. Adicione `--json` para usar o resultado em um script ou `--strict` para que um aviso faça a verificação falhar.

## Revise mudanças de segurança antes de compartilhar

| Verificação | Escopo e evidências |
| --- | --- |
| **Nativa: `security review`** | Execute offline para comparar a configuração de workflows e actions do GitHub entre duas revisões exatas já commitadas, incluindo permissões e referências imutáveis das actions. Relate achados novos, persistentes e não mais observados. [Revisão local e CI somente para leitura com auditor confiável e fixado](docs/github-audit.md). |
| **Importada: `security summarize --file`** | Leia um relatório SARIF existente localmente. Uma lista de resultados vazia e uma execução do scanner que falhou são estados diferentes. O RepoKeel não executa o scanner. [Leia o relatório e o estado da execução](docs/security-reports.md). |
| **Código da aplicação** | O CodeQL do GitHub analisa JavaScript e TypeScript em um runner hospedado. O RepoKeel resume o relatório. [Workflow com CodeQL](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). |
| **Antes de publicar: `share check`** | Examine arquivos de trabalho, o índice do Git e HEAD em busca dos padrões de dados privados e relatórios brutos de segurança reconhecidos. Mantenha relatórios brutos privados; nomes personalizados e commits antigos exigem revisão separada. [Verificações de compartilhamento e limites](docs/using-repokeel.md#check-files-before-a-public-push). |

Após configurar a CLI completa abaixo, compare o commit anterior com HEAD no seu projeto. Substitua `../my-project` pelo caminho da cópia local. Mantenha o arquivo SARIF em um diretório privado separado.

```sh
BASE_SHA=$(git -C ../my-project rev-parse HEAD~1)
HEAD_SHA=$(git -C ../my-project rev-parse HEAD)
pnpm repokeel security review --path ../my-project --base "$BASE_SHA" --head "$HEAD_SHA" --json
pnpm repokeel security summarize --path ../private-reports --file audit.sarif --json
pnpm repokeel share check --path ../my-project --strict
```

Para um PR, registre os dois SHAs completos e as verificações executadas na revisão exata proposta. Uma pessoa revisa os achados e as correções propostas. A revisão nativa lê a configuração dos workflows. Verifique cada achado da aplicação na revisão afetada.

## Use o RepoKeel no seu projeto

| Quando você precisa… | O que você recebe |
| --- | --- |
| [Preparar o primeiro push público](docs/using-repokeel.md#check-files-before-a-public-push) | Verifique a árvore de trabalho, os arquivos preparados para commit e o commit mais recente em busca de caminhos privados ou credenciais. O relatório oculta os valores encontrados. |
| [Configurar ou reparar um repositório](docs/using-repokeel.md#preview-and-apply-fixes) | Examine os arquivos propostos de README, governança e workflows em `.repokeel/preview/`. Ao aplicar o plano, os arquivos de governança existentes são preservados, e os arquivos substituídos recebem uma cópia de segurança. |
| [Preparar um pull request](docs/using-repokeel.md#draft-a-pull-request) | Verifique as mensagens de commit e prepare o texto de um PR com as verificações executadas e as ignoradas. Você decide quando fazer o push e abrir o PR. |
| [Auditar pull requests e executar verificações semanais](docs/github-audit.md) | Receba um resumo de job do GitHub Actions com permissões de repositório somente para leitura. Comece no modo de relatório e ative a imposição das regras quando sua equipe estiver pronta. |

Para usar a CLI completa, instale primeiro o **pnpm 10.33.0**. Na cópia local do RepoKeel, audite seu projeto substituindo `../my-project` pelo caminho dele.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**Trabalha com um agente de programação?** Forneça a [skill do RepoKeel](packages/repokeel/SKILL.md), a cópia local do projeto e um pedido como este.

> Audite esta cópia local antes do primeiro push público. Mostre até três achados prioritários com os caminhos dos arquivos. Gere uma prévia das correções e aguarde minha revisão antes de editar arquivos do projeto ou abrir um pull request.

Use o botão **Star** do GitHub para salvar o RepoKeel para sua próxima revisão de repositório.

## Arquitetura

A CLI lê os arquivos do projeto. A auditoria relata achados em seis áreas. O planejador prepara mudanças para revisão, e o aplicador as grava quando solicitado. [Arquitetura dos pacotes](docs/architecture.md) · [Referência dos comandos](packages/repokeel/references/cli-commands.md)

## Estado e limitações

Um arquivo de workflow mostra que a CI está configurada. Verifique a execução do workflow para o commit que você precisa validar. [Versão](package.json) · [Resultados da CI](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Testes](packages/core/test/)

## Documentação

[Guia de tarefas](docs/using-repokeel.md) · [Seções do README e elementos visuais acessíveis](docs/section-contract.md) · [Exemplo de workflow do GitHub](examples/workflows/repokeel-audit.yml) · [Revisar um relatório de segurança](docs/security-reports.md)

## Contribuição

[Guia de contribuição](CONTRIBUTING.md) · [Código de conduta](CODE_OF_CONDUCT.md) · [Relatar um problema de segurança](SECURITY.md)

## Licença

[MIT](LICENSE). Mantido por Marcos de Castro. [Licença e créditos](docs/license-and-credit.md) · [Citar o RepoKeel](CITATION.cff)

Esta página é uma tradução do README em inglês ([README.md](README.md)). Se as duas versões divergirem, vale o README em inglês.
