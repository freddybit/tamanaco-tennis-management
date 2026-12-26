import type {
  EntryType,
  StageControlMode,
  StageFormat,
  StageStatus,
  TiebreakerCriterion,
  TournamentModality,
  TournamentStatus,
  TournamentTemplateType,
} from '../models/tournament.model';

export const TOURNAMENT_STATUS_LABELS: Record<TournamentStatus, string> = {
  DRAFT: 'Borrador',
  OPEN: 'Inscripciones abiertas',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Finalizado',
  CANCELLED: 'Cancelado',
};

export const MODALITY_LABELS: Record<TournamentModality, string> = {
  SINGLES: 'Singles',
  DOUBLES: 'Dobles',
};

export const STAGE_FORMAT_LABELS: Record<StageFormat, string> = {
  ROUND_ROBIN: 'Grupos (Round-Robin)',
  SINGLE_ELIMINATION: 'Eliminación Directa',
  DOUBLE_ELIMINATION: 'Doble Eliminación / Consolación',
  SWISS: 'Sistema Suizo',
  CUSTOM: 'Personalizado / Libre',
};

export const CONTROL_MODE_LABELS: Record<StageControlMode, string> = {
  AUTO: 'Automático',
  SEMI_MANUAL: 'Semi-manual',
  MANUAL: 'Manual',
};

export const STAGE_STATUS_LABELS: Record<StageStatus, string> = {
  DRAFT: 'Borrador',
  READY: 'Listo',
  IN_PROGRESS: 'En juego',
  COMPLETED: 'Completado',
};

export const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  RANKING_BYE: 'Pase por ranking',
  WILDCARD: 'Wildcard',
  QUALIFIED: 'Clasificado',
  MANUAL: 'Manual',
};

export const MATCH_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Finalizado',
  WALKOVER: 'Walkover',
  RETIRED: 'Retiro',
  BYE: 'BYE',
  CANCELLED: 'Cancelado',
};

export const TIEBREAKER_LABELS: Record<TiebreakerCriterion, string> = {
  POINTS: 'Puntos',
  WINS: 'Victorias',
  HEAD_TO_HEAD: 'Enfrentamiento directo (H2H)',
  SETS_DIFF: 'Diferencia de sets',
  GAMES_DIFF: 'Diferencia de games',
  SETS_WON: 'Sets ganados',
  GAMES_WON: 'Games ganados',
  RANKING: 'Ranking',
  MANUAL: 'Desempate manual',
};

export const TEMPLATE_OPTIONS: Array<{
  id: TournamentTemplateType;
  label: string;
  description: string;
}> = [
  {
    id: 'GROUPS_TO_KNOCKOUT',
    label: 'Grupos → Eliminación Directa',
    description: 'Fase de grupos serpentina seguida de cuadro final con 3er puesto opcional.',
  },
  {
    id: 'SINGLE_ELIMINATION',
    label: 'Eliminación Directa',
    description: 'Cuadro clásico potencia de 2 con byes automáticos para mejores seeds.',
  },
  {
    id: 'ROUND_ROBIN',
    label: 'Solo Grupos (Round-Robin)',
    description: 'Todos contra todos a 1 o 2 vueltas con desempates configurables.',
  },
  {
    id: 'QUALY_TO_MAIN',
    label: 'Qualy → Cuadro Principal',
    description: 'Fase clasificatoria enlazada al cuadro principal con opción de pases directos.',
  },
  {
    id: 'DOUBLE_ELIMINATION',
    label: 'Doble Eliminación / Consolación',
    description: 'Cuadro principal + cuadro de perdedores conectado hacia la gran final.',
  },
  {
    id: 'SWISS',
    label: 'Sistema Suizo',
    description: 'Rondas progresivas emparejando rivales de puntaje similar sin repetir cruces.',
  },
];

export function splitDoublesPreview(amount: number): [number, number] {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
  const half = Math.floor(safe / 2);
  const rem = safe % 2;
  return [(half + rem) / 100, half / 100];
}

export function formatSetSummary(sets: Array<{ gamesPlayerOne: number; gamesPlayerTwo: number; tieBreak?: boolean; tiePlayerOne?: number | null; tiePlayerTwo?: number | null }>): string {
  if (!sets || sets.length === 0) return '';
  return sets
    .map((s) => {
      const base = `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
      if (s.tieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
        return `${base}(${Math.min(s.tiePlayerOne, s.tiePlayerTwo)})`;
      }
      return base;
    })
    .join(' ');
}
