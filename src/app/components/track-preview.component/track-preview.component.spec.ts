import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TrackPreviewComponent } from './track-preview.component';

describe('TrackPreviewComponent', () => {
  let component: TrackPreviewComponent;
  let fixture: ComponentFixture<TrackPreviewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrackPreviewComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TrackPreviewComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
