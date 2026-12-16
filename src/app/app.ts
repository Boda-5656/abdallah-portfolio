import { Component, HostBinding, effect, Inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { LanguageService } from './language.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.css'
})
export class App {
  constructor(
    public language: LanguageService,
    title: Title,
    @Inject(DOCUMENT) document: Document
  ) {
    effect(() => {
      const currentLanguage = this.language.language;
      document.documentElement.lang = currentLanguage;
      document.documentElement.dir = currentLanguage === 'ar' ? 'rtl' : 'ltr';
      title.setTitle(currentLanguage === 'ar'
        ? 'عبدالله أيمن | مطور واجهات أمامية'
        : 'Abdallah Ayman | Front-End Developer');
    });
  }

  @HostBinding('attr.dir')
  get direction(): string {
    return this.language.isArabic ? 'rtl' : 'ltr';
  }

  @HostBinding('attr.lang')
  get documentLanguage(): string {
    return this.language.language;
  }
}
