import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Player } from '../../../../shared/models/player.model';
import { PlayersService } from '../../services/players.service';
import { AuthService } from '../../../auth/services/auth.service';

@Component({
  selector: 'app-details-player',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './details-player.html',
  styleUrl: './details-player.css',
})
export class DetailsPlayer implements OnInit {
  private readonly playerService = inject(PlayersService);
  readonly authService = inject(AuthService);

  readonly id = input.required<string>();
  readonly player = signal<Player | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly fullName = computed(() => {
    const p = this.player();
    if (!p) return '';
    return [p.firstName, p.secondName, p.firstLastname, p.secondLastname]
      .filter(Boolean)
      .join(' ');
  });

  readonly initials = computed(() => {
    const p = this.player();
    if (!p) return '';
    return `${p.firstName?.[0] ?? ''}${p.firstLastname?.[0] ?? ''}`.toUpperCase();
  });

  readonly latestStatus = computed(() => {
    const list = this.player()?.playerStatus ?? [];
    if (list.length === 0) return null;
    const sorted = [...list].sort(
      (a, b) => new Date(b.playerStatusDate).getTime() - new Date(a.playerStatusDate).getTime(),
    );
    return sorted[0]?.status?.statusName ?? null;
  });

  ngOnInit(): void {
    this.loadPlayer();
  }

  loadPlayer(): void {
    const playerId = Number(this.id());
    if (!Number.isInteger(playerId) || playerId <= 0) {
      this.isLoading.set(false);
      this.errorMessage.set('El identificador del jugador no es válido.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.playerService.findById(playerId).subscribe({
      next: (data) => {
        this.player.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error al cargar detalle del jugador:', err);
        this.isLoading.set(false);
        if (err?.status === 404) {
          this.errorMessage.set(`No se encontró el jugador con ID #${playerId}.`);
        } else {
          this.errorMessage.set(
            err?.error?.message || 'Error al cargar los detalles del jugador.',
          );
        }
      },
    });
  }
}
