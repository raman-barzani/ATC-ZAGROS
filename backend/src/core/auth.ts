// Users, password hashing (scrypt), MFA (TOTP) and signed tokens (HS256 JWT).
// FR-15 roles, NFR-04 security. Built on node:crypto only.

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Role } from '../../../shared/apiTypes';
import { badRequest, notFound, unauthorized } from './errors';
import { newTotpSecret, otpauthUrl, verifyTotp } from './totp';

export interface User {
  id: string; // controller id shown in logs, e.g. "APP1"
  username: string;
  displayName: string;
  role: Role;
  passwordHash: string;
  totpSecret: string | null;
  active: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
  name: string;
}

export const ROLES: Role[] = ['approach', 'tower', 'ground', 'supervisor', 'ops_readonly', 'instructor', 'admin'];

// ---------- passwords ----------
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function checkPassword(password: string, stored: string): boolean {
  const [, saltHex, hashHex] = stored.split('$');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(expected, actual);
}

// ---------- tokens ----------
const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

function parseDuration(s: string): number {
  const m = s.match(/^(\d+)([smhd])$/);
  if (!m) return 8 * 3600;
  return Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's' | 'm' | 'h' | 'd'];
}

export function signToken(user: AuthUser, secret: string, expiresIn = '8h'): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({ sub: user.id, username: user.username, role: user.role, name: user.name, iat: now, exp: now + parseDuration(expiresIn) }),
  );
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token: string | undefined, secret: string): AuthUser {
  if (!token) throw unauthorized();
  const [header, payload, sig] = token.split('.');
  if (!header || !payload || !sig) throw unauthorized('Malformed token');
  const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw unauthorized('Bad token signature');
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (typeof data.exp !== 'number' || data.exp < Date.now() / 1000) throw unauthorized('Token expired');
  return { id: data.sub, username: data.username, role: data.role, name: data.name };
}

// ---------- user store ----------
export class AuthService {
  private users = new Map<string, User>(); // by username

  constructor(
    private opts: { secret: string; expiresIn: string; mfaRequired: boolean },
  ) {}

  /** Development accounts, one per role. Change the password via SEED_PASSWORD. */
  seed(password: string) {
    const seed: Array<[string, string, string, Role]> = [
      ['APP1', 'approach', 'Approach Controller', 'approach'],
      ['TWR1', 'tower', 'Tower Controller', 'tower'],
      ['GND1', 'ground', 'Ground Controller', 'ground'],
      ['SUP1', 'supervisor', 'Shift Supervisor', 'supervisor'],
      ['OPS1', 'ops', 'Airport Ops (read-only)', 'ops_readonly'],
      ['INS1', 'instructor', 'Instructor', 'instructor'],
      ['ADM1', 'admin', 'System Admin', 'admin'],
    ];
    for (const [id, username, displayName, role] of seed) {
      if (!this.users.has(username)) this.create({ id, username, displayName, role, password });
    }
  }

  create(i: { id: string; username: string; displayName: string; role: Role; password: string }): User {
    if (!ROLES.includes(i.role)) throw badRequest(`Unknown role ${i.role}`);
    if (this.users.has(i.username)) throw badRequest(`User ${i.username} already exists`);
    if (i.password.length < 8) throw badRequest('Password must be at least 8 characters');
    const u: User = {
      id: i.id,
      username: i.username,
      displayName: i.displayName,
      role: i.role,
      passwordHash: hashPassword(i.password),
      totpSecret: null,
      active: true,
    };
    this.users.set(u.username, u);
    return u;
  }

  update(id: string, patch: Partial<Pick<User, 'role' | 'active' | 'displayName'>> & { password?: string }): User {
    const u = [...this.users.values()].find((x) => x.id === id);
    if (!u) throw notFound(`User ${id} not found`);
    if (patch.role) {
      if (!ROLES.includes(patch.role)) throw badRequest(`Unknown role ${patch.role}`);
      u.role = patch.role;
    }
    if (patch.active !== undefined) u.active = patch.active;
    if (patch.displayName) u.displayName = patch.displayName;
    if (patch.password) u.passwordHash = hashPassword(patch.password);
    return u;
  }

  list() {
    return [...this.users.values()].map(publicUser);
  }

  login(username: string, password: string, otp?: string): { token: string; user: AuthUser; mfaEnrolled: boolean } {
    const u = this.users.get(username);
    // Same message for unknown user and wrong password.
    if (!u || !u.active || !checkPassword(password, u.passwordHash)) throw unauthorized('Wrong username or password');
    if (u.totpSecret) {
      if (!otp || !verifyTotp(u.totpSecret, otp)) throw unauthorized('MFA code required or invalid');
    } else if (this.opts.mfaRequired && u.role !== 'admin') {
      // Admins can still log in without MFA so they can enrol other users.
      throw unauthorized('MFA is required: ask an admin to enrol you');
    }
    const user = toAuthUser(u);
    return { token: signToken(user, this.opts.secret, this.opts.expiresIn), user, mfaEnrolled: !!u.totpSecret };
  }

  verify(token: string | undefined): AuthUser {
    const claims = verifyToken(token, this.opts.secret);
    const u = [...this.users.values()].find((x) => x.id === claims.id);
    if (!u || !u.active) throw unauthorized('Account disabled');
    return toAuthUser(u); // role always read fresh from the store
  }

  /** Generate a TOTP secret for a user; they scan the otpauth URL into an authenticator app. */
  enrolMfa(id: string): { secret: string; otpauthUrl: string } {
    const u = [...this.users.values()].find((x) => x.id === id);
    if (!u) throw notFound(`User ${id} not found`);
    u.totpSecret = newTotpSecret();
    return { secret: u.totpSecret, otpauthUrl: otpauthUrl(u.totpSecret, u.username) };
  }
}

const toAuthUser = (u: User): AuthUser => ({ id: u.id, username: u.username, role: u.role, name: u.displayName });
const publicUser = (u: User) => ({ ...toAuthUser(u), active: u.active, mfaEnrolled: !!u.totpSecret });
