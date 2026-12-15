// Wind and thunderstorm (CB) cells. Cells drift with time (FR-12).

import type { WeatherCell, Wind } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { normalizeDeg } from '../core/geo';
import { newId } from '../core/ids';

const DEG = Math.PI / 180;

export class WeatherService {
  wind: Wind = { directionDeg: 340, speedKt: 8 };
  cells: WeatherCell[] = [];

  constructor(private bus: EventBus) {
    bus.on('sim.tick', ({ dt }) => this.drift(dt));
  }

  setWind(w: Wind) {
    this.wind = { ...w, directionDeg: normalizeDeg(w.directionDeg) };
    this.publish();
  }

  addCell(c: Omit<WeatherCell, 'id'>): WeatherCell {
    const cell = { ...c, id: newId('cb') };
    this.cells.push(cell);
    this.publish();
    return cell;
  }

  clearCells() {
    this.cells = [];
    this.publish();
  }

  private drift(dt: number) {
    for (const c of this.cells) {
      c.x += ((c.driftKt * Math.sin(c.driftDeg * DEG)) / 3600) * dt;
      c.y += ((c.driftKt * Math.cos(c.driftDeg * DEG)) / 3600) * dt;
    }
  }

  private publish() {
    this.bus.emit('weather.changed', { cells: this.cells, wind: this.wind });
  }
}
