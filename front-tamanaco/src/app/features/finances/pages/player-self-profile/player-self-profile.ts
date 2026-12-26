import { Component, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import {
  chargeProgressPercent,
  chargeStatusLabel,
  getInitials,
} from '../../utils/finance-labels.util';
import type { PlayerSelfAccount } from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-player-self-profile',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './player-self-profile.html',
  styleUrl: './player-self-profile.css',
})
export class PlayerSelfProfile implements OnInit {
  private readonly financesService = inject(FinancesService);
  readonly authService = inject(AuthService);

  readonly accountData = signal<PlayerSelfAccount | null>(null);
  readonly activeTab = signal<'pending' | 'completed'>('pending');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly chargeStatusLabel = chargeStatusLabel;
  readonly getInitials = getInitials;
  readonly chargeProgressPercent = chargeProgressPercent;

  ngOnInit(): void {
    this.loadMyAccount();
  }

  loadMyAccount(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService.getMyAccount().subscribe({
      next: (data) => {
        this.accountData.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar tu información financiera.',
        );
      },
    });
  }

  onLogout(): void {
    this.authService.logout();
  }
}
