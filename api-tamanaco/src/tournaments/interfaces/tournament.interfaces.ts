export type TournamentStatus = 'DRAFT' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TournamentModality = 'SINGLES' | 'DOUBLES';
export type StageFormat =
  | 'ROUND_ROBIN'
  | 'SINGLE_ELIMINATION'
  | 'DOUBLE_ELIMINATION'
  | 'SWISS'
  | 'CUSTOM';
export type StageControlMode = 'AUTO' | 'SEMI_MANUAL' | 'MANUAL';
export type StageStatus = 'DRAFT' | 'READY' | 'IN_PROGRESS' | 'COMPLETED';
export type StageLinkType = 'QUALIFIERS' | 'LOSERS' | 'BEST_RUNNERS_UP' | 'MANUAL';
export type EntryType = 'RANKING_BYE' | 'WILDCARD' | 'QUALIFIED' | 'MANUAL';
export type DoublesSeedingMode = 'SUM' | 'AVG' | 'MANUAL';
export type TiebreakerCriterion =
  | 'POINTS'
  | 'WINS'
  | 'HEAD_TO_HEAD'
  | 'SETS_DIFF'
  | 'GAMES_DIFF'
  | 'SETS_WON'
  | 'GAMES_WON'
  | 'RANKING'
  | 'MANUAL';

export type MatchStatusName =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'WALKOVER'
  | 'RETIRED'
  | 'BYE'
  | 'CANCELLED';

export interface StageConfig {
  groupCount?: number;
  roundsPerPair?: number;
  advanceCount?: number;
  bestRunnersUpCount?: number;
  hasThirdPlaceMatch?: boolean;
  includeConsolation?: boolean;
  doublesSeedingMode?: DoublesSeedingMode;
  pointsWin?: number;
  pointsLoss?: number;
  pointsWalkoverWin?: number;
  pointsWalkoverLoss?: number;
  pointsDraw?: number;
  tiebreakers?: TiebreakerCriterion[];
}

export interface TournamentWarning {
  code: 'PLAYER_DELINQUENT';
  playerKey: number;
  playerName: string;
  message: string;
}

export interface ParticipationDisplay {
  partKey: number;
  tournament_tourKey: number;
  tournamentAmount: number;
  startDate: Date | null;
  endDate: Date | null;
  player_profileKey: number | null;
  double_doubleKey: number | null;
  label: string;
  players: Array<{
    profileKey: number;
    fullName: string;
    docNumber: string | null;
    delinquencyStatus: string;
    rankingPosition: number | null;
  }>;
  charges: Array<{
    chargeKey: number;
    account_accountKey: number;
    chargeAmount: number;
    paidAmount: number;
    balanceRemaining: number;
    chargeStatus: string;
  }>;
}

export interface StandingRowDto {
  participationKey: number;
  label: string;
  seedNumber: number | null;
  position: number;
  played: number;
  won: number;
  lost: number;
  walkoverWins: number;
  walkoverLosses: number;
  setsWon: number;
  setsLost: number;
  setsDiff: number;
  gamesWon: number;
  gamesLost: number;
  gamesDiff: number;
  points: number;
  rankingPosition: number | null;
  manualTiebreakRank: number | null;
  qualified: boolean;
  qualifiedVia?: 'GROUP' | 'BEST_RUNNER_UP' | null;
  isTied: boolean;
  groupStageKey: number;
  groupName: string;
}

export const DEFAULT_TIEBREAKERS: TiebreakerCriterion[] = [
  'POINTS',
  'HEAD_TO_HEAD',
  'SETS_DIFF',
  'GAMES_DIFF',
  'RANKING',
  'MANUAL',
];

export const ALLOWED_TIEBREAKERS: TiebreakerCriterion[] = [
  'POINTS',
  'WINS',
  'HEAD_TO_HEAD',
  'SETS_DIFF',
  'GAMES_DIFF',
  'SETS_WON',
  'GAMES_WON',
  'RANKING',
  'MANUAL',
];

export const DEFAULT_STAGE_CONFIG: Required<StageConfig> = {
  groupCount: 2,
  roundsPerPair: 1,
  advanceCount: 2,
  bestRunnersUpCount: 0,
  hasThirdPlaceMatch: false,
  includeConsolation: false,
  doublesSeedingMode: 'AVG',
  pointsWin: 3,
  pointsLoss: 1,
  pointsWalkoverWin: 3,
  pointsWalkoverLoss: 0,
  pointsDraw: 1,
  tiebreakers: [...DEFAULT_TIEBREAKERS],
};

export const TERMINAL_MATCH_STATUSES: ReadonlySet<string> = new Set([
  'COMPLETED',
  'WALKOVER',
  'RETIRED',
  'BYE',
]);
