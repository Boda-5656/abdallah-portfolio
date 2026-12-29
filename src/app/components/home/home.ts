import { Component, HostListener } from '@angular/core';
import { LanguageService } from '../../language.service';

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home {
  frontendFocus: 'code' | 'preview' = 'preview';
  activeArchitectureLayer = 0;
  readonly architectureLayers = [
    { title: 'FRONT-END', titleAr: 'الواجهة الأمامية', detail: 'Renders the interface, handles user input and communicates with the API.', detailAr: 'تعرض الواجهة وتتلقى تفاعل المستخدم وتتواصل مع واجهة API.' },
    { title: 'REST API', titleAr: 'واجهة REST API', detail: 'Defines the HTTP endpoints and the contract between client and server.', detailAr: 'تحدد مسارات HTTP وطريقة تبادل البيانات بين العميل والخادم.' },
    { title: 'BACK-END', titleAr: 'الواجهة الخلفية', detail: 'Validates requests, applies business rules and coordinates application services.', detailAr: 'تتحقق من الطلبات وتطبق قواعد العمل وتنسق خدمات التطبيق.' },
    { title: 'DATABASE', titleAr: 'قاعدة البيانات', detail: 'Stores and retrieves structured application data when requested by the server.', detailAr: 'تخزن بيانات التطبيق المنظمة وتسترجعها عند طلب الخادم.' }
  ];
  selectArchitectureLayer(index: number): void { if (index >= 0 && index < this.architectureLayers.length) this.activeArchitectureLayer = index; }
  get activeArchitecture() { return this.architectureLayers[this.activeArchitectureLayer]; }

  readonly certificates = [
    {
      id: 'csharp',
      title: 'C#',
      category: 'PROGRAMMING LANGUAGE',
      categoryAr: 'لغة برمجة',
      icon: 'bi bi-code-slash',
      src: 'assets/certificate-BT-DA-CS-AS-AN-4-045.png',
      alt: 'C Sharp course completion certificate',
      altAr: 'شهادة إتمام دورة C Sharp'
    },
    {
      id: 'aspnet-api',
      title: 'ASP.NET Core API',
      category: 'BACK-END / API DEVELOPMENT',
      categoryAr: 'تطوير الأنظمة الخلفية وواجهات API',
      icon: 'bi bi-diagram-3',
      src: 'assets/certificate-BT-DA-CS-AS-AN-4-045%20(1).png',
      alt: 'ASP.NET Core API course completion certificate',
      altAr: 'شهادة إتمام دورة ASP.NET Core API'
    },
    {
      id: 'angular',
      title: 'Angular',
      category: 'FRONT-END FRAMEWORK',
      categoryAr: 'إطار عمل للواجهات الأمامية',
      icon: 'bi bi-window',
      src: 'assets/certificate-BT-DA-CS-AS-AN-4-045%20(2).png',
      alt: 'Angular project completion certificate',
      altAr: 'شهادة إتمام مشروع Angular'
    },
    {
      id: 'database',
      title: 'Database',
      category: 'DATA MANAGEMENT',
      categoryAr: 'إدارة البيانات',
      icon: 'bi bi-database',
      src: 'assets/certificate-BT-DA-CS-AS-AN-4-045%20(3).png',
      alt: 'Database course completion certificate',
      altAr: 'شهادة إتمام دورة قواعد البيانات'
    }
  ];

  activeCertificateIndex = 0;
  certificateLightboxOpen = false;
  emailCopied = false;

  get activeCertificate() {
    return this.certificates[this.activeCertificateIndex] ?? this.certificates[0];
  }

  selectCertificate(index: number): void {
    if (index >= 0 && index < this.certificates.length) {
      this.activeCertificateIndex = index;
    }
  }

  openCertificateLightbox(): void {
    this.certificateLightboxOpen = true;
  }

  closeCertificateLightbox(): void {
    this.certificateLightboxOpen = false;
  }

  showNextCertificate(): void {
    this.activeCertificateIndex = (this.activeCertificateIndex + 1) % this.certificates.length;
  }

  showPreviousCertificate(): void {
    this.activeCertificateIndex = (this.activeCertificateIndex - 1 + this.certificates.length) % this.certificates.length;
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (this.certificateLightboxOpen) this.closeCertificateLightbox();
  }

  @HostListener('document:keydown', ['$event'])
  onLightboxArrowKeys(event: KeyboardEvent): void {
    if (!this.certificateLightboxOpen) return;
    if (event.key === 'ArrowRight') this.showNextCertificate();
    if (event.key === 'ArrowLeft') this.showPreviousCertificate();
  }

  copyEmail(): void {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText('Abdallahaiman2010@gmail.com')
      .then(() => this.emailCopied = true)
      .catch(() => this.emailCopied = false);
  }

  setFrontendFocus(view: 'code' | 'preview'): void {
    this.frontendFocus = view;
  }

  constructor(public language: LanguageService) {}
}
