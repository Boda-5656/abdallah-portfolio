import { NgModule, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { BrowserModule, provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing-module';
import { App } from './app';
import { Home } from './components/home/home';
import { Navbar } from './components/navbar/navbar';
import { About } from './components/about/about';
import { Footer } from './components/footer/footer';
import { Skills } from './components/skills/skills';
import { Projects } from './components/projects/projects';
import { ContactUs } from './components/contact-us/contact-us';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Certificates } from './components/certificates/certificates';


@NgModule({
  declarations: [
    App,
    Home,
    Navbar,
    About,
    Footer,
    Skills,
    Projects,
    ContactUs,
    Certificates
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    FormsModule,
    ReactiveFormsModule
  ],
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideClientHydration(withEventReplay())
  ],
  bootstrap: [App]
})
export class AppModule { }
