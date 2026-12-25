import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ManageFinances } from './manage-finances';

describe('ManageFinances', () => {
  let component: ManageFinances;
  let fixture: ComponentFixture<ManageFinances>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManageFinances]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ManageFinances);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
