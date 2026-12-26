import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TournamentItem, TournamentsService } from '../../services/tournaments.service';

@Component({
  selector: 'manage-tournaments',
  imports: [DatePipe],
  templateUrl: './manage-tournaments.html',
  styleUrl: './manage-tournaments.css',
})
export class ManageTournaments implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);

  readonly tournaments = signal<TournamentItem[]>([]);
  readonly search = signal<string>('');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly filteredTournaments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = this.tournaments();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.tourName.toLowerCase().includes(q) ||
        (t.tourDescription ?? '').toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    this.loadTournaments();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  loadTournaments(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.tournamentsService.findAll().subscribe({
      next: (items) => {
        this.tournaments.set(items);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los torneos registrados.',
        );
      },
    });
  }
}
