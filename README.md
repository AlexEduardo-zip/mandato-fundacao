# Mandato (título provisório)

Simulador de carreira política no Brasil pós-Constituição de 1988, inspirado na estrutura do _Fenômeno Game_: o jogador monta um político, avança o tempo em ciclos, decide nos momentos-chave e recebe uma avaliação de legado ao final.

## Índice

| Documento                                                  | Conteúdo                                                               |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| [00-visao-e-premissas](docs/00-visao-e-premissas.md)       | Visão, público, pilares, escopo do MVP, o que não é                    |
| [01-game-design](docs/01-game-design.md)                   | Loop, atributos, cargos, decisões, eventos, avaliação final            |
| [02-arquitetura](docs/02-arquitetura.md)                   | Stack, monorepo, engine headless, RNG, save, testes                    |
| [03-modelo-de-dados](docs/03-modelo-de-dados.md)           | Schemas de estado, evento, decisão, efeito e condição                  |
| [04-conteudo-e-pesquisa](docs/04-conteudo-e-pesquisa.md)   | Linha do tempo 1988+, fases, diretrizes editoriais e legais            |
| [05-backlog](docs/05-backlog.md)                           | Milestones, épicos e histórias priorizadas                             |
| [06-riscos-e-decisoes](docs/06-riscos-e-decisoes.md)       | ADRs iniciais, riscos e perguntas em aberto                            |
| [07-origens-e-vida-civil](docs/07-origens-e-vida-civil.md) | Fase 0: origens, portas de entrada, regras e conversão para a política |
| [08-execucao-autonoma](docs/08-execucao-autonoma.md)       | Como rodar a Trilha A sozinho no Claude Code, com `/goal` por épico    |
| [09-parametros-v0](docs/09-parametros-v0.md)               | Parâmetros e decisões padrão para a implementação não travar           |
| [10-guia-editorial](docs/10-guia-editorial.md)             | Guia editorial e checklist de revisão do conteúdo (Trilha B)           |

O `CLAUDE.md` na raiz orienta o Claude Code durante a implementação.

## Estado

Trilha A em andamento (atualizado em 2026-11-10).

| Goal (doc 08)                               | Situação                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1 · Fundação (E0)                           | Concluído                                                                                 |
| 2 e 3 · Engine (E1-1 a E1-12)               | Concluído e revisado                                                                      |
| 4 · Vida civil (E6)                         | Concluído, exceto E6-8 (efeitos das âncoras por origem)                                   |
| 5 · Conteúdo estrutural (E2-1 a E2-4)       | Concluído                                                                                 |
| 6 · Eventos (E2-5 a E2-10)                  | Concluído; revisão do épico pendente                                                      |
| 7 · Cliente CLI (E3-0, E3-7, E3-11)         | Próximo                                                                                   |
| 8 · Simulação e balanceamento (E5)          | Concluído (metas atingidas com 10 mil partidas; ver HUMAN_REVIEW para o que ficou aberto) |
| 9 · Rejogabilidade (E4) e 8 origens (E6-10) | Pendente                                                                                  |

Conteúdo atual: 17 âncoras, 28 eventos civis, 67 de carreira, 6 origens, 6 partidos e os textos do veredito, todos em `rascunho`. Simulação em lote: `pnpm --filter @mandato/tools simulate 5000 <seed> [random|competent]` (imprime as metas de balanceamento). Relatório de qualidade do conteúdo: `pnpm --filter @mandato/tools quality 1000`.

## Como jogar (terminal)

```bash
pnpm install && pnpm build
pnpm mandato                       # nova partida (cria o personagem pelos menus)
pnpm mandato --seed minha-seed     # mesma seed e mesmas escolhas, mesmo resultado
pnpm mandato --quick               # modo rápido: pula a vida civil
pnpm mandato --continue            # retoma de mandato-save.json
pnpm mandato --force               # começa do zero mesmo com save existente
pnpm mandato --script demo.json    # não interativo; ver abaixo
```

Em cada menu, responda com o número da opção, com a chave dela ou com `*` (primeira opção). `Salvar e sair` pausa a partida, que também é salva a cada decisão.

Um script é um JSON `{ "seed": "demo", "character": { ... }, "answers": ["*", "end", ...] }`. Com `character`, a criação é pulada; sem ele, as primeiras respostas criam o personagem (origem, partido, idade, pontos). Quando as respostas acabam, a partida é pausada e salva.

O backlog tem duas trilhas: **A** (autônoma, verificável por teste) e **B** (humana, no final: UI, visual, revisão, playtest, deploy).
