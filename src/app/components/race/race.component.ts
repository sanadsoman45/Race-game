import { Component } from '@angular/core';
import { TrackPreviewComponent } from '../track-preview.component/track-preview.component';

@Component({
  imports: [TrackPreviewComponent],
  selector: 'app-race',
  styleUrl: './race.component.scss',
  templateUrl: './race.component.html',
})
export class Race {}
