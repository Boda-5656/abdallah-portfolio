import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly currentLanguage = signal<'ar' | 'en'>('en');

  get isArabic(): boolean {
    return this.currentLanguage() === 'ar';
  }

  get language(): 'ar' | 'en' {
    return this.currentLanguage();
  }

  t(english: string, arabic: string): string {
    return this.isArabic ? arabic : english;
  }

  toggle(): void {
    this.currentLanguage.update((language) => language === 'ar' ? 'en' : 'ar');
  }
}
