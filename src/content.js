// Conteúdo da página separado da apresentação.
// Todos os valores numéricos e status abaixo são DEMONSTRATIVOS — servem para
// ilustrar a interface e são sempre exibidos com o rótulo correspondente.

export const NAV = [
  { href: '#solucoes', label: 'Soluções' },
  { href: '#mmo', label: 'MMO' },
  { href: '#ecossistema', label: 'Ecossistema' },
  { href: '#sala', label: 'Sala de Situação' },
  { href: '#diagnostico', label: 'Diagnóstico' },
  { href: '#contato', label: 'Contato' },
];

// Seção 2 — fragmentos de dados que convergem
export const FRAGMENTS = [
  { key: 'mnt', label: 'Manutenção', meta: 'Ordens de serviço', viz: 'bars' },
  { key: 'tel', label: 'Telemetria', meta: 'Sinais do veículo', viz: 'wave' },
  { key: 'pne', label: 'Pneus', meta: 'Ciclo de vida', viz: 'ring' },
  { key: 'mot', label: 'Motoristas', meta: 'Jornada', viz: 'blocks' },
  { key: 'dis', label: 'Disponibilidade', meta: 'Ativos', viz: 'dots' },
  { key: 'pec', label: 'Peças', meta: 'Almoxarifado', viz: 'stack' },
];

// Seção 3 — MMO
export const MMO_MODULES = [
  'Oficinas',
  'Almoxarifados',
  'Ordens de serviço',
  'Peças e estoque',
  'Planos preventivos',
  'Planos corretivos',
  'Checklists digitais',
  'Telemetria integrada',
];

export const MMO_KPIS = [
  { label: 'OS abertas', value: '24' },
  { label: 'Em execução', value: '09' },
  { label: 'Aguardando peças', value: '03' },
  { label: 'Liberadas no dia', value: '06' },
];

export const WORK_ORDERS = [
  { id: 'OS-1042', asset: 'Cavalo mecânico · TRK-07', type: 'Preventiva', shop: 'Oficina 01', stage: 'Execução', tone: 'run' },
  { id: 'OS-1043', asset: 'Semirreboque · SR-12', type: 'Corretiva', shop: 'Oficina 02', stage: 'Diagnóstico', tone: 'diag' },
  { id: 'OS-1044', asset: 'Cavalo mecânico · TRK-15', type: 'Corretiva', shop: 'Oficina 01', stage: 'Aguardando peças', tone: 'wait' },
  { id: 'OS-1045', asset: 'Caminhão rígido · RG-03', type: 'Preventiva', shop: 'Oficina 03', stage: 'Inspeção', tone: 'insp' },
  { id: 'OS-1046', asset: 'Cavalo mecânico · TRK-21', type: 'Preventiva', shop: 'Oficina 02', stage: 'Liberação', tone: 'done' },
];

// Seção 4 — etapas ilustrativas de um fluxo possível
export const STAGES = [
  {
    n: '01',
    title: 'Abertura da ordem de serviço',
    short: 'Abertura',
    text: 'Registro do ativo, do motivo da parada e da oficina responsável.',
    time: '00h 20min',
    min: 20,
    share: 6,
  },
  {
    n: '02',
    title: 'Diagnóstico',
    short: 'Diagnóstico',
    text: 'Identificação da causa e definição dos serviços e das peças necessárias.',
    time: '01h 10min',
    min: 70,
    share: 14,
  },
  {
    n: '03',
    title: 'Execução',
    short: 'Execução',
    text: 'Apontamento do trabalho das equipes em cada serviço da ordem.',
    time: '03h 40min',
    min: 220,
    share: 34,
  },
  {
    n: '04',
    title: 'Aguardando peças',
    short: 'Peças',
    text: 'Quando aplicável, o tempo de espera por itens do almoxarifado fica visível.',
    time: '02h 30min',
    min: 150,
    share: 26,
    optional: true,
    bottleneck: true,
  },
  {
    n: '05',
    title: 'Inspeção',
    short: 'Inspeção',
    text: 'Conferência do serviço por checklist digital antes da liberação.',
    time: '00h 50min',
    min: 50,
    share: 12,
  },
  {
    n: '06',
    title: 'Liberação do equipamento',
    short: 'Liberação',
    text: 'O equipamento retorna à operação com o histórico do processo registrado.',
    time: '00h 30min',
    min: 30,
    share: 8,
  },
];

