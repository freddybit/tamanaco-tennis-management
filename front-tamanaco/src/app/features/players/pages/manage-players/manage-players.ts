import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlayersTable } from '../../components/players-table/players-table';
import { PlayersService } from '../../services/players.service';
import { Player } from '../../../../shared/models/player.model';

@Component({
  selector: 'app-manage-players',
  standalone: true,
  imports: [PlayersTable, RouterLink],
  templateUrl: './manage-players.html',
  styleUrl: './manage-players.css',
})
export class ManagePlayers implements OnInit {
  private readonly playersService = inject(PlayersService);

  readonly players = signal<Player[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly playersCount = computed(() => this.players().length);
  readonly clubsCount = computed(() => {
    const uniqueClubIds = new Set<number>();
    for (const player of this.players()) {
      for (const pc of player.playerClubs ?? []) {
        const clubId = pc.Club_clubKey ?? pc.club?.clubKey;
        if (clubId !== undefined && clubId !== null) {
          uniqueClubIds.add(clubId);
        }
      }
    }
    return uniqueClubIds.size;
  });

  ngOnInit(): void {
    this.fetchPlayers();
  }

  fetchPlayers(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.playersService.findAllWithRelations().subscribe({
      next: (players) => {
        this.players.set(players);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error fetching players:', err);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los jugadores. Intenta nuevamente.',
        );
        this.isLoading.set(false);
      },
    });
  }
}
