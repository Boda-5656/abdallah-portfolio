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
  private exitTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    public language: LanguageService,
    title: Title,
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(PLATFORM_ID) platformId: object
  ) {
    effect(() => {
      const currentLanguage = this.language.language;
      this.document.documentElement.lang = currentLanguage;
      this.document.documentElement.dir = currentLanguage === 'ar' ? 'rtl' : 'ltr';
      title.setTitle(currentLanguage === 'ar'
        ? 'عبدالله أيمن | مطور Full-Stack'
        : 'Abdallah Ayman | Full-Stack Developer');

      const description = this.document.querySelector('meta[name="description"]');
      description?.setAttribute('content', currentLanguage === 'ar'
        ? 'عبدالله أيمن، مطور Full-Stack يبني واجهات تفاعلية وأنظمة خلفية وتجارب رقمية متكاملة.'
        : 'Abdallah Ayman — Full-Stack Developer building interactive interfaces, backend systems, and complete digital experiences.');
    });

    // The loader is visual only. It never locks document scrolling.
    // Start its timer in the browser so SSR and hydration begin consistently.
    if (isPlatformBrowser(platformId)) {
      this.progressInterval = setInterval(() => {
        const nextProgress = Math.min(this.loadingProgress() + 1, 100);
        this.loadingProgress.set(nextProgress);

        if (nextProgress >= 100) {
          this.clearProgressInterval();
          this.introLeaving.set(true);

          // Fade the identity first, then let the two doors open fully.
          // Door animation: 460ms lead-in + 920ms movement.
          this.exitTimeout = setTimeout(() => {
            this.finishIntro();
          }, 1440);
        }
      }, 32);
    }
  }

  ngOnDestroy(): void {
    this.clearProgressInterval();

    if (this.exitTimeout !== null) {
      clearTimeout(this.exitTimeout);
      this.exitTimeout = null;
    }
  }

  private finishIntro(): void {
    this.introVisible.set(false);

    if (this.exitTimeout !== null) {
      clearTimeout(this.exitTimeout);
      this.exitTimeout = null;
    }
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
