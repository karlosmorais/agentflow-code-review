# Claude Multi-Agent Code Review System

Sistema de revisão de código orientado a múltiplos agentes, construído sobre o Claude Agent SDK.
Um orquestrador principal busca dados de uma pull request via MCP (GitHub) e despacha três
subagentes especializados (qualidade de código, cobertura de testes e refatoração) para
analisar cada arquivo alterado, agregando tudo em um relatório estruturado validado por Zod.

## Estrutura

```
src/
├── agents/              # Três definições de subagentes (AgentDefinition)
├── prompts/              # Prompts do orquestrador e de cada subagente
├── config/                # Configuração dos servidores MCP (GitHub, ESLint)
├── types/                 # Schemas Zod (fornecidos pelo curso)
├── utils/                 # error-handler, rate-limiter, logger, report-generator
├── orchestrator.ts        # Classe CodeReviewOrchestrator
└── main.ts                 # CLI

tests/
└── schemas.test.ts        # 47 testes (schemas, edge cases, JSON Schema, retry, rate limiter)

scripts/
└── smoke-test-reports.ts  # Valida o pipeline de geração de relatórios sem chamar a API

.claude/skills/
├── code-review-best-practices/
├── javascript-best-practices/
├── typescript-patterns/
└── security-analysis/

reports/                   # Onde os 9 relatórios finais devem ser salvos
```

## Setup

```bash
npm install
cp .env.example .env
```

Edite `.env` com sua `ANTHROPIC_API_KEY` (ou credenciais AWS Bedrock), `ANTHROPIC_MODEL` e,
opcionalmente, `GITHUB_TOKEN` para evitar limites de taxa do GitHub.

## Comandos

```bash
npm run build     # Compila TypeScript
npm test          # Roda os 47 testes unitários
npm run dev -- <owner> <repo> <pr-number>   # Roda uma revisão real
```

### Smoke test do pipeline de relatórios (sem API)

Antes de gastar chamadas reais de API, confirme que a geração de relatórios funciona:

```bash
npx tsx scripts/smoke-test-reports.ts
```

Isso valida um `ReviewReport` de exemplo contra o schema Zod e gera os três formatos
(`_smoke-test-sample.json/.md/.html`) em `reports/`. Apague esses arquivos antes da
submissão final, eles não contam como parte dos 9 relatórios exigidos.

### Gerando os 9 relatórios finais (obrigatório para entrega)

```bash
npm run dev -- airaamane simple-todo-app 1
npm run dev -- airaamane simple-todo-app 2
npm run dev -- airaamane simple-todo-app 3
```

Cada execução gera três arquivos em `reports/`: `.json`, `.md` e `.html`.

## Decisões de implementação

**MCP**: os dois servidores (`github`, `eslint`) usam transporte `stdio` via `npx`, conforme
especificado no rubric. O token do GitHub é mapeado de `GITHUB_TOKEN` (nosso `.env`) para
`GITHUB_PERSONAL_ACCESS_TOKEN` (nome esperado pelo servidor MCP oficial).

**Agentes**: todos os três usam `model: 'inherit'` e incluem `Skill` em `tools` (não em um
campo `skills` separado), seguindo a assinatura real de `AgentDefinition` na versão `0.1.x`
do `@anthropic-ai/claude-agent-sdk` usada neste projeto.

**Orquestrador**: usa `outputFormat: { type: 'json_schema', schema: ReviewReportJSONSchema }`
para forçar saída estruturada, itera o `query()` assíncrono procurando a mensagem final
`type: 'result'`, e valida o `structured_output` com `ReviewReportSchema.safeParse` antes de
retornar. Falhas de subagente individual não abortam a revisão inteira (instruído no prompt
do orquestrador); falhas no nível do orquestrador acionam `withRetry` (backoff exponencial
com jitter) e todo o ciclo tem um `withTimeout` de 10 minutos.

**Rate limiter**: token bucket com janela deslizante de 60 segundos, limitando requisições
concorrentes, requisições por minuto e tokens por minuto simultaneamente.

## Testes

A suíte cobre: dados válidos e inválidos para os quatro schemas Zod, valores de fronteira
(score 0 e 100), arrays vazios, exportação correta de JSON Schema com `required` marcado,
lógica de retry com backoff exponencial, timeout via `Promise.race`, e o rate limiter
(bloqueio por concorrência, bloqueio por tokens, status da janela deslizante).

```bash
npm test
```

## Observações sobre o ambiente

O arquivo `src/utils/logger.ts` deste pacote é uma reconstrução baseada em Winston, já que
o conteúdo original "provided" do seu starter não foi compartilhado durante o desenvolvimento.
Compare com o `logger.ts` real do seu repositório Vocareum antes de substituir, caso a
assinatura do `logger` usado em `main.ts` e `orchestrator.ts` (chamadas `.info()`, `.error()`,
`.debug()`) seja diferente.
