
import { Component } from '@angular/core';
import { LanguageService } from '../../language.service';

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home {

  frontendFocus: 'code' | 'preview' = 'preview';

  setFrontendFocus(view: 'code' | 'preview'): void {
    this.frontendFocus = view;
  }

  constructor(
    public language: LanguageService
  ) {}

}
