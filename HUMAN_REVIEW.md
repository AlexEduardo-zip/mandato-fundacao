# Revisão humana

Tudo que o Claude não deve decidir sozinho entra aqui durante a Trilha A. Formato: `[ ] área · item · por quê`.

## Âncoras e fontes

- [ ] conteúdo · Todas as 17 âncoras (`packages/content/data/anchors.json`) · foram escritas de memória, sem consulta às fontes; conferir fatos, datas e redação neutra antes de qualquer release
- [ ] conteúdo · Fontes sem URL (TSE, Senado, STF, Banco Central, PF/MPF, OMS, cobertura jornalística) · só as leis e emendas do Planalto têm link; localizar a página primária de cada uma
- [ ] conteúdo · URLs do Planalto (leis 8.024/1990, 8.880/1994, 13.979/2020 e EC 16/1997) · padrão de endereço presumido, abrir e confirmar que cada link existe
- [ ] conteúdo · Data de 1989-11-15 (primeiro turno) · a âncora cobre a eleição inteira, que teve segundo turno em dezembro; confirmar qual data citar
- [ ] conteúdo · Data de 1992-12-29 (julgamento no Senado) · o processo começou em setembro; confirmar o marco mais adequado e a redação do vice assumindo
- [ ] conteúdo · Data de 1999-01-15 (câmbio flutuante) · a banda foi alargada em 13/01 e abandonada em 15/01; confirmar e achar a norma do Banco Central
- [ ] conteúdo · Data de 2005-06-06 e fontes do escândalo de 2005 · data aproximada da denúncia pública; confirmar, e decidir se citar a ação penal do STF é adequado
- [ ] conteúdo · Data de 2013-06-17 e causa dos protestos · confirmar o marco (manifestações de junho) e a descrição do gatilho
- [ ] conteúdo · Âncora de 2016 · confirmar a data (31/08/2016) e o texto sobre as acusações, sem juízo sobre o mérito
- [ ] conteúdo · Âncoras de 2014, 2020, 2022 e 2023 · fatos recentes: checar a descrição neutra e se algum ponto exige revisão jurídica
- [ ] conteúdo · Efeitos de mundo das âncoras (±4 a ±12) · são direção do doc 04 com magnitudes provisórias; calibrar na simulação em lote (E5-1)

## Viés, tom e estereótipos

- [ ] conteúdo · Textos das âncoras 2002, 2016, 2018 e 2022 · tratam de alternância de poder e eleições polarizadas; revisar se algum trecho soa a juízo partidário
- [ ] conteúdo · Perfis dos partidos fictícios (`parties.json`, campo `leaning`) · a posição no eixo econômico e social pode ser lida como alusão a partidos reais; revisar
- [ ] conteúdo · Pontos fortes e fracos das origens · conferir se não reforçam estereótipos de categorias (sindicalista, trabalhador rural, empresário etc.)

- [ ] conteúdo · 28 eventos civis (`packages/content/data/events-civil.json`) · texto, humor e dilemas escritos por IA; revisar tom da sátira, clareza e se os desfechos soam justos para cada categoria
- [ ] conteúdo · Eventos por origem (sindicato, escola, campo, empresa, DCE, bairro) · checar se retratam as categorias sem caricatura e com realismo suficiente
- [ ] conteúdo · 21 eventos de carreira de formação e ascensão (`events-career-ascensao.json`) · escritos por IA; revisar tom da sátira (enchente, greve, boato), se algum dilema parece retratar caso real e se as opções "corretas" não soam moralistas
- [ ] conteúdo · 20 eventos de auge e crise (`events-career-crise.json`) · escândalo, delação, Conselho de Ética, afastamento, emendas sem assinatura e vídeo falso podem lembrar casos reais recentes; revisar se algum dilema soa como alusão a pessoa ou partido real
- [ ] conteúdo · 20 eventos de legado, sucessão e reabilitação (`events-career-legado.json`) · temas como herdeiro na política, queima de arquivo e absolvição; revisar se o tom não vira juízo moral sobre dinastias ou sobre réus absolvidos
- [ ] conteúdo · Textos de arquétipos, níveis e finais (`texts.json`) · tom do veredito final, especialmente "Traiu a base" e "Caído em desgraça", que julgam o jogador; revisar se soam como sátira e não como sermão
- [ ] balanceamento · Efeitos dos eventos civis (±1 a ±9) e probabilidades dos desfechos · provisórios, ajustar na simulação em lote (E5-1)

## Jurídico

- [ ] jurídico · Âncoras sobre fatos recentes com pessoas vivas (2014 a 2023) · avaliar com advogado antes de publicar, conforme docs/04
- [ ] jurídico · Siglas e nomes fictícios (PDP, APN, MTT, POM, FC, CF) · checar semelhança com partidos ou marcas registradas reais
- [ ] jurídico · Lista de termos proibidos do validador (`validate.ts`) · foi montada de memória e é incompleta; ampliar com nomes e siglas reais

## Balanceamento (metas não atingidas)

- [ ] balanceamento · Meta do jogador competente · o bot guloso chega à presidência em cerca de 64% das partidas (meta adotada: 10% a 85%); o ideal para um humano habilidoso (por exemplo 15% a 30%) só dá para saber no playtest (H3-4/H3-5)
- [ ] balanceamento · Arquétipos raros · com decisões aleatórias, Tecnocrata (0,1%), Reformador (1,4%) e Populista (2%) quase não aparecem; conferir se o conteúdo dá chance real a cada estilo ou ajustar as marcas de estilo
- [ ] balanceamento · Equilíbrio entre origens · mantido "natural" por decisão sua; a meta do backlog (nenhuma origem acima do dobro da média) está cumprida: empresário chega ao Congresso em cerca de 51% das partidas e sindicalista em cerca de 77% (média 65%); rever após playtest
- [ ] conteúdo · 6 eventos de pressão (`events-career-pressao.json`: dossiê, série de reportagens, setor contrariado, áudio recortado, ataque nas redes, fiscalização) · retratam imprensa e "setores poderosos" como interessados em manchar o jogador; revisar se não soam como acusação a uma imprensa ou a um setor real e se mantêm o tom de sátira
- [ ] balanceamento · Multiplicadores de conversão, bônus de atributo e recursos iniciais das 6 origens · valores provisórios, sem simulação em lote ainda

## Nome, domínio e publicação

## Visual e interface
