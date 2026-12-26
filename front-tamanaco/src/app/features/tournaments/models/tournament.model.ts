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

export type TournamentTemplateType =
  | 'ROUND_ROBIN'
  | 'SINGLE_ELIMINATION'
  | 'GROUPS_TO_KNOCKOUT'
  | 'QUALY_TO_MAIN'
  | 'DOUBLE_ELIMINATION'
  | 'SWISS';

export interface StageConfig {
  groupCount?: number;
  roundsPerPair?: number;
  advanceCount?: number;
  bestRunnersUpCount?: number;
  hasThirdPlaceMatch?: boolean;
  includeConsolation?: boolean;
  doublesSeedingMode?: 'SUM' | 'AVG' | 'MANUAL';
  pointsWin?: number;
  pointsLoss?: number;
  pointsWalkoverWin?: number;
  pointsWalkoverLoss?: number;
  pointsDraw?: number;
  tiebreakers?: TiebreakerCriterion[];
}

export interface TournamentItem {
  tourKey: number;
  tourName: string;
  tourDescription: string | null;
  startDate: string | null;
  endDate: string | null;
  status: TournamentStatus;
  modality: TournamentModality;
  defaultFee: number;
  tennisCategory_catKey?: number;
  tennisCategory?: {
    catKey: number;
    categoryName: string;
  } | null;
  participantsCount?: number;
  stagesCount?: number;
}

export interface ParticipationPlayerInfo {
  profileKey: number;
  fullName: string;
  docNumber: string | null;
  delinquencyStatus: string;
  rankingPosition: number | null;
}

export interface ParticipationChargeInfo {
  chargeKey: number;
  account_accountKey: number;
  chargeAmount: number;
  paidAmount: number;
  balanceRemaining: number;
  chargeStatus: string;
}

export interface ParticipationDetail {
  partKey: number;
  tournament_tourKey: number;
  tournamentAmount: number;
  startDate: string | null;
  endDate: string | null;
  player_profileKey: number | null;
  double_doubleKey: number | null;
  label: string;
  players: ParticipationPlayerInfo[];
  charges: ParticipationChargeInfo[];
}

export interface TournamentWarning {
  code: 'PLAYER_DELINQUENT';
  playerKey: number;
  playerName: string;
  message: string;
}

export interface TournamentDetail extends TournamentItem {
  participations: ParticipationDetail[];
}

export interface MatchSlot {
  slotNumber: 1 | 2;
  participationKey: number | null;
  label: string;
  seedNumber: number | null;
  entryType: string | null;
}

export interface MatchSetScore {
  setKey?: number;
  setNumber: number;
  gamesPlayerOne: number;
  gamesPlayerTwo: number;
  tieBreak?: boolean;
  tiePlayerOne?: number | null;
  tiePlayerTwo?: number | null;
  superTieBreak?: boolean;
}

export interface MatchNode {
  matchKey: number;
  stageKey: number;
  roundNumber: number;
  matchOrder: number;
  isBye: boolean;
  isWalkover: boolean;
  isRetired: boolean;
  status: string;
  nextWinnerMatchKey: number | null;
  nextWinnerSlot: 1 | 2 | null;
  nextLoserMatchKey: number | null;
  nextLoserSlot: 1 | 2 | null;
  winnerParticipationKey: number | null;
  slots: MatchSlot[];
  sets: MatchSetScore[];
}

export interface StageParticipant {
  stageParticipationKey: number;
  participationKey: number;
  label: string;
  seedNumber: number | null;
  entryType: EntryType;
  manualSlot: number | null;
  manualTiebreakRank: number | null;
}

export interface TournamentStageNode {
  tournamentStageKey: number;
  stageName: string;
  tournamentStageType: string;
  stageOrder: number;
  format: StageFormat;
  controlMode: StageControlMode;
  status: StageStatus;
  stageConfig: StageConfig;
  tournament_tourKey: number;
  parentStageKey: number | null;
  topologicalLevel: number;
  participants: StageParticipant[];
  matches: MatchNode[];
}

export interface TournamentStageLink {
  stageLinkKey: number;
  sourceStageKey: number;
  targetStageKey: number;
  linkType: StageLinkType;
  linkRule: Record<string, any>;
}

export interface TournamentGraph {
  stages: TournamentStageNode[];
  links: TournamentStageLink[];
}

export interface StandingRow {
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

export interface GroupStandings {
  groupStageKey: number;
  groupName: string;
  rows: StandingRow[];
}

export interface StageStandings {
  stageKey: number;
  stageName: string;
  appliedTiebreakers: TiebreakerCriterion[];
  advanceCount: number;
  bestRunnersUpCount: number;
  groups: GroupStandings[];
  bestRunnersUp: StandingRow[];
}

export interface PlayerTournamentView {
  tourKey: number;
  tourName: string;
  tourDescription: string | null;
  status: TournamentStatus;
  modality: TournamentModality;
  startDate: string | null;
  endDate: string | null;
  categoryName: string | null;
  myParticipationKey: number;
  myLabel: string;
  stages: TournamentStageNode[];
  links: TournamentStageLink[];
  standings: StageStandings[];
}

export interface CategoryOption {
  catKey: number;
  categoryName: string;
  type?: string | null;
}

export interface PlayerOption {
  profileKey: number;
  firstName: string;
  firstLastname: string;
  docNumber?: string | null;
  statusName?: string;
}

export interface PlayerDetailsApiItem {
  profileKey: number;
  firstName: string;
  firstLastname: string;
  identityDocument?: { docNumber?: string | null } | null;
  playerStatus?: Array<{
    playerStatusKey?: number;
    playerStatusDate?: string;
    status?: { statusName?: string } | null;
  }>;
}