// Seção 5 — ecossistema
export const MODULES = [
  {
    key: 'mmo', n: '01', title: 'Gestão de manutenção', tag: 'MMO', icon: 'wrench',
    text: 'Do plano de revisão à liberação do caminhão, com o tempo de cada etapa.',
    covers: ['Várias oficinas e almoxarifados', 'Ordens, peças e estoque juntos', 'Checklist na entrada e na saída'],
    links: ['tel', 'sal'],
  },
  {
    key: 'tel', n: '02', title: 'Telemetria avançada', tag: 'Telemetria', icon: 'signal',
    text: 'O que os módulos do veículo já medem, na tela da sua equipe.',
    covers: ['Rotação, temperatura e consumo', 'Códigos de falha', 'Freada brusca, banguela e motor ocioso'],
    links: ['mmo', 'vid', 'sal'],
  },
  {
    key: 'vid', n: '03', title: 'Videotelemetria', tag: 'Vídeo', icon: 'camera',
    text: 'Quando algo acontece, há imagem da estrada e da cabine.',
    covers: ['Até 4 câmeras por veículo', 'Fadiga, celular e distração', 'Risco de colisão e saída de faixa'],
    links: ['tel', 'sal'],
  },
  {
    key: 'jor', n: '04', title: 'Jornada dos motoristas', tag: 'Jornada', icon: 'clock',
    text: 'Direção, espera e descanso de cada motorista, com aviso antes do limite.',
    covers: ['Tempo ao volante e de espera', 'Descanso entre jornadas', 'Motorista identificado no veículo'],
    links: ['sal'],
  },
  {
    key: 'pne', n: '05', title: 'Gestão de pneus', tag: 'Pneus', icon: 'tire',
    text: 'Uma ficha por pneu, da montagem à última recapagem.',
    covers: ['Etiqueta RFID em cada pneu', 'Sulco, rodízio e recapagem', 'Custo por km de cada pneu'],
    links: ['sal'],
  },
  {
    key: 'sal', n: '06', title: 'Sala de Situação', tag: 'Sala', icon: 'grid',
    text: 'O que rodou, o que parou e por quê, numa tela só.',
    covers: ['Situação de cada veículo', 'Disponibilidade da frota', 'Manutenção, telemetria, pneus e jornada'],
    links: ['mmo', 'tel', 'vid', 'jor', 'pne'],
  },
];

// Seção 8 — valor
export const VALUES = [
  { title: 'Visão operacional', text: 'Acompanhe informações relevantes da frota em uma visão integrada.' },
  { title: 'Controle da manutenção', text: 'Visualize as etapas do processo e acompanhe o tempo dedicado a cada fase.' },
  { title: 'Gestão conectada', text: 'Integre manutenção, telemetria e outras tecnologias de gestão operacional.' },
  { title: 'Acompanhamento dos ativos', text: 'Tenha uma visão mais completa da disponibilidade dos equipamentos e da operação.' },
];

// Seção 7 — frota demonstrativa da Sala de Situação (determinística)
export const FLEET_STATUS = {
  op: { label: 'Em operação' },
  mnt: { label: 'Em manutenção' },
  wait: { label: 'Aguardando peças' },
  rel: { label: 'Liberado no dia' },
};

export function demoFleet(count = 60) {
  // Gerador pseudoaleatório fixo para a mesma distribuição em toda renderização
  let seed = 7;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: count }, (_, i) => {
    const r = rand();
    const status = r < 0.72 ? 'op' : r < 0.86 ? 'mnt' : r < 0.92 ? 'wait' : 'rel';
    return { id: `TRK-${String(i + 1).padStart(2, '0')}`, status };
  });
}

