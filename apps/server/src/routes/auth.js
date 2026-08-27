import { randomUUID } from 'node:crypto';
import { badRequest, notFound } from '../http.js';

export function authRoutes(router, { db }) {
  router.add('POST', '/api/login', { auth: 'none' }, async ({ body, now }) => {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email) throw badRequest('Please enter an email address.');
    const user = await db.get('SELECT id, role FROM users WHERE lower(email) = ?', [email]);
    if (!user) throw notFound('No account uses that email address.');
    const token = randomUUID();
    await db.run('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)', [token, user.id, now.toISOString()]);
    return { token, role: user.role, memberId: user.id };
  });
}
