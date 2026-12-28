
import { Component } from '@angular/core';
import { LanguageService } from '../../language.service';

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home {

  constructor(
    public language: LanguageService
  ) {}

}
