import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FinancesPlayerTable } from './finances-player-table';

describe('FinancesPlayerTable', () => {
  let component: FinancesPlayerTable;
  let fixture: ComponentFixture<FinancesPlayerTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FinancesPlayerTable]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FinancesPlayerTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
