// The simulation clock and aircraft automation.
// Each tick: move every aircraft, run phase logic (approach, landing roll,
// taxi, take-off), then publish "sim.tick" so the runway, alert and
// sequencing modules can react. 1 tick = 1 simulated second; at 2x/4x/8x the
// tick simply runs more often in real time, so the physics stay identical.

import { AIRPORT, FIXES, FREQUENCIES, GLIDESLOPE_FT_PER_NM, RUNWAYS, STATION_NAMES, TAXIWAY_A_X } from '../../../shared/airport';
import type { Flight, Position, SimStatus } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { bearingDeg, clamp, distanceNm, headingDiff, normalizeDeg, trackOffsets } from '../core/geo';
import { newId, nowIso } from '../core/ids';
import type { FlightStore } from '../flights/flightStore';
import { computeSequence } from '../flights/sequencer';
import { minimumAltitudeAt } from '../alerts/msaw';
import { RunwayService } from '../runway/runwayService';
import { exitPoint } from '../runway/taxiRouting';
import { adjustAltitude, adjustSpeed, finishTrack, followPath, moveForward, turnToward } from './kinematics';

const ELEV = AIRPORT.elevationFt;
const MISSED_APPROACH_ALT = 4000;
const REMOVE_BEYOND_NM = 65;
const MIN_HOLD_SEC = 120; // one holding orbit before release

export interface EngineOptions {
  activeRunway: () => string; // e.g. "36"
}

