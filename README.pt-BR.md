<!-- repokeel:translation lang=pt-BR source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

Antes de um push público, encontre comandos de início rápido que apontam para scripts ausentes, procure dados privados nos arquivos e revise as correções pela CLI ou com um agente de programação. **Toda auditoria do repositório inclui um inventário para a migração à criptografia pós-quântica.**

[Início rápido](#início-rápido) · [Adicione ao seu projeto](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <b>Português (Brasil)</b> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Início rápido

Teste a verificação do README com Git e Node.js 20 ou mais recente. A verificação lê o README e o manifesto do pacote diretamente.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

O resultado traz o aviso `README_MISSING_PACKAGE_SCRIPT` em `README.md:13`. O [README de exemplo](examples/quick-start-drift/README.md#quick-start) orienta a executar `npm run dev`. O [package.json](examples/quick-start-drift/package.json) define `start`. O comando correto é `npm run start`.

![Troque npm run dev por npm run start no README.md para corresponder ao script de package.json.](assets/quick-start-drift.svg)

Para verificar seu repositório, passe o caminho da cópia local em `--path`. Use `--json` para obter uma saída estruturada ou `--strict` para reprovar a verificação quando houver avisos.

## Use o RepoKeel no seu projeto

[Adicione o RepoKeel ao seu projeto](docs/project-integration.md) como um submódulo Git em `tools/repokeel`. Fixe o submódulo em um commit que sua equipe revisou para que todos usem a mesma versão.

Para uma auditoria pontual, rode a CLI completa no clone do RepoKeel acima com **pnpm 10.33.0**. Substitua `../my-project` pelo caminho da cópia local do seu projeto.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### Planeje a migração para criptografia pós-quântica

Dados de tráfego capturado hoje podem continuar sensíveis por anos. Comece pelas configurações de TLS e SSH que sua equipe controla. A auditoria padrão informa quais sinais criptográficos encontrou e onde a cobertura ficou incompleta. Este comando mostra os arquivos, as linhas e os algoritmos.

```sh
pnpm repokeel pqc check --path ../my-project
```

Em um fragmento de configuração compatível de NGINX ou OpenSSH, use `pqc migrate` para visualizar uma troca de chaves híbrida. Para gravar, informe o hash do arquivo revisado. Confirme o algoritmo negociado em homologação antes da implantação. [Guia de migração e comandos de verificação](packages/repokeel/references/post-quantum.md)

### Use com um agente de programação

Na raiz do seu projeto, veja a prévia dos arquivos da skill. [Escolha seu assistente de código](docs/project-integration.md#preview-and-install-the-project-skill) ou [envie uma revisão a um bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant). Após conferir a prévia, adicione `--yes`.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

Você também pode indicar a [skill do RepoKeel](packages/repokeel/SKILL.md) diretamente ao agente. Informe onde está a cópia local do projeto e faça um pedido como este.

> Audite esta cópia local antes do primeiro push público. Mostre até três achados prioritários com os caminhos dos arquivos. Faça uma prévia das correções e aguarde minha revisão antes de editar arquivos do projeto ou abrir um pull request.

### O que você pode fazer

- [Confira os arquivos antes do primeiro push público](docs/using-repokeel.md#check-files-before-a-public-push). O comando `share check` procura padrões conhecidos de dados privados na árvore de trabalho, no índice e em HEAD. Ele oculta os valores encontrados. Revise commits anteriores separadamente.
- [Veja a prévia das correções](docs/using-repokeel.md#preview-and-apply-fixes). Confira as propostas para o README, os arquivos de governança e os workflows em `.repokeel/preview/`. Ao aplicar o plano, o RepoKeel preserva os arquivos de governança existentes e faz backup dos arquivos que substitui.
- [Prepare um pull request](docs/using-repokeel.md#draft-a-pull-request). Confira as mensagens de commit e prepare uma descrição que registre quais verificações rodaram e quais foram omitidas. Com o PR aberto, [use `pr next`](docs/pr-decisions.md) para saber por que ele aguarda ou qual é o próximo passo.
- [Rode auditorias recorrentes com GitHub Actions](docs/github-audit.md). Veja o resumo da execução em pull requests ou em horários programados. Comece no modo de relatório com o [workflow de exemplo fixado a um commit e com acesso somente leitura](examples/workflows/repokeel-audit.yml).

Use o botão **Star** do GitHub para guardar o RepoKeel para a próxima revisão de um repositório.

### Revise mudanças de segurança

- [Compare mudanças nos workflows](docs/security-reports.md#compare-committed-workflow-configurations). O comando `security review` compara duas revisões exatas do Git sem conexão de rede. Ele procura referências mutáveis a actions e permissões amplas de escrita. O resultado mostra quais achados surgiram, persistem ou deixaram de aparecer. Veja o [workflow de revisão de PR com acesso somente leitura](docs/github-audit.md#review-security-changes-in-pull-requests).
- [Leia um relatório SARIF](docs/security-reports.md#review-an-existing-security-report). O comando `security summarize --file` lê um relatório existente localmente e distingue uma lista vazia de uma falha do scanner. Mantenha os relatórios brutos em um local privado.
- [Verifique JavaScript ou TypeScript com CodeQL](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). Um workflow opcional executa o CodeQL em um runner do GitHub para projetos elegíveis. O RepoKeel resume o relatório gerado.

Para um PR, registre os dois SHAs completos e as verificações executadas na revisão proposta. Uma pessoa revisa os achados e as correções propostas. Verifique os achados no código da aplicação na revisão afetada.

## Documentação

[Guia por tarefa](docs/using-repokeel.md) · [Seções do README e ilustrações acessíveis](docs/section-contract.md)

### Arquitetura

A CLI audita uma cópia local em seis áreas, prepara mudanças e as aplica quando você solicita. [Arquitetura dos pacotes](docs/architecture.md) · [Referência de comandos](packages/repokeel/references/cli-commands.md)

### Status e limitações

Confira a execução da CI para o commit que você precisa verificar. [Versão](package.json) · [Resultados da CI](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Testes](packages/core/test/)

### Contribuição

[Guia de contribuição](CONTRIBUTING.md) · [Código de conduta](CODE_OF_CONDUCT.md) · [Reporte um problema de segurança](SECURITY.md)

### Licença

[MIT](LICENSE). Marcos de Castro mantém o RepoKeel. [Licença e créditos](docs/license-and-credit.md) · [Cite o RepoKeel](CITATION.cff)

Esta página é uma tradução do README em inglês ([README.md](README.md)). Se as duas versões divergirem, vale o README em inglês.
