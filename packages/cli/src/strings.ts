// Player-facing text of the terminal client (pt-BR). Game content stays in packages/content.
export const attrLabels: Record<string, string> = {
  oratory: "Oratória",
  articulation: "Articulação",
  management: "Gestão",
  electoralStrategy: "Estratégia eleitoral",
  ambition: "Ambição",
  integrity: "Integridade",
  pragmatism: "Pragmatismo",
  resilience: "Resiliência",
};

export const resourceLabels: Record<string, string> = {
  capital: "Capital político",
  money: "Dinheiro",
  base: "Base eleitoral",
  media: "Mídia",
};

export const worldLabels: Record<string, string> = {
  economy: "Economia",
  mood: "Humor",
  congressFragmentation: "Fragmentação do Congresso",
  mediaPressure: "Pressão da mídia",
  oversight: "Fiscalização",
  polarization: "Polarização",
};

export const dimensionLabels: Record<string, string> = {
  position: "Posição",
  performance: "Desempenho",
  reputation: "Reputação",
  consistency: "Consistência",
  legacy: "Legado em eventos",
  fidelity: "Fidelidade à origem",
};

export const strings = {
  title: "MANDATO",
  subtitle: "Simulador de carreira política, 1988 em diante",
  seed: (seed: string) => `Seed da partida: ${seed}`,
  createOrigin: "Escolha a sua origem:",
  originOption: (label: string, min: number, max: number) => `${label} (${min} a ${max} anos)`,
  createParty: "Escolha o partido:",
  askAge: (min: number, max: number) => `Idade inicial (${min} a ${max}): `,
  askPoints: (label: string, left: number, max: number) =>
    `Pontos em ${label} (restam ${left}, máximo ${max}; Enter = 0): `,
  invalidNumber: "Valor inválido.",
  header: (year: number, age: number, origin: string, where: string) =>
    `\n━━ ${year} · ${age} anos · ${origin} · ${where} ━━`,
  civilLife: "vida civil",
  noOffice: "sem cargo",
  anchorNews: (title: string) => `📰 No país: ${title}`,
  eventTitle: (title: string) => `\n▸ ${title}`,
  chooseEvent: "O que você faz?",
  outcome: (text: string) => `  → ${text}`,
  actionPrompt: "O que fazer neste ano?",
  actionEndCivil: "Seguir na vida civil por mais um ano",
  actionEnd: "Encerrar o ano",
  actionJoin: (party: string) => `Filiar-se ao partido (${party})`,
  actionDoor: (door: string, office: string) => `Abrir a porta "${door}" e ir a ${office}`,
  actionDecline: "Recusar a última chance e permanecer na vida civil",
  actionStand: (office: string) => `Candidatar-se a ${office}`,
  actionRetire: "Aposentar-se",
  actionStatus: "Ver situação",
  actionSave: "Salvar",
  actionQuit: "Salvar e sair",
  lastChance: "Última chance: o tempo da vida civil acabou, é agora ou nunca.",
  joined: (party: string) => `Você se filiou: ${party}.`,
  enteredPolitics: (door: string, office: string) =>
    `Você cruzou a porta "${door}". Próximo passo: ${office}.`,
  election: (office: string, won: boolean, pct: number) =>
    `Eleição para ${office}: ${won ? "vitória" : "derrota"} (${pct}%)`,
  headline: (text: string) => `📰 ${text}`,
  saved: (path: string) => `Partida salva em ${path}.`,
  paused: "Partida pausada. Use --continue para retomar do ponto salvo.",
  statusAttrs: "Atributos",
  statusResources: "Recursos",
  statusCivil: "Vida civil",
  statusWorld: "Mundo",
  prestige: "Prestígio",
  network: "Rede",
  verdictTitle: "\n══ VEREDITO ══",
  archetype: "Arquétipo",
  legacy: (tier: string, n: number) => `Legado: ${tier} (nível ${n} de 5)`,
  ending: "Final especial",
  total: (n: number) => `Pontuação total: ${n}`,
  bestOffice: (office: string) => `Cargo mais alto: ${office}`,
  timeline: "Linha do tempo",
  none: "nenhum",
};
