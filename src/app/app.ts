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
  introVisible = true;
  introLeaving = false;

  constructor(
    public language: LanguageService,
    title: Title,
    @Inject(DOCUMENT) private readonly document: Document
  ) {
    this.document.documentElement.classList.add('intro-active');
    this.document.body?.classList.add('intro-active');

    effect(() => {
      const currentLanguage = this.language.language;
      this.document.documentElement.lang = currentLanguage;
      this.document.documentElement.dir = currentLanguage === 'ar' ? 'rtl' : 'ltr';
      title.setTitle(currentLanguage === 'ar'
        ? 'عبدالله أيمن | مطور Full-Stack'
        : 'Abdallah Ayman | Full-Stack Developer');
    });
  }

  enterExperience(): void {
    if (this.introLeaving) return;
    this.introLeaving = true;
  }

  handleGatewayAnimationEnd(event: AnimationEvent): void {
    if (
      event.target !== event.currentTarget ||
      event.animationName !== 'gateway-exit'
    ) {
      return;
    }

    this.introVisible = false;
    this.document.documentElement.classList.remove('intro-active');
    this.document.body?.classList.remove('intro-active');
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
