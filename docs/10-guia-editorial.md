# 10 · Guia editorial e checklist de revisão

Para quem revisa o conteúdo do jogo na Trilha B (H3-1 a H3-3). Todo o texto foi escrito por IA e está com `status: "rascunho"`. Este guia diz o que procurar, o que a máquina já confere e como marcar um item como revisado.

## Onde está o conteúdo

| Arquivo (`packages/content/data/`) | O que tem | Quantidade |
|---|---|---|
| `anchors.json` | Âncoras históricas (fatos reais, um por ano) | 17 |
| `events-civil.json` | Eventos da vida civil (Fase 0) | 28 |
| `events-career-ascensao.json` | Carreira: formação e ascensão | 21 |
| `events-career-crise.json` | Carreira: auge e crise | 20 |
| `events-career-legado.json` | Carreira: legado, sucessão e reabilitação | 20 |
| `origins.json` | Origens do personagem (perfil, forças, fraquezas) | 6 |
| `parties.json` | Partidos e blocos fictícios | 6 + 3 |
| `texts.json` | Textos do veredito final: arquétipos, níveis de legado e finais | 10 + 5 + 3 |

Os itens a conferir com prioridade já estão listados em `HUMAN_REVIEW.md`.

## Princípios (doc 00 e doc 04)

1. **Tudo fictício, menos o pano de fundo.** Políticos, partidos e eleitos são inventados. Fatos reais só entram como âncora, descritos de forma neutra e com fonte.
2. **Sem opinião do autor.** O jogo mostra custos e ganhos, e não diz qual lado é o certo. Nenhuma opção deve ser a "resposta partidária correta".
3. **Sátira mira comportamento, não grupo.** Pode rir da reunião interminável e da promessa vazia. Não pode rir do sindicalista por ser sindicalista nem do empresário por ser empresário.
4. **Crime tem custo.** Corrupção, mentira e abuso podem render no curto prazo, mas o sistema cobra depois (`scandalRisk`, tags de legado negativo). O texto não pode glorificá-los.
5. **Tom: sátira leve e dramatização.** Nada de sensacionalismo, de tragédia como piada nem de sermão.

## O que a máquina já confere

O validador (`pnpm --filter @mandato/content validate`, roda no CI) rejeita:

- formato errado de qualquer arquivo (schema Zod estrito);
- texto de evento ou de âncora fora de 40 a 90 palavras; descrição do veredito fora de 40 a 90; resumo do veredito acima de 25 palavras;
- efeito numérico acima de ±15;
- consequência agendada que aponta para evento inexistente;
- siglas e sobrenomes reais de uma lista fixa (incompleta, ver `HUMAN_REVIEW.md`);
- âncora sem fonte, sem data ou fora da era; mais de uma âncora por ano;
- rótulo de arquétipo, nível ou final diferente do doc 09;
- `status` diferente de `rascunho` enquanto a revisão não acontece.

Não precisa conferir nada disso à mão. O resto é com você.

## Checklist por tipo

### Âncora histórica
- [ ] O fato aconteceu como descrito, na data indicada (conferir na fonte primária: Planalto, TSE, STF, Câmara, Senado).
- [ ] A fonte em `sources` existe e o link abre.
- [ ] O texto não cita nome de pessoa, partido nem apelido que identifique alguém.
- [ ] Nenhum adjetivo toma partido ("desastroso", "heroico", "golpe", "salvação").
- [ ] Os efeitos no mundo (`worldEffects`) seguem a direção do doc 04.
- [ ] Fato recente com pessoa viva (2014 em diante): marcar para revisão jurídica (H3-3).

### Evento (civil ou de carreira)
- [ ] O dilema é real: toda opção tem algum custo e algum ganho.
- [ ] Nenhuma opção soa como a resposta moralmente óbvia com o texto empurrando o jogador para ela.
- [ ] O cenário não reconstrói um caso real identificável (mesma cidade, mesmo valor, mesma sequência de fatos).
- [ ] A categoria da origem aparece com realismo, sem caricatura.
- [ ] A piada, se houver, mira a situação e não as pessoas afetadas (enchente, epidemia, violência).
- [ ] O texto de cada desfecho combina com os efeitos (um desfecho "bom" não pode tirar base sem explicar).
- [ ] Português claro, frases curtas e nenhum jargão sem contexto.

### Origem
- [ ] Forças e fraquezas descrevem situações, não traços de caráter do grupo.
- [ ] Nenhuma origem é retratada como mais honesta, mais corrupta ou mais capaz por natureza.
- [ ] A faixa de idade e a época disponível são plausíveis.

### Partido fictício
- [ ] Nome e sigla não coincidem com partido real, atual ou extinto, nem com marca registrada.
- [ ] A descrição e a posição no eixo (`leaning`) não permitem identificar um partido real.

### Textos do veredito (`texts.json`)
- [ ] Cada arquétipo julga a trajetória, não a pessoa que jogou.
- [ ] Os arquétipos negativos ("Traiu a base", "Caído em desgraça", "Promessa não cumprida") soam como sátira, não como sermão.
- [ ] Os níveis de legado têm graduação clara de Anônimo a Histórico.

## Como registrar a revisão

1. Problema encontrado: corrigir o texto direto no JSON ou anotar em `HUMAN_REVIEW.md` no formato `[ ] área · item · por quê`.
2. Item conferido e aprovado pelo revisor editorial: trocar `status` de `rascunho` para `revisado`.
3. Item que passou também pela revisão jurídica (quando aplicável): `aprovado`.
4. Para o CI aceitar status diferente de `rascunho`, passar `requireDraft: false` em `packages/content/src/cli.ts` (é decisão humana; registrar em `docs/decisions-log.md`).
5. Rodar `pnpm --filter @mandato/content validate` e `pnpm test` antes de commitar.

## Vocabulário

- Preferir "categoria", "entidade", "movimento" a rótulos genéricos de grupo.
- Cargos sempre pelo nome do doc 09 (Vereador, Prefeito, Deputado, Senador, Governador, Presidente).
- Instituições reais podem ser citadas de forma genérica (Ministério Público, tribunal de contas, Justiça Eleitoral); pessoas e partidos, nunca.
