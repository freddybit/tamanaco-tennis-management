import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import type { ProductItem } from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-manage-products',
  imports: [RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './manage-products.html',
  styleUrl: './manage-products.css',
})
export class ManageProducts implements OnInit {
  private readonly financesService = inject(FinancesService);
  readonly authService = inject(AuthService);

  readonly products = signal<ProductItem[]>([]);
  readonly search = signal<string>('');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);

  readonly filteredProducts = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = this.products();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.productDescription.toLowerCase().includes(q) ||
        (p.productObservation ?? '').toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    this.loadProducts();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  loadProducts(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService.getProducts().subscribe({
      next: (items) => {
        this.products.set(items);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'Error al cargar el catálogo de productos.');
      },
    });
  }

  onDelete(product: ProductItem): void {
    if (!confirm(`¿Eliminar el producto "${product.productDescription}"?`)) return;

    this.errorMessage.set(null);
    this.actionMessage.set(null);
    this.financesService.deleteProduct(product.productKey).subscribe({
      next: (res) => {
        this.actionMessage.set(res.message);
        this.loadProducts();
      },
      error: (err) => {
        this.errorMessage.set(
          err?.error?.message || 'No se pudo eliminar el producto.',
        );
      },
    });
  }
}
