import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  CategoryOption,
  EntryType,
  MatchSetScore,
  ParticipationDetail,
  PlayerDetailsApiItem,
  PlayerTournamentView,
  StageConfig,
  StageControlMode,
  StageFormat,
  StageLinkType,
  StageStandings,
  TournamentDetail,
  TournamentGraph,
  TournamentItem,
  TournamentModality,
  TournamentStatus,
  TournamentTemplateType,
  TournamentWarning,
} from '../models/tournament.model';

export type { TournamentItem } from '../models/tournament.model';

@Injectable({
  providedIn: 'root',
})
export class TournamentsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/tournaments`;

  findAll(filters?: {
    status?: string;
    modality?: string;
    categoryKey?: number | string;
    search?: string;
  }): Observable<TournamentItem[]> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.modality) params = params.set('modality', filters.modality);
    if (filters?.categoryKey) params = params.set('categoryKey', String(filters.categoryKey));
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<TournamentItem[]>(this.apiUrl, { params });
  }

  findOne(tourKey: number): Observable<TournamentDetail> {
    return this.http.get<TournamentDetail>(`${this.apiUrl}/${tourKey}`);
  }

  create(payload: {
    tourName: string;
    tourDescription?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    status?: TournamentStatus;
    modality: TournamentModality;
    defaultFee?: number;
    categoryKey: number;
  }): Observable<TournamentDetail> {
    return this.http.post<TournamentDetail>(this.apiUrl, payload);
  }

  update(
    tourKey: number,
    payload: Partial<{
      tourName: string;
      tourDescription: string | null;
      startDate: string | null;
      endDate: string | null;
      status: TournamentStatus;
      modality: TournamentModality;
      defaultFee: number;
      categoryKey: number;
    }>,
  ): Observable<TournamentDetail> {
    return this.http.patch<TournamentDetail>(`${this.apiUrl}/${tourKey}`, payload);
  }

  remove(tourKey: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${tourKey}`);
  }

  getMyTournaments(): Observable<PlayerTournamentView[]> {
    return this.http.get<PlayerTournamentView[]>(`${this.apiUrl}/my-tournaments`);
  }

  registerParticipation(
    tourKey: number,
    payload: {
      playerKey?: number;
      playerOneKey?: number;
      playerTwoKey?: number;
      tournamentAmount?: number;
    },
  ): Observable<{
    participation: ParticipationDetail;
    charges: any[];
    warnings: TournamentWarning[];
  }> {
    return this.http.post<any>(`${this.apiUrl}/${tourKey}/participations`, payload);
  }

  removeParticipation(tourKey: number, parKey: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${tourKey}/participations/${parKey}`);
  }

  getGraph(tourKey: number): Observable<TournamentGraph> {
    return this.http.get<TournamentGraph>(`${this.apiUrl}/${tourKey}/stages`);
  }

  applyTemplate(
    tourKey: number,
    payload: {
      template: TournamentTemplateType;
      controlMode: StageControlMode;
      stageConfig?: StageConfig;
      assignAllParticipants?: boolean;
    },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/templates/apply`, payload);
  }

  createStage(
    tourKey: number,
    payload: {
      stageName: string;
      format: StageFormat;
      controlMode: StageControlMode;
      stageOrder?: number;
      stageConfig?: StageConfig;
    },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages`, payload);
  }

  updateStage(
    tourKey: number,
    stageKey: number,
    payload: Partial<{
      stageName: string;
      format: StageFormat;
      controlMode: StageControlMode;
      stageOrder: number;
      stageConfig: StageConfig;
    }>,
  ): Observable<any> {
    return this.http.patch(`${this.apiUrl}/${tourKey}/stages/${stageKey}`, payload);
  }

  deleteStage(tourKey: number, stageKey: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${tourKey}/stages/${stageKey}`);
  }

  createLink(
    tourKey: number,
    payload: { sourceStageKey: number; targetStageKey: number; linkType?: StageLinkType },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/links`, payload);
  }

  deleteLink(tourKey: number, linkKey: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${tourKey}/stages/links/${linkKey}`);
  }

  assignParticipants(
    tourKey: number,
    stageKey: number,
    participants: Array<{
      participationKey: number;
      seedNumber?: number | null;
      entryType?: EntryType;
      manualSlot?: number | null;
    }>,
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/participants`, {
      participants,
    });
  }

  generateStage(tourKey: number, stageKey: number, forceReset = false): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/generate`, {
      forceReset,
    });
  }

  confirmStage(tourKey: number, stageKey: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/confirm`, {});
  }

  swapParticipants(
    tourKey: number,
    stageKey: number,
    payload: {
      sourceStageKey: number;
      sourceParticipationKey: number;
      targetStageKey: number;
      targetParticipationKey: number;
    },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/swap`, payload);
  }

  swissNextRound(tourKey: number, stageKey: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/swiss/next-round`, {});
  }

  updateManualMatch(
    tourKey: number,
    stageKey: number,
    matchKey: number,
    payload: {
      slot1ParticipationKey?: number | null;
      slot2ParticipationKey?: number | null;
      isBye?: boolean;
    },
  ): Observable<any> {
    return this.http.patch(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/matches/${matchKey}`,
      payload,
    );
  }

  recordMatchResult(
    tourKey: number,
    matchKey: number,
    payload: {
      status: 'COMPLETED' | 'WALKOVER' | 'RETIRED';
      winnerSlot?: 1 | 2;
      sets?: MatchSetScore[];
    },
  ): Observable<any> {
    return this.http.put(`${this.apiUrl}/${tourKey}/matches/${matchKey}/result`, payload);
  }

  getStandings(tourKey: number, stageKey: number): Observable<StageStandings> {
    return this.http.get<StageStandings>(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/standings`,
    );
  }

  setManualTiebreak(
    tourKey: number,
    stageKey: number,
    rankings: Array<{ participationKey: number; rank: number }>,
  ): Observable<StageStandings> {
    return this.http.patch<StageStandings>(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/manual-tiebreak`,
      { rankings },
    );
  }

  promoteStage(
    tourKey: number,
    sourceStageKey: number,
    targetStageKey: number,
    autoGenerate = false,
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${sourceStageKey}/promote`, {
      targetStageKey,
      autoGenerate,
    });
  }

  getCategories(): Observable<CategoryOption[]> {
    return this.http.get<CategoryOption[]>(`${environment.apiUrl}/tennis-categories`);
  }

  getPlayers(): Observable<PlayerDetailsApiItem[]> {
    return this.http.get<PlayerDetailsApiItem[]>(`${environment.apiUrl}/players/details`);
  }
}
