import { Component, effect, input, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import type { CreateProductPayload, ProductItem } from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-product-create-form',
  imports: [ReactiveFormsModule],
  templateUrl: './product-create-form.html',
  styleUrl: './product-create-form.css',
})
export class ProductCreateForm {
  readonly initialProduct = input<ProductItem | null>(null);
  readonly isSubmitting = input<boolean>(false);
  readonly showCancel = input<boolean>(false);
  readonly submitProduct = output<CreateProductPayload>();
  readonly cancelled = output<void>();

  readonly form = new FormGroup({
    productDescription: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S+/), Validators.maxLength(255)],
    }),
    productPrice: new FormControl<number>(0, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(0),
        Validators.pattern(/^\d+(\.\d{1,2})?$/),
      ],
    }),
    productObservation: new FormControl('', { nonNullable: true }),
    productDate: new FormControl(new Date().toISOString().slice(0, 10), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  constructor() {
    effect(() => {
      const product = this.initialProduct();
      if (product) {
        this.form.reset({
          productDescription: product.productDescription,
          productPrice: product.productPrice,
          productObservation: product.productObservation ?? '',
          productDate: product.productDate
            ? product.productDate.slice(0, 10)
            : new Date().toISOString().slice(0, 10),
        });
      } else {
        this.form.reset({
          productDescription: '',
          productPrice: 0,
          productObservation: '',
          productDate: new Date().toISOString().slice(0, 10),
        });
      }
    });
  }

  onSubmit(): void {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.submitProduct.emit({
      productDescription: raw.productDescription.trim(),
      productPrice: Number(raw.productPrice),
      productObservation: raw.productObservation.trim() || null,
      productDate: new Date(`${raw.productDate}T12:00:00Z`).toISOString(),
    });
  }

  onCancel(): void {
    this.cancelled.emit();
  }
}
