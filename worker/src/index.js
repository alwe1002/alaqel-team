// دخول المشرفين: يتحقق من كلمة المرور، ثم يمرّر النشر إلى GitHub دون كشف رمزه لأحد.
const REPO = 'alwe1002/alaqel-team', SITES = ['https://alaqelteam.com', 'https://www.alaqelteam.com'], DAYS = 60, MIN = 10;
const enc = new TextEncoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const mac = async (key, text) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
const same = async (a, b) => { const k = crypto.randomUUID(), [x, y] = await Promise.all([mac(k, a), mac(k, b)]); return x === y };
// لوحات مفاتيح الهاتف تضيف مسافات وعلامات خفية وأرقامًا عربية، فتُوحَّد في الإعداد وعند الدخول
const clean = t => String(t ?? '').normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[‐-―−]/g, '-').replace(/["'“”‘’`]/g, '');
const name = u => clean(u).trim().toLowerCase();
const users = env => new Map(clean(env.USERS).split(/[\s,،]+/).filter(x => x.indexOf(':') > 0).map(x => [name(x.slice(0, x.indexOf(':'))), x.slice(x.indexOf(':') + 1)]));
// تغيير كلمة مرور المشرف أو حذفه يُنهي جلساته فورًا
const sign = (env, u, pass, exp) => mac(env.GITHUB_TOKEN + '\n' + pass, u + '\n' + exp);

async function who(env, token) {
  const m = /^s\.([\w-]+)\.(\d+)\.([\w-]+)$/.exec(token);
  if (!m || +m[2] < Date.now()) return null;
  let u; try { u = new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))) } catch { return null }
  const pass = users(env).get(u);
  return pass && pass.length >= MIN && await same(await sign(env, u, pass, m[2]), m[3]) ? u : null;
}

// لا يُسمح إلا بما تحتاجه لوحة النشر
const GETS = /^\/(git\/ref\/heads\/main|git\/commits\/[0-9a-f]{40}|git\/trees\/[0-9a-f]{40}\?recursive=1|contents\/index\.html\?ref=[0-9a-f]{40})$/;
const FILE = /^(index\.html|images\/[\w-]+\.\w+|media\/[\w-]+\.mp4|n\/[\w-]+\.(html|jpg|ics))$/;
async function allowed(method, path, q) {
  if (method === 'GET') return GETS.test(path) ? { ok: 1 } : null;
  if (method === 'POST' && path === '/git/blobs') return { ok: 1, body: q.body };
  let b; try { b = await q.json() } catch { return null }
  const send = o => ({ ok: 1, body: JSON.stringify(o) });
  if (method === 'POST' && path === '/git/trees') return Array.isArray(b.tree) && typeof b.base_tree === 'string' && b.tree.every(f => FILE.test(f.path) && f.mode === '100644' && f.type === 'blob') ? send({ base_tree: b.base_tree, tree: b.tree }) : null;
  if (method === 'POST' && path === '/git/commits') return send({ message: String(b.message).slice(0, 500), tree: b.tree, parents: b.parents });
  if (method === 'PATCH' && path === '/git/refs/heads/main') return send({ sha: b.sha, force: false });
  return null;
}

export default {
  async fetch(q, env) {
    const url = new URL(q.url), origin = q.headers.get('Origin');
    const cors = SITES.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Accept, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PATCH', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
    const out = (o, status = 200) => Response.json(o, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/') return out({ service: 'alaqel-login', token: !!env.GITHUB_TOKEN, users: [...users(env).values()].filter(p => p.length >= MIN).length });
    if (!cors['Access-Control-Allow-Origin']) return out({ error: 'origin' }, 403);
    if (!env.GITHUB_TOKEN) return out({ error: 'setup' }, 424);

    if (url.pathname === '/login' && q.method === 'POST') {
      let b; try { b = await q.json() } catch { return out({ error: 'bad' }, 400) }
      const u = name(b.user).slice(0, 60), typed = clean(b.pass).replace(/\s/g, '').slice(0, 200), given = typed.toLowerCase().startsWith(u + ':') ? typed.slice(u.length + 1) : typed;
      for (const key of ['ip:' + q.headers.get('CF-Connecting-IP'), 'u:' + u]) if (!(await env.LIMIT.limit({ key })).success) return out({ error: 'slow' }, 429);
      const pass = users(env).get(u);
      if (!await same(given, pass ?? crypto.randomUUID())) return out({ error: 'login' }, 401);
      if (pass.length < MIN) return out({ error: 'short' }, 422);
      const exp = Date.now() + DAYS * 864e5;
      return out({ token: `s.${b64(enc.encode(u))}.${exp}.${await sign(env, u, pass, exp)}` });
    }

    if (url.pathname.startsWith('/gh/')) {
      if (!await who(env, (q.headers.get('Authorization') || '').replace(/^Bearer /, ''))) return out({ error: 'login' }, 401);
      const path = url.pathname.slice(3) + url.search, a = await allowed(q.method, path, q);
      if (!a) return out({ error: 'path' }, 400);
      const r = await fetch('https://api.github.com/repos/' + REPO + path, { method: q.method, body: a.body, headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: q.headers.get('Accept') || 'application/vnd.github+json', 'User-Agent': 'alaqel-login', 'Content-Type': 'application/json' } });
      if ([401, 403, 404].includes(r.status)) return out({ error: 'github' }, 424); // رمز GitHub منتهٍ أو بلا صلاحية
      return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' } });
    }
    return out({ error: 'path' }, 404);
  }
};