export class SimulationEngine {
  status: SimStatus = { running: false, speed: 1, simTimeSec: 0, tick: 0, scenario: null, aiAssist: true };
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private bus: EventBus,
    private store: FlightStore,
    private opts: EngineOptions,
  ) {}

  // ---------- clock control ----------
  start() {
    this.status.running = true;
    this.schedule();
    this.publishStatus();
  }

  pause() {
    this.status.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.publishStatus();
  }

  setSpeed(speed: SimStatus['speed']) {
    this.status.speed = speed;
    if (this.status.running) this.schedule();
    this.publishStatus();
  }

  setAiAssist(on: boolean) {
    this.status.aiAssist = on;
    this.publishStatus();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.step(1), 1000 / this.status.speed);
  }

  publishStatus() {
    this.bus.emit('sim.status', { ...this.status });
  }

  // ---------- one simulated step ----------
  step(dt = 1) {
    this.status.tick += 1;
    this.status.simTimeSec += dt;
    const now = nowIso();
    const toRemove: string[] = [];

    for (const f of this.store.all()) {
      try {
        if (this.update(f, dt)) toRemove.push(f.id);
        finishTrack(f, now);
      } catch (err) {
        // NFR-03: a fault in one aircraft must not stop the others.
        console.error(`[sim] update failed for ${f.callsign}`, err);
      }
    }
    toRemove.forEach((id) => this.store.remove(id));

    if (this.status.tick % 5 === 0) this.runSequencer();

    this.bus.emit('sim.tick', { tick: this.status.tick, simTimeSec: this.status.simTimeSec, dt });
  }

  /** Returns true when the flight should be removed from the scope. */
  private update(f: Flight, dt: number): boolean {
    switch (f.kind) {
      case 'vehicle':
        if (f.path.length) followPath(f, dt, 25);
        else if (f.target.speedKt > 0) {
          f.track.groundSpeedKt = f.target.speedKt;
          moveForward(f, dt);
        }
        return false;
      case 'overflight':
        this.flyAirborne(f, dt);
        return distanceNm(f.track, { x: 0, y: 0 }) > REMOVE_BEYOND_NM;
      case 'arrival':
        return this.updateArrival(f, dt);
      case 'departure':
        return this.updateDeparture(f, dt);
    }
  }

  // ---------- generic airborne flight ----------
  private flyAirborne(f: Flight, dt: number) {
    if (f.state === 'Holding') {
      // Simple orbit: rate-one-half turn to the right.
      f.track.headingDeg = normalizeDeg(f.track.headingDeg + 1.5 * dt);
      adjustSpeed(f, Math.min(f.target.speedKt, 210), dt);
    } else {
      turnToward(f, f.target.headingDeg, dt);
      adjustSpeed(f, f.target.speedKt, dt);
    }
    adjustAltitude(f, f.target.altitudeFt, dt);
    moveForward(f, dt);
  }

  // ---------- arrivals ----------
  private updateArrival(f: Flight, dt: number): boolean {
    const end = this.runwayEnd(f.runway ?? this.opts.activeRunway());
    const off = trackOffsets(f.track, end.threshold, end.headingDeg);
    const distToThr = -off.along;

    switch (f.state) {
      case 'Inbound': {
        if (f.approachCleared) {
          this.steerToLocalizer(f, end, off);
          this.tryEstablish(f, end, off);
        } else {
          // Standard arrival: fly to the final approach fix.
          const fix = end.id === '36' ? FIXES.FINAL36 : FIXES.FINAL18;
          f.target.headingDeg = Math.round(bearingDeg(f.track, fix));
          const dFix = distanceNm(f.track, fix);
          // Descend toward 5,000 ft but never below the sector minimum + 300 ft.
          if (dFix < 25) {
            const ahead = { x: f.track.x + (fix.x - f.track.x) * 0.3, y: f.track.y + (fix.y - f.track.y) * 0.3 };
            const floor = Math.max(5000, minimumAltitudeAt(f.track) + 300, minimumAltitudeAt(ahead) + 300);
            f.target.altitudeFt = Math.min(f.target.altitudeFt, floor);
          }
          if (dFix < 15) f.target.speedKt = Math.min(f.target.speedKt, 210);
          // Nobody cleared the approach (AI assist off): enter the hold at the fix.
          if (dFix < 2 && !this.status.aiAssist) {
            f.holdingSinceSec = this.status.simTimeSec;
            this.store.setState(f, 'Holding', this.status.simTimeSec);
          }
        }
        this.flyAirborne(f, dt);
        return false;
      }
      case 'Vectored':
      case 'GoAround':
      case 'Holding': {
        if (f.state === 'GoAround' && f.track.altitudeFt >= MISSED_APPROACH_ALT - 100) {
          this.store.setState(f, 'Vectored', this.status.simTimeSec);
          this.changePosition(f, 'approach');
          // Lost-comms procedure: a 7600 aircraft flies the approach again on its own.
          if (f.squawk === '7600') f.approachCleared = true;
        }
        if (f.approachCleared && f.state !== 'GoAround') {
          this.steerToLocalizer(f, end, off);
          this.tryEstablish(f, end, off);
        }
        this.flyAirborne(f, dt);
        // An arrival that leaves radar coverage is dropped from the scope.
        return distanceNm(f.track, { x: 0, y: 0 }) > REMOVE_BEYOND_NM;
      }
      case 'Final': {
        // Lateral: stay on the localizer.
        f.target.headingDeg = normalizeDeg(end.headingDeg - clamp(off.cross * 25, -30, 30));
        // Vertical: never above the 3 degree glide path.
        const gp = ELEV + Math.max(0, distToThr) * GLIDESLOPE_FT_PER_NM;
        f.target.altitudeFt = Math.min(f.target.altitudeFt, gp);
        f.target.speedKt = distToThr > 6 ? 180 : distToThr > 3 ? 160 : 140;
        if (f.position === 'approach' && distToThr < 10) this.changePosition(f, 'tower');
        turnToward(f, f.target.headingDeg, dt);
        adjustSpeed(f, f.target.speedKt, dt);
        adjustAltitude(f, f.target.altitudeFt, dt, 0, 2500);
        moveForward(f, dt);

        if (!f.landingCleared && distToThr < 0.4) {
          this.goAround(f, 'no landing clearance');
        } else if (f.landingCleared && distToThr <= 0.05) {
          f.track.onGround = true;
          f.track.altitudeFt = ELEV;
          f.track.verticalSpeedFpm = 0;
          f.track.headingDeg = end.headingDeg % 360;
          this.store.setState(f, 'Landed', this.status.simTimeSec);
        }
        return false;
      }
      case 'Landed': {
        if (!f.path.length && f.track.groundSpeedKt > 30) {
          f.track.headingDeg = end.headingDeg % 360;
          adjustSpeed(f, 25, dt, 4);
          moveForward(f, dt);
          if (f.track.groundSpeedKt <= 30) {
            const exit = exitPoint(f.track.y, end.headingDeg);
            f.path = [{ x: 0, y: exit.y }, exit, { x: TAXIWAY_A_X, y: exit.y }];
            f.taxiRoute = [];
          }
        } else {
          followPath(f, dt, 30); // rapid exit
          if (!RunwayService.isOnRunway(f)) {
            this.store.setState(f, 'Vacated', this.status.simTimeSec);
            this.changePosition(f, 'ground');
          }
        }
        return false;
      }
      case 'Vacated':
        followPath(f, dt, 15); // then wait for a taxi clearance
        return false;
      case 'TaxiIn': {
        if (followPath(f, dt, 15)) this.store.setState(f, 'OnBlocks', this.status.simTimeSec);
        return false;
      }
      case 'OnBlocks':
        return this.status.simTimeSec - f.stateSince > 60;
      default:
        return false;
    }
  }

  private steerToLocalizer(f: Flight, end: ReturnType<SimulationEngine['runwayEnd']>, off: { along: number; cross: number }) {
    const roughlyAligned = Math.abs(headingDiff(f.track.headingDeg, end.headingDeg)) < 90;
    if (roughlyAligned && off.along < -1.5) {
      // Intercept: the further off the centreline, the bigger the cut (max 45 degrees).
      f.target.headingDeg = Math.round(normalizeDeg(end.headingDeg - clamp(off.cross * 15, -45, 45)));
    } else if (off.along > -8) {
      // Too close, past the threshold or pointing the wrong way: go out to the final approach fix.
      const fix = end.id === '36' ? FIXES.FINAL36 : FIXES.FINAL18;
      f.target.headingDeg = Math.round(bearingDeg(f.track, fix));
    } else {
      f.target.headingDeg = Math.round(normalizeDeg(end.headingDeg - clamp(off.cross * 15, -45, 45)));
    }
  }

  private tryEstablish(f: Flight, end: { headingDeg: number }, off: { along: number; cross: number }) {
    if (
      Math.abs(off.cross) < 0.3 &&
      off.along < -0.5 &&
      Math.abs(headingDiff(f.track.headingDeg, end.headingDeg)) < 20
    ) {
      if (f.state === 'Holding') f.holdingSinceSec = null;
      this.store.setState(f, 'Final', this.status.simTimeSec);
    }
  }

  goAround(f: Flight, reason: string) {
    const end = this.runwayEnd(f.runway ?? this.opts.activeRunway());
    f.landingCleared = false;
    f.approachCleared = false;
    f.target = { headingDeg: end.headingDeg % 360, altitudeFt: MISSED_APPROACH_ALT, speedKt: 200 };
    this.store.setState(f, 'GoAround', this.status.simTimeSec);
    this.bus.emit('radio.message', {
      id: newId('rad'),
      time: nowIso(),
      frequency: f.frequency,
      speaker: 'pilot',
      controllerId: null,
      callsign: f.callsign,
      text: `${f.callsign}, going around (${reason})`,
    });
  }

  // ---------- departures ----------
  private updateDeparture(f: Flight, dt: number): boolean {
    const end = this.runwayEnd(f.runway ?? this.opts.activeRunway());
    switch (f.state) {
      case 'Pushback':
        followPath(f, dt, 3);
        if (this.status.simTimeSec - f.stateSince >= 20) {
          f.path = [];
          this.store.setState(f, 'EngineStart', this.status.simTimeSec);
        }
        return false;
      case 'Taxi':
        if (followPath(f, dt, 15)) {
          f.holdingPoint = f.taxiRoute[f.taxiRoute.length - 1] ?? null;
          this.store.setState(f, 'HoldingPoint', this.status.simTimeSec);
          this.changePosition(f, 'tower');
        }
        return false;
      case 'HoldingPoint':
        if (f.lineupCleared) {
          if (!f.path.length) f.path = [{ x: 0, y: f.track.y }, { x: 0, y: end.threshold.y }];
          if (followPath(f, dt, 10)) {
            f.track.headingDeg = end.headingDeg % 360;
            this.store.setState(f, 'LinedUp', this.status.simTimeSec);
          }
        }
        return false;
      case 'LinedUp':
        if (f.takeoffCleared) this.store.setState(f, 'TakeOffRoll', this.status.simTimeSec);
        return false;
      case 'TakeOffRoll': {
        f.track.headingDeg = end.headingDeg % 360;
        if (f.track.onGround) {
          adjustSpeed(f, 170, dt, 3);
          moveForward(f, dt);
          if (f.track.groundSpeedKt >= 145) f.track.onGround = false; // rotate
        } else {
          f.target.altitudeFt = Math.max(f.target.altitudeFt, ELEV + 3000);
          adjustSpeed(f, 180, dt, 2);
          adjustAltitude(f, f.target.altitudeFt, dt, 2500);
          moveForward(f, dt);
          if (f.track.altitudeFt > ELEV + 400) {
            f.target.headingDeg = end.headingDeg % 360;
            f.target.speedKt = 250;
            this.store.setState(f, 'Airborne', this.status.simTimeSec);
          }
        }
        return false;
      }
      case 'Airborne':
      case 'HandedOff':
        this.flyAirborne(f, dt);
        if (f.state === 'Airborne' && f.position === 'tower' && f.track.altitudeFt > ELEV + 1500) {
          this.changePosition(f, 'approach');
        }
        return distanceNm(f.track, { x: 0, y: 0 }) > (f.state === 'HandedOff' ? 45 : REMOVE_BEYOND_NM);
      default:
        return false; // Boarding, Cleared, EngineStart wait for a clearance
    }
  }

  // ---------- arrival sequencing (FR-08) ----------
  private releasedAt = new Map<string, number>();

  private runSequencer() {
    const t = this.status.simTimeSec;
    const { entries, actions } = computeSequence(this.store.all(), this.opts.activeRunway());
    for (const e of entries) {
      const f = this.store.get(e.flightId);
      if (f) f.sequence = e.sequence;
    }
    for (const a of actions) {
      const f = this.store.get(a.flightId);
      if (!f) continue;
      if (a.action === 'hold' && f.state === 'Inbound') {
        if (t - (this.releasedAt.get(f.id) ?? -Infinity) < MIN_HOLD_SEC * 1.5) continue; // avoid flip-flopping
        f.holdingSinceSec = this.status.simTimeSec;
        this.store.setState(f, 'Holding', this.status.simTimeSec);
        this.say(f, `${f.callsign}, hold present position, right turns, expect further clearance (${a.reason})`, 'SEQUENCER');
      } else if (a.action === 'release' && f.state === 'Holding') {
        const held = t - (f.holdingSinceSec ?? t);
        if (held < MIN_HOLD_SEC && !f.emergency) continue;
        this.releasedAt.set(f.id, t);
        f.holdingSinceSec = null;
        this.store.setState(f, 'Inbound', this.status.simTimeSec);
        this.say(f, `${f.callsign}, leave the hold, proceed to final approach fix`, 'SEQUENCER');
      }
    }
  }

  // ---------- helpers ----------
  runwayEnd(id: string) {
    const clean = id.replace(/^RWY/i, '');
    for (const r of RUNWAYS) for (const e of r.ends) if (e.id === clean) return e;
    return RUNWAYS[0].ends[0];
  }

  /** Automatic frequency change, logged to the radio log (FR-25). */
  changePosition(f: Flight, to: Position) {
    if (f.position === to) return;
    const freq = FREQUENCIES[to];
    this.say(f, `${f.callsign}, contact ${STATION_NAMES[to]} ${freq}`, 'AUTO');
    f.position = to;
    f.frequency = freq;
    this.store.touch(f);
  }

  private say(f: Flight, text: string, controllerId: string) {
    this.bus.emit('radio.message', {
      id: newId('rad'),
      time: nowIso(),
      frequency: f.frequency,
      speaker: 'controller',
      controllerId,
      callsign: f.callsign,
      text,
    });
  }
}
