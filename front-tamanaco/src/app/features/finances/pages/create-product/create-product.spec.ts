import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { CreateProduct } from './create-product';

describe('CreateProduct (SPEC-018)', () => {
  let component: CreateProduct;
  let fixture: ComponentFixture<CreateProduct>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreateProduct],
      providers: [
        provideRouter([]),
        {
          provide: FinancesService,
          useValue: {
            getProductById: vi.fn().mockReturnValue(of({})),
            createProduct: vi.fn().mockReturnValue(of({})),
            updateProduct: vi.fn().mockReturnValue(of({})),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateProduct);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
