import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-finances-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './finances-nav.html',
  styleUrl: './finances-nav.css',
})
export class FinancesNav {}
