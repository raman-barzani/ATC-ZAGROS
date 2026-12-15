import { describe, expect, it } from 'vitest';
import { AuthService, checkPassword, hashPassword, signToken, verifyToken } from '../backend/src/core/auth';
import { AppError } from '../backend/src/core/errors';
import { base32Encode, totp, verifyTotp } from '../backend/src/core/totp';

describe('passwords and tokens', () => {
  it('hashes and checks passwords', () => {
    const h = hashPassword('correct horse');
    expect(h.startsWith('scrypt$')).toBe(true);
    expect(checkPassword('correct horse', h)).toBe(true);
    expect(checkPassword('wrong', h)).toBe(false);
  });

  it('signs and verifies a token, and rejects tampering', () => {
    const t = signToken({ id: 'APP1', username: 'approach', role: 'approach', name: 'A' }, 'secret');
    expect(verifyToken(t, 'secret').role).toBe('approach');
    expect(() => verifyToken(t, 'other-secret')).toThrow(AppError);
    const [h, , s] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'APP1', role: 'supervisor', exp: 9e9 })).toString('base64url');
    expect(() => verifyToken(`${h}.${forged}.${s}`, 'secret')).toThrow(AppError);
  });
});

describe('TOTP (RFC 6238)', () => {
  it('matches the RFC test vector', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    expect(totp(secret, 59_000)).toBe('287082');
    expect(verifyTotp(secret, '287082', 59_000)).toBe(true);
    expect(verifyTotp(secret, '000000', 59_000)).toBe(false);
  });
});

describe('AuthService', () => {
  it('logs in seeded users and requires MFA once enrolled', () => {
    const auth = new AuthService({ secret: 's', expiresIn: '1h', mfaRequired: false });
    auth.seed('zagros123');
    const { token, user } = auth.login('tower', 'zagros123');
    expect(user.role).toBe('tower');
    expect(auth.verify(token).id).toBe('TWR1');
    expect(() => auth.login('tower', 'nope')).toThrow(AppError);

    const { secret } = auth.enrolMfa('TWR1');
    expect(() => auth.login('tower', 'zagros123')).toThrow(/MFA/);
    expect(auth.login('tower', 'zagros123', totp(secret)).user.id).toBe('TWR1');
  });

  it('disabled accounts lose access immediately', () => {
    const auth = new AuthService({ secret: 's', expiresIn: '1h', mfaRequired: false });
    auth.seed('zagros123');
    const { token } = auth.login('ground', 'zagros123');
    auth.update('GND1', { active: false });
    expect(() => auth.verify(token)).toThrow(AppError);
  });
});
