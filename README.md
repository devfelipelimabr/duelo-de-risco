# Duelo de Risco

Jogo competitivo de trivia **PvP e Single-Player** inspirado no estilo *Show do Milhão*, desenvolvido com **Node.js**, **WebSockets (`ws`)** e **SQLite (`node:sqlite`)**, pronto como **PWA mobile-first** com login via **Google OAuth 2.0**.

**Demo em produção:** https://duelo-de-risco.discloud.dev

## Recursos Principais

- **Modos de Jogo:**
  - **Duelo 1v1 Rápido** (melhor de 5 rodadas com ranking ELO)
  - **Eliminação (4 a 8 jogadores)** (estilo Battle Royale)
  - **Temático / Sazonal** (partidas focadas em uma categoria)
  - **Solo — Escada do Milhão** (12 rodadas crescentes até R$ 1.000.000, checkpoints na 4ª e 8ª rodadas, opção *Parar e Garantir* e ranking de Recordes Solo)
- **Ajudas Táticas:**
  - **Ofensivas (PvP):** *Bloqueio / Névoa* (oculta alternativa e reduz tempo do rival) e *Roubo de Turno / Pressão* (trava ajudas do rival)
  - **Defensivas / Clássicas:** *Escudo*, *Cartas* e *Universitários*
- **Pergunta do Milhão:** Escolha decisiva entre **Arriscar Tudo** ou **Garantir Vantagem**.
- **Anti-Cola no Servidor:** Tempo de resposta validado no servidor; `correctIndex` e `explanation` nunca são enviados durante a rodada ativa.
- **Banco de Perguntas:** 1.240 perguntas únicas e balanceadas em português distribuídas em 16 categorias (`Conhecimentos Gerais`, `História`, `Ciência`, `Cultura Pop`, `Games`, `Geografia`, `Estatuto das GCM (Lei 13.022)`, `Constituição Federal (CF/88)`, `Código de Ética (Dec. 1.171)`, `LOM de Salvador`, `Estatuto do Desarmamento (Lei 10.826)`, `Lei Maria da Penha (Lei 11.340)`, `Lei de Drogas (Lei 11.343)`, `Abuso de Autoridade (Lei 13.869)`, `Combate ao Crime Organizado (Lei 15.358)` e `NR-23 (Proteção Contra Incêndios)`), 5 níveis de dificuldade e alternativas embaralhadas a cada partida.
- **Autenticação:** Login exclusivo via **Google OAuth 2.0** com sessões em SQLite e cookies `HttpOnly`.
- **PWA & Áudio:** Instalável no Android/iOS (`manifest.webmanifest`, `sw.js`, ícones) + 4 trilhas musicais adaptativas e efeitos sonoros gerados via Web Audio API.

## Como Executar Localmente

Requisitos: **Node.js 22+**.

```bash
npm install
```

Configure as variáveis de ambiente do Google OAuth:

```bash
export GOOGLE_CLIENT_ID="seu-client-id.apps.googleusercontent.com"
export GOOGLE_CLIENT_SECRET="seu-client-secret"
export PUBLIC_URL="http://localhost:8080"
npm start
```

Acesse `http://localhost:8080`.

## Testes Automatizados

```bash
npm test
```

Executa a suíte `node:test` cobrindo schema SQLite, banco de 1.240 perguntas, anti-cola, todas as ajudas táticas, Duelo 1v1 E2E, Eliminação 4 jogadores, Google OAuth, Modo Solo e assets PWA.
