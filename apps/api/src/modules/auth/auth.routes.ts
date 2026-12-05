import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../lib/jwt';
import { authenticate, AuthedRequest } from '../../middleware/auth';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  name: z.string().min(1).max(120),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function issueTokens(user: { id: string; email: string; role: any; tokenVersion: number }) {
  const access = signAccessToken({ sub: user.id, email: user.email, role: user.role });
  const refresh = signRefreshToken({ sub: user.id, tv: user.tokenVersion });
  return { accessToken: access, refreshToken: refresh, tokenType: 'Bearer', expiresIn: 900 };
}

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid registration payload', parsed.error.flatten());
    const { email, password, name } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw errors.conflict('An account with this email already exists');

    const user = await prisma.user.create({
      data: { email, passwordHash: await hashPassword(password), name, role: 'VIEWER' },
    });
    res.status(201).json({ ok: true, data: issueTokens(user) });
  }),
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid login payload');
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    // Constant-ish response to avoid user enumeration.
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw errors.unauthorized('Invalid email or password');
    }
    res.json({ ok: true, data: issueTokens(user) });
  }),
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const token = z.string().min(1).parse(req.body?.refreshToken);
    let claims;
    try {
      claims = verifyRefreshToken(token);
    } catch {
      throw errors.unauthorized('Invalid refresh token');
    }
    const user = await prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user || user.tokenVersion !== claims.tv) {
      throw errors.unauthorized('Refresh token has been revoked');
    }
    res.json({ ok: true, data: issueTokens(user) });
  }),
);

authRouter.post(
  '/logout',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    // Bump token version → revokes all outstanding refresh tokens for the user.
    await prisma.user.update({ where: { id: req.user!.id }, data: { tokenVersion: { increment: 1 } } });
    res.json({ ok: true, data: { loggedOut: true } });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
    res.json({ ok: true, data: user });
  }),
);