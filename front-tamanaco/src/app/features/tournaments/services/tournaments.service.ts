import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface TournamentItem {
  tourKey: number;
  tourName: string;
  tourDescription: string | null;
  startDate: string | null;
  endDate: string | null;
  tennisCategory_catKey?: number;
  tennisCategory?: {
    catKey: number;
    categoryName: string;
  } | null;
}

@Injectable({
  providedIn: 'root',
})
export class TournamentsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/tournaments`;

  findAll(): Observable<TournamentItem[]> {
    return this.http.get<TournamentItem[]>(this.apiUrl);
  }
}
