import crypto from 'node:crypto';
import { seal, cookies, cookie } from './_session.js';

const sameSecret = (left, right) => {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export default async function handler(req, res) {
  const { action, code, state, error: oauthError } = req.query || {};
  const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret, APP_URL: appUrl } = process.env;
  const redirect = (location, cookiesToSet = []) => {
    if (cookiesToSet.length) res.setHeader('Set-Cookie', cookiesToSet);
    res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
    res.end();
  };

  try {
    if (action === 'logout') {
      if (req.method !== 'POST' || !appUrl || req.headers.origin !== appUrl) return res.status(403).json({ error: 'Origin ditolak.' });
      res.setHeader('Set-Cookie', cookie('s', '', 0));
      return res.status(200).json({ ok: true });
    }

    if (!clientId || !clientSecret || !appUrl) return res.status(500).json({ error: 'GitHub OAuth belum dikonfigurasi.' });
    if (action === 'login') {
      if (req.method !== 'GET') return res.status(405).end();
      const stateToken = crypto.randomBytes(24).toString('hex');
      const params = new URLSearchParams({
        client_id: clientId,
        state: stateToken,
        scope: 'repo',
        redirect_uri: `${appUrl}/api/auth`
      });
      return redirect(`https://github.com/login/oauth/authorize?${params}`, [cookie('st', stateToken, 600)]);
    }

    if (req.method !== 'GET') return res.status(405).end();
    if (oauthError) return redirect('/?github=cancelled', [cookie('st', '', 0)]);
    if (!code || !state || !sameSecret(state, cookies(req).st)) return res.status(400).send('State OAuth tidak valid. Kembali ke ZIP2REPO dan hubungkan lagi.');

    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'ZIP2REPO' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code })
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData.access_token) return res.status(401).send('Login GitHub gagal. Silakan coba lagi.');

    const allowlist = process.env.ALLOWED_LOGIN?.trim();
    if (allowlist) {
      const profileResponse = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'ZIP2REPO' }
      });
      const profile = await profileResponse.json().catch(() => ({}));
      if (!profileResponse.ok || profile.login?.toLowerCase() !== allowlist.toLowerCase()) {
        return res.status(403).send('Akun GitHub ini tidak diizinkan menggunakan ZIP2REPO.');
      }
    }

    const session = seal({ t: tokenData.access_token, exp: Date.now() + 8 * 60 * 60 * 1000 });
    return redirect('/', [cookie('s', session, 8 * 60 * 60), cookie('st', '', 0)]);
  } catch {
    return res.status(500).send('Autentikasi GitHub gagal. Periksa konfigurasi OAuth dan coba lagi.');
  }
}
