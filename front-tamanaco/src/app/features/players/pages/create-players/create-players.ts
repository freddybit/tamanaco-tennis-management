import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PlayerCreateForm } from '../../components/player-create-form/player-create-form';
import { PlayersService } from '../../services/players.service';
import { CreatePlayerPayload, Player } from '../../../../shared/models/player.model';

@Component({
  selector: 'app-create-players',
  standalone: true,
  imports: [PlayerCreateForm],
  templateUrl: './create-players.html',
  styleUrl: './create-players.css',
})
export class CreatePlayers implements OnInit {
  private readonly router = inject(Router);
  private readonly playersService = inject(PlayersService);

  readonly id = input<string>();
  readonly isEditMode = computed(() => Boolean(this.id()));
  readonly editingPlayer = signal<Player | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    const rawId = this.id();
    if (!rawId) return;

    const playerId = Number(rawId);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      this.errorMessage.set('El identificador del jugador no es válido.');
      return;
    }

    this.isLoading.set(true);
    this.playersService.findById(playerId).subscribe({
      next: (player) => {
        this.editingPlayer.set(player);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || `No se pudo cargar el jugador #${playerId} para edición.`,
        );
      },
    });
  }

  handlePlayerSubmit(payload: CreatePlayerPayload): void {
    this.isSaving.set(true);
    this.errorMessage.set(null);

    const body: CreatePlayerPayload = {
      ...payload,
      tennisCategoriesKeys: payload.tennisCategoriesKeys ?? [],
      clubsKeys: payload.clubsKeys
        ? payload.clubsKeys.filter((id): id is number => id !== null)
        : [],
    };

    const rawId = this.id();
    const request$ = rawId
      ? this.playersService.update(Number(rawId), body)
      : this.playersService.create(body);

    request$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.router.navigate(['/backoffice/players']);
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = err?.error?.message;
        this.errorMessage.set(
          Array.isArray(msg)
            ? msg.join(' · ')
            : msg || 'Error al guardar el jugador en la base de datos.',
        );
      },
    });
  }

  handleCancel(): void {
    this.router.navigate(['/backoffice/players']);
  }
}
