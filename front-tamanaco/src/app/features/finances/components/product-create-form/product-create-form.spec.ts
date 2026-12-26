import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductCreateForm } from './product-create-form';

describe('ProductCreateForm (SPEC-018)', () => {
  let component: ProductCreateForm;
  let fixture: ComponentFixture<ProductCreateForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductCreateForm],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductCreateForm);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create and emit valid payload', () => {
    expect(component).toBeTruthy();
    const emitted: unknown[] = [];
    component.submitProduct.subscribe((val) => emitted.push(val));

    component.form.patchValue({
      productDescription: 'Pelotas Babolat',
      productPrice: 12.5,
      productDate: '2026-12-25',
    });
    component.onSubmit();

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({
      productDescription: 'Pelotas Babolat',
      productPrice: 12.5,
    });
  });
});
