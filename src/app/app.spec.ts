import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { About } from './components/about/about';
import { ContactUs } from './components/contact-us/contact-us';
import { Certificates } from './components/certificates/certificates';
import { Footer } from './components/footer/footer';
import { Home } from './components/home/home';
import { Navbar } from './components/navbar/navbar';
import { Projects } from './components/projects/projects';
import { Skills } from './components/skills/skills';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [
        App,
        About,
        ContactUs,
        Certificates,
        Footer,
        Home,
        Navbar,
        Projects,
        Skills
      ],
      providers: [provideZonelessChangeDetection()]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render all portfolio sections on one page', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#hero h1')?.textContent).toContain('عبدالله');
    expect(compiled.querySelector('#about')).toBeTruthy();
    expect(compiled.querySelector('#skills')).toBeTruthy();
    expect(compiled.querySelectorAll('#certificates .certificate-card').length).toBe(4);
    expect(compiled.querySelectorAll('#projects .project-card').length).toBe(1);
    expect(compiled.querySelector('#contact')).toBeTruthy();
  });
});
