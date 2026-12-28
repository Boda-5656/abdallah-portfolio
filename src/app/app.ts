import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Component,
  HostBinding,
  effect,
  Inject,
  OnDestroy,
  PLATFORM_ID,
  signal
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { LanguageService } from './language.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.css'
})
export class App implements OnDestroy {
  readonly introVisible = signal(true);
  readonly introLeaving = signal(false);
  readonly loadingProgress = signal(0);

  private progressInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    public language: LanguageService,
    title: Title,
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(PLATFORM_ID) platformId: object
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

    // Run the timed loader only in the browser. The server renders the same
    // initial loader state, so hydration starts from matching markup.
    if (isPlatformBrowser(platformId)) {
      this.progressInterval = setInterval(() => {
        const nextProgress = Math.min(this.loadingProgress() + 1, 100);
        this.loadingProgress.set(nextProgress);

        if (nextProgress >= 100) {
          this.clearProgressInterval();
          this.introLeaving.set(true);
        }
      }, 36);
    }
  }

  handleLoaderAnimationEnd(event: AnimationEvent): void {
    if (
      event.target !== event.currentTarget ||
      event.animationName !== 'loader-gateway-exit'
    ) {
      return;
    }

    this.introVisible.set(false);
    this.document.documentElement.classList.remove('intro-active');
    this.document.body?.classList.remove('intro-active');
  }

  ngOnDestroy(): void {
    this.clearProgressInterval();
    this.document.documentElement.classList.remove('intro-active');
    this.document.body?.classList.remove('intro-active');
  }

  private clearProgressInterval(): void {
    if (this.progressInterval !== null) {
      clearInterval(this.progressInterval);
      this.progressInterval = null;
    }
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
