// Express helpers: async wrapper, auth middleware, zod parsing, error handler.

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import type { Role } from '../../../shared/apiTypes';
import type { AuthService, AuthUser } from './auth';
import { AppError, badRequest, forbidden, unauthorized } from './errors';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/** Lets route handlers be async and still reach the error handler. */
export const ah =
  (fn: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

/** Every request must carry "Authorization: Bearer <token>". */
export function requireAuth(auth: AuthService): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
    try {
      req.user = auth.verify(token);
      // NFR-04 / prototype: read-only users get 403 on any write.
      if (req.user.role === 'ops_readonly' && req.method !== 'GET') {
        throw forbidden('Read-only account: commands are not allowed');
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Restrict a route to some roles. */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden(`Requires role: ${roles.join(' or ')}`));
    next();
  };

export function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest(r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
  }
  return r.data;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.code, message: err.message });
    return;
  }
  if (err instanceof SyntaxError && 'body' in (err as object)) {
    res.status(400).json({ error: 'BAD_JSON', message: 'Request body is not valid JSON' });
    return;
  }
  console.error('[http] unexpected error', err);
  res.status(500).json({ error: 'INTERNAL', message: 'Unexpected server error' });
}
