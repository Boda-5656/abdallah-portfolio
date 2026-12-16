import { Component } from '@angular/core';
import { LanguageService } from '../../language.service';

@Component({
  selector: 'app-navbar',
  standalone: false,
  templateUrl: './navbar.html',
  styleUrl: './navbar.css'
})
export class Navbar {
  menuOpen = false;

  constructor(public language: LanguageService) {}

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  toggleLanguage(): void {
    this.language.toggle();
    this.closeMenu();
  }

  closeMenu(): void {
    this.menuOpen = false;
  }
}
