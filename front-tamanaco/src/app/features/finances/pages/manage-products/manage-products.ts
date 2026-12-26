import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { FinancesNav } from '../../components/finances-nav/finances-nav';
import { FinanceModal } from '../../components/finance-modal/finance-modal';
import { ProductCreateForm } from '../../components/product-create-form/product-create-form';
import type { CreateProductPayload, ProductItem } from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-manage-products',
  imports: [CurrencyPipe, DatePipe, FinancesNav, FinanceModal, ProductCreateForm],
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

  readonly isModalOpen = signal<boolean>(false);
  readonly editingProduct = signal<ProductItem | null>(null);
  readonly isSavingProduct = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);
  readonly isDeletingKey = signal<number | null>(null);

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

  openCreateModal(): void {
    this.modalError.set(null);
    this.actionMessage.set(null);
    this.editingProduct.set(null);
    this.isModalOpen.set(true);
  }

  openEditModal(product: ProductItem): void {
    this.modalError.set(null);
    this.actionMessage.set(null);
    this.editingProduct.set(product);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    if (this.isSavingProduct()) return;
    this.isModalOpen.set(false);
    this.editingProduct.set(null);
    this.modalError.set(null);
  }

  onSaveProduct(payload: CreateProductPayload): void {
    if (this.isSavingProduct()) return;
    this.modalError.set(null);
    this.isSavingProduct.set(true);

    const existing = this.editingProduct();
    const request$ = existing
      ? this.financesService.updateProduct(existing.productKey, payload)
      : this.financesService.createProduct(payload);

    request$.pipe(finalize(() => this.isSavingProduct.set(false))).subscribe({
      next: () => {
        this.isModalOpen.set(false);
        this.editingProduct.set(null);
        this.actionMessage.set(
          existing
            ? `Producto "${payload.productDescription}" actualizado correctamente.`
            : `Producto "${payload.productDescription}" creado correctamente.`,
        );
        this.loadProducts();
      },
      error: (err) => {
        this.modalError.set(
          err?.error?.message || 'Ocurrió un error al guardar el producto.',
        );
      },
    });
  }

  onDelete(product: ProductItem): void {
    if (this.isDeletingKey() !== null) return;
    if (!confirm(`¿Eliminar el producto "${product.productDescription}"?`)) return;

    this.errorMessage.set(null);
    this.actionMessage.set(null);
    this.isDeletingKey.set(product.productKey);
    this.financesService
      .deleteProduct(product.productKey)
      .pipe(finalize(() => this.isDeletingKey.set(null)))
      .subscribe({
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
