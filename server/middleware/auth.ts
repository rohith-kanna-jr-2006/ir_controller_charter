import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// Shift windows used across the system (see CLAUDE.md domain rules)
export const SHIFT_WINDOWS = ['00-08', '08-16', '16-24'] as const;
export type ShiftWindow = (typeof SHIFT_WINDOWS)[number];

export interface AuthUser {
  userId: string;
  shift: ShiftWindow;
  role: 'controller' | 'admin';
}

export interface LoginPayload {
  userId: string;
  password: string;
  shift: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'ir-dev-secret-change-me';
const TOKEN_TTL_HOURS = 12; // max 2 shifts

// shortcut: in-memory dev user store (story 004 scope), upgrade to a User collection when real accounts land
const USERS: Array<{ userId: string; passwordHash: string; role: AuthUser['role'] }> = [
  { userId: 'ctrl.night', passwordHash: bcrypt.hashSync('night123', 10), role: 'controller' },
  { userId: 'ctrl.morning', passwordHash: bcrypt.hashSync('morning123', 10), role: 'controller' },
  { userId: 'admin', passwordHash: bcrypt.hashSync('admin123', 10), role: 'admin' },
];

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const issueToken = (user: AuthUser): string =>
  jwt.sign(user, JWT_SECRET, { expiresIn: `${TOKEN_TTL_HOURS}h` });

export const verifyToken = (token: string): AuthUser | null => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (typeof decoded === 'object' && decoded && 'userId' in decoded) {
      const d = decoded as unknown as { userId: string; shift: string; role: AuthUser['role'] };
      if ((SHIFT_WINDOWS as readonly string[]).includes(d.shift)) {
        return { userId: d.userId, shift: d.shift as ShiftWindow, role: d.role };
      }
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Express middleware: rejects with 401 unless a valid shift JWT is presented.
 */
export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header && header.startsWith('Bearer ') ? header.slice(7) : null;
  const user = token ? verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: 'Unauthorized: valid shift token required' });
    return;
  }
  req.user = user;
  next();
};

export const authenticateLogin = (payload: LoginPayload): AuthUser | null => {
  const { userId, password, shift } = payload;
  if (!(SHIFT_WINDOWS as readonly string[]).includes(shift)) return null;
  const user = USERS.find(u => u.userId === userId);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) return null;
  return { userId, shift: shift as ShiftWindow, role: user.role };
};