// Diagnóstico guiado — perguntas e regras de recomendação.
// A recomendação é orientativa: indica por onde começar a conversa, não substitui a avaliação da equipe.
export const DIAGNOSTIC = [
  {
    id: 'mnt', q: 'Como a manutenção é acompanhada hoje?',
    options: [
      { v: 'paper', label: 'Planilhas, papel ou mensagens' },
      { v: 'nostage', label: 'Sistema, mas sem controle das etapas' },
      { v: 'stage', label: 'Sistema com controle das etapas' },
      { v: 'none', label: 'Não há acompanhamento estruturado' },
    ],
  },
  {
    id: 'shops', q: 'Quantas oficinas ou almoxarifados você gerencia?',
    options: [
      { v: '1', label: 'Uma estrutura' },
      { v: '2-5', label: 'De duas a cinco' },
      { v: '6+', label: 'Mais de cinco' },
    ],
  },
  {
    id: 'tel', q: 'Os veículos já têm telemetria?',
    options: [
      { v: 'integrated', label: 'Sim, integrada à gestão' },
      { v: 'isolated', label: 'Sim, mas os dados ficam isolados' },
      { v: 'no', label: 'Ainda não' },
    ],
  },
  {
    id: 'goal', q: 'Qual desafio é mais urgente agora?',
    options: [
      { v: 'avail', label: 'Disponibilidade dos ativos' },
      { v: 'downtime', label: 'Tempo de parada na oficina' },
      { v: 'road', label: 'Visibilidade do que acontece na estrada' },
      { v: 'journey', label: 'Jornada dos motoristas' },
      { v: 'tires', label: 'Gestão dos pneus' },
      { v: 'overview', label: 'Visão consolidada da operação' },
    ],
  },
];

export function recommend(a) {
  const score = { mmo: 0, tel: 0, vid: 0, jor: 0, pne: 0, sal: 0 };
  const why = { mmo: [], tel: [], vid: [], jor: [], pne: [], sal: [] };
  const add = (k, pts, reason) => { score[k] += pts; why[k].push(reason); };

  if (a.mnt !== 'stage') add('mmo', 3, 'a manutenção ainda não tem as etapas acompanhadas e cronometradas');
  if (a.shops !== '1') add('mmo', 1, 'há mais de uma oficina ou almoxarifado para coordenar');
  if (a.goal === 'downtime') add('mmo', 3, 'o tempo de parada na oficina é a prioridade');
  if (a.goal === 'avail') { add('mmo', 2, 'a disponibilidade depende de liberar os ativos da manutenção'); add('tel', 1, 'informações dos veículos ajudam a acompanhar a disponibilidade'); }
  if (a.tel === 'no') add('tel', 3, 'os veículos ainda não têm telemetria');
  if (a.tel === 'isolated') { add('tel', 2, 'os dados de telemetria estão isolados da gestão'); add('sal', 2, 'é preciso reunir dados hoje dispersos'); }
  if (a.goal === 'road') { add('vid', 3, 'a prioridade é enxergar o que acontece na estrada'); add('tel', 1, 'telemetria e videotelemetria se complementam'); }
  if (a.goal === 'journey') add('jor', 3, 'a jornada dos motoristas é a prioridade');
  if (a.goal === 'tires') add('pne', 3, 'a gestão dos pneus é a prioridade');
  if (a.goal === 'overview') add('sal', 3, 'a prioridade é uma visão consolidada da operação');
  if (a.shops === '6+') add('sal', 1, 'muitas estruturas pedem acompanhamento centralizado');

  // A prioridade declarada pelo visitante abre a recomendação
  const goalKey = { avail: 'mmo', downtime: 'mmo', road: 'vid', journey: 'jor', tires: 'pne', overview: 'sal' }[a.goal];
  const picked = Object.keys(score)
    .filter((k) => score[k] >= 2)
    .sort((x, y) => (y === goalKey) - (x === goalKey) || score[y] - score[x])
    .slice(0, 3);
  if (picked.length >= 2 && !picked.includes('sal')) {
    picked.push('sal');
    why.sal.push('com mais de um módulo, a Sala de Situação reúne tudo em uma visão');
  }
  return picked.map((k) => ({ key: k, reasons: why[k] }));
}
