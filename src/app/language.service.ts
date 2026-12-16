import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly currentLanguage = signal<'ar' | 'en'>('ar');

  get isArabic(): boolean {
    return this.currentLanguage() === 'ar';
  }

  get language(): 'ar' | 'en' {
    return this.currentLanguage();
  }

  toggle(): void {
    this.currentLanguage.update((language) => language === 'ar' ? 'en' : 'ar');
  }
}
