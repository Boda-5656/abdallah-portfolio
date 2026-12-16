import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ContactUs } from './contact-us';

describe('ContactUs', () => {
  let component: ContactUs;
  let fixture: ComponentFixture<ContactUs>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ContactUs]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ContactUs);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show both phone numbers without a contact form or links', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('01203662380');
    expect(element.textContent).toContain('01035590218');
    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('a')).toBeNull();
  });
});
