import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ThreeScene } from './three-scene';

describe('ThreeScene', () => {
  let component: ThreeScene;
  let fixture: ComponentFixture<ThreeScene>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ThreeScene]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ThreeScene);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
