import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ProductCreateForm } from './product-create-form';

describe('ProductCreateForm', () => {
  let component: ProductCreateForm;
  let fixture: ComponentFixture<ProductCreateForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductCreateForm]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProductCreateForm);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
