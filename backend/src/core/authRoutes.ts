import { Router } from 'express';
import { z } from 'zod';
import type { AuthService } from './auth';
import { ROLES } from './auth';
import { ah, parse, requireAuth, requireRole } from './http';

const LoginBody = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  otp: z.string().regex(/^\d{6}$/).optional(),
});

const RoleEnum = z.enum(ROLES as [string, ...string[]]);

const CreateUserBody = z.object({
  id: z.string().regex(/^[A-Z0-9]{2,10}$/, 'controller id like APP2'),
  username: z.string().min(3),
  displayName: z.string().min(1),
  role: RoleEnum,
  password: z.string().min(8),
});

const PatchUserBody = z.object({
  role: RoleEnum.optional(),
  active: z.boolean().optional(),
  displayName: z.string().optional(),
  password: z.string().min(8).optional(),
});

export function authRoutes(auth: AuthService): Router {
  const r = Router();

  // Public
  r.post('/auth/login', ah((req, res) => {
    const b = parse(LoginBody, req.body);
    res.json(auth.login(b.username, b.password, b.otp));
  }));

  // Logged in
  r.get('/auth/me', requireAuth(auth), (req, res) => res.json(req.user));
  r.post('/auth/mfa/enrol', requireAuth(auth), ah((req, res) => {
    res.json(auth.enrolMfa(req.user!.id));
  }));

  // Admin only: users and roles, no ops control (FR-15)
  r.get('/users', requireAuth(auth), requireRole('admin'), (_req, res) => res.json(auth.list()));
  r.post('/users', requireAuth(auth), requireRole('admin'), ah((req, res) => {
    const b = parse(CreateUserBody, req.body);
    const u = auth.create({ ...b, role: b.role as never });
    res.status(201).json({ id: u.id, username: u.username, role: u.role });
  }));
  r.patch('/users/:id', requireAuth(auth), requireRole('admin'), ah((req, res) => {
    const b = parse(PatchUserBody, req.body);
    const u = auth.update(req.params.id, { ...b, role: b.role as never });
    res.json({ id: u.id, username: u.username, role: u.role, active: u.active });
  }));
  r.post('/users/:id/mfa', requireAuth(auth), requireRole('admin'), ah((req, res) => {
    res.json(auth.enrolMfa(req.params.id));
  }));

  return r;
}
