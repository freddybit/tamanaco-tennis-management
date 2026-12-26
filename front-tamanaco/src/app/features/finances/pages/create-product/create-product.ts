import { Component, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { ProductCreateForm } from '../../components/product-create-form/product-create-form';
import type { CreateProductPayload, ProductItem } from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-create-product',
  imports: [RouterLink, ProductCreateForm],
  templateUrl: './create-product.html',
  styleUrl: './create-product.css',
})
export class CreateProduct implements OnInit {
  private readonly financesService = inject(FinancesService);
  private readonly router = inject(Router);

  readonly id = input<string | undefined>(undefined);
  readonly editingProduct = signal<ProductItem | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    const rawId = this.id();
    if (!rawId) return;

    const productKey = Number(rawId);
    if (!Number.isInteger(productKey) || productKey <= 0) {
      this.errorMessage.set('Identificador de producto inválido.');
      return;
    }

    this.isLoading.set(true);
    this.financesService
      .getProductById(productKey)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (product) => this.editingProduct.set(product),
        error: (err) => {
          this.errorMessage.set(
            err?.error?.message || 'No se pudo cargar el producto para edición.',
          );
        },
      });
  }

  onSave(payload: CreateProductPayload): void {
    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    const existing = this.editingProduct();
    const request$ = existing
      ? this.financesService.updateProduct(existing.productKey, payload)
      : this.financesService.createProduct(payload);

    request$.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: () => {
        void this.router.navigate(['/backoffice/finances/products']);
      },
      error: (err) => {
        this.errorMessage.set(
          err?.error?.message || 'Ocurrió un error al guardar el producto.',
        );
      },
    });
  }
}
