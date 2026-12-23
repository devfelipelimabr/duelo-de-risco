export const MODES = {
  duel_1v1: {
    id: 'duel_1v1',
    name: 'Duelo 1v1 Rápido',
    description: 'Duelo direto em 5 rodadas com sabotagem tática e pressão.',
    minPlayers: 2,
    maxPlayers: 2,
    defaultRounds: 5,
    roundTimeMs: 36000,
  },
  elimination: {
    id: 'elimination',
    name: 'Eliminação (4-8)',
    description: 'Sobrevivência PvP: quem errar ou responder por último é eliminado.',
    minPlayers: 4,
    maxPlayers: 8,
    defaultRounds: 6,
    roundTimeMs: 32000,
  },
  themed: {
    id: 'themed',
    name: 'Temático / Sazonal',
    description: 'Partida focada em uma categoria específica para 2 a 4 jogadores.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultRounds: 5,
    roundTimeMs: 36000,
  },
  solo: {
    id: 'solo',
    name: 'Solo — Escada do Milhão',
    description: 'Modo individual clássico: escale os 12 degraus até R$ 1.000.000 com ajudas clássicas e 2 portos seguros.',
    minPlayers: 1,
    maxPlayers: 1,
    defaultRounds: 12,
    roundTimeMs: 40000,
    isSolo: true,
  },
};

export const ABILITIES = {
  nevoa: {
    id: 'nevoa',
    name: 'Bloqueio / Névoa',
    shortLabel: 'Névoa',
    category: 'ofensiva',
    requiresTarget: true,
    description: 'Oculta 1 alternativa na tela do rival e reduz pela metade o tempo restante dele nesta rodada.',
  },
  pressao: {
    id: 'pressao',
    name: 'Roubo de Turno / Pressão',
    shortLabel: 'Pressão',
    category: 'ofensiva',
    requiresTarget: true,
    description: 'Bloqueia as ajudas do rival nesta rodada e encurta a janela de bônus de velocidade dele.',
  },
  escudo: {
    id: 'escudo',
    name: 'Escudo',
    shortLabel: 'Escudo',
    category: 'defensiva',
    requiresTarget: false,
    description: 'Anula uma sabotagem recebida (Névoa/Pressão) nesta rodada OU protege contra perda de pontos se errar.',
  },
  cartas: {
    id: 'cartas',
    name: 'Cartas',
    shortLabel: 'Cartas',
    category: 'classica',
    requiresTarget: false,
    description: 'Elimina 2 alternativas incorretas para você nesta rodada.',
  },
  universitarios: {
    id: 'universitarios',
    name: 'Universitários',
    shortLabel: 'Universitários',
    category: 'classica',
    requiresTarget: false,
    description: 'Exibe porcentagens simuladas de votação dos universitários com viés para a resposta correta.',
  },
};

export const ABILITY_LIST = Object.values(ABILITIES);
export const MAX_LOADOUT_SIZE = 3;
export const MAX_BANNED_CATEGORIES = 2;
export const MIN_ACTIVE_CATEGORIES = 2;
export const DEFAULT_LOADOUT = ['escudo', 'cartas', 'nevoa'];
export const SOLO_DEFAULT_LOADOUT = ['escudo', 'cartas', 'universitarios'];

export const RISK_LADDER = [
  { round: 1, label: 'R$ 1.000', basePoints: 1000, multiplier: 1.0, wrongPenaltyRate: 0.2, isDecisive: false },
  { round: 2, label: 'R$ 5.000', basePoints: 5000, multiplier: 1.25, wrongPenaltyRate: 0.25, isDecisive: false },
  { round: 3, label: 'R$ 20.000', basePoints: 20000, multiplier: 1.5, wrongPenaltyRate: 0.3, isDecisive: false },
  { round: 4, label: 'R$ 100.000', basePoints: 100000, multiplier: 2.0, wrongPenaltyRate: 0.35, isDecisive: false },
  { round: 5, label: 'R$ 250.000', basePoints: 250000, multiplier: 2.25, wrongPenaltyRate: 0.4, isDecisive: false },
];

export const SOLO_LADDER = [
  { round: 1, label: 'R$ 1.000', basePoints: 1000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 2, label: 'R$ 2.000', basePoints: 2000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 3, label: 'R$ 5.000', basePoints: 5000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 4, label: 'R$ 10.000', basePoints: 10000, multiplier: 1.0, checkpoint: true, isDecisive: false },
  { round: 5, label: 'R$ 20.000', basePoints: 20000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 6, label: 'R$ 35.000', basePoints: 35000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 7, label: 'R$ 50.000', basePoints: 50000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 8, label: 'R$ 100.000', basePoints: 100000, multiplier: 1.0, checkpoint: true, isDecisive: false },
  { round: 9, label: 'R$ 200.000', basePoints: 200000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 10, label: 'R$ 350.000', basePoints: 350000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 11, label: 'R$ 500.000', basePoints: 500000, multiplier: 1.0, checkpoint: false, isDecisive: false },
  { round: 12, label: 'R$ 1.000.000', basePoints: 1000000, multiplier: 1.0, checkpoint: false, isDecisive: true },
];

export const DECISIVE_TIER = {
  label: 'R$ 1.000.000',
  basePoints: 300000,
  multiplier: 2.5,
  wrongPenaltyRate: 0.5,
  isDecisive: true,
};

export function getRiskTier(roundNumber, totalRounds, mode = null) {
  if (mode === 'solo') {
    if (totalRounds >= 2 && roundNumber === totalRounds) {
      return { ...SOLO_LADDER[SOLO_LADDER.length - 1], round: roundNumber };
    }
    const index = Math.max(0, Math.min(roundNumber - 1, SOLO_LADDER.length - 1));
    return { ...SOLO_LADDER[index], round: roundNumber };
  }
  if (totalRounds >= 2 && roundNumber === totalRounds) {
    return { ...DECISIVE_TIER, round: roundNumber };
  }
  const index = Math.max(0, Math.min(roundNumber - 1, RISK_LADDER.length - 1));
  return { ...RISK_LADDER[index], round: roundNumber };
}

export const DEFAULT_TIMERS = {
  prepMs: 15000,
  abilityWindowMs: 6000,
  roundResultMs: 60000,
  decisiveChoiceMs: 10000,
  botPrepDelayMs: 600,
  botAbilityDelayMs: 1200,
  botMinThinkMs: 1800,
  botMaxThinkMs: 8500,
  botDecisiveDelayMs: 900,
};

export const BOT_PROFILES = [
  { name: 'Bot Silvio', baseElo: 1040, skill: 0.78 },
  { name: 'Bot Einstein', baseElo: 1120, skill: 0.85 },
  { name: 'Bot Atena', baseElo: 1080, skill: 0.82 },
  { name: 'Bot Turing', baseElo: 1100, skill: 0.83 },
  { name: 'Bot Marie', baseElo: 1060, skill: 0.80 },
  { name: 'Bot Ada', baseElo: 1020, skill: 0.76 },
  { name: 'Bot Darwin', baseElo: 990, skill: 0.72 },
];
