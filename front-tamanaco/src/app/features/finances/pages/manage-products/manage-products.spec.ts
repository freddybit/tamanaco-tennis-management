import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { ManageProducts } from './manage-products';
import type { ProductItem } from '../../../../shared/models/finance.model';

describe('ManageProducts modal workflow', () => {
  let component: ManageProducts;
  let fixture: ComponentFixture<ManageProducts>;
  let financesServiceMock: {
    getProducts: ReturnType<typeof vi.fn>;
    createProduct: ReturnType<typeof vi.fn>;
    updateProduct: ReturnType<typeof vi.fn>;
    deleteProduct: ReturnType<typeof vi.fn>;
  };

  const sampleProduct: ProductItem = {
    productKey: 1,
    productDescription: 'Alquiler de cancha',
    productObservation: 'Varía según sede',
    productDate: '2026-12-25T12:00:00Z',
    productPrice: 25,
  };

  beforeEach(async () => {
    financesServiceMock = {
      getProducts: vi.fn().mockReturnValue(of([sampleProduct])),
      createProduct: vi.fn().mockReturnValue(of({ ...sampleProduct, productKey: 2 })),
      updateProduct: vi.fn().mockReturnValue(of({ ...sampleProduct, productPrice: 30 })),
      deleteProduct: vi.fn().mockReturnValue(of({ message: 'Eliminado' })),
    };

    await TestBed.configureTestingModule({
      imports: [ManageProducts],
      providers: [
        provideRouter([]),
        { provide: FinancesService, useValue: financesServiceMock },
        {
          provide: AuthService,
          useValue: {
            hasPermission: (slug: string) =>
              ['payments:read', 'payments:create', 'payments:update', 'payments:delete'].includes(slug),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManageProducts);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('opens create modal in-place and saves a new product', () => {
    component.openCreateModal();
    fixture.detectChanges();
    expect(component.isModalOpen()).toBe(true);
    expect(component.editingProduct()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).toBeTruthy();

    component.onSaveProduct({
      productDescription: 'Pelotas Babolat',
      productPrice: 12.5,
      productObservation: null,
      productDate: '2026-12-25T12:00:00Z',
    });

    expect(financesServiceMock.createProduct).toHaveBeenCalledTimes(1);
    expect(component.isModalOpen()).toBe(false);
    expect(component.actionMessage()).toContain('Pelotas Babolat');
  });

  it('opens edit modal with selected product and updates it', () => {
    component.openEditModal(sampleProduct);
    fixture.detectChanges();
    expect(component.isModalOpen()).toBe(true);
    expect(component.editingProduct()?.productKey).toBe(1);

    component.onSaveProduct({
      productDescription: 'Alquiler de cancha',
      productPrice: 30,
      productObservation: 'Centro Ítalo',
      productDate: '2026-12-25T12:00:00Z',
    });

    expect(financesServiceMock.updateProduct).toHaveBeenCalledWith(1, expect.objectContaining({ productPrice: 30 }));
    expect(component.isModalOpen()).toBe(false);
    expect(component.actionMessage()).toContain('actualizado');
  });
});
