# StudioLabPro

Editor visual manual (local-first, sem geração por IA) para Stories, posts e carrosséis no navegador, com persistência em IndexedDB, fallback em `localStorage`, backup/restauração em JSON e suporte PWA.

## Pré-requisitos

- **Bun** (gerenciador de pacotes do projeto, consistente com `bun.lock`)
- **Node.js 22+** (usado pelo runner `node:test` nos testes unitários e E2E)

## Instalação

```bash
bun install
```

## Comandos principais

| Comando | Descrição |
| --- | --- |
| `bun run dev` | Inicia o servidor de desenvolvimento (`server.ts` + Vite) em `http://localhost:3000` |
| `bun run lint` | Executa a verificação de tipos TypeScript (`tsc --noEmit`) |
| `bun run build` | Gera o build de produção + Service Worker PWA em `dist/` |
| `bun run preview` | Pré-visualiza o build de produção via Vite |
| `bun run test:unit` | Executa os testes automatizados de persistência e backup (com mocks em memória) |
| `bun run test:e2e:install` | Instala o binário do Chromium gerenciado pelo Playwright (fora do repositório) |
| `bun run test:e2e` | Executa a suíte real de testes em navegador Chromium (`scripts/browser-e2e.mjs`) |

## Executando os testes de navegador (E2E)

1. Instale as dependências do projeto:
   ```bash
   bun install
   ```
2. Instale o navegador Chromium do Playwright (apenas na primeira vez ou após atualizar o Playwright):
   ```bash
   bun run test:e2e:install
   ```
   > Em ambientes Linux sem dependências gráficas instaladas, pode ser necessário executar `npx playwright install-deps chromium`.
3. Gere o build de produção (a suíte E2E serve `dist/` em um servidor local efêmero, incluindo o Service Worker):
   ```bash
   bun run build
   ```
4. Execute a suíte E2E:
   ```bash
   bun run test:e2e
   ```

> **Observação sobre fontes externas:** o aplicativo carrega fontes do Google Fonts no primeiro acesso online e as armazena em cache via Service Worker. Sem acesso inicial online para popular esse cache, o editor utiliza fontes fallback do sistema.
