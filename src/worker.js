// 소원 저장 API. 화면 파일(public)은 Cloudflare가 직접 보내 준다.
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    const m = path.match(/^\/api\/sheep(?:\/(\d{1,3}))?$/);
    if (!m) return new Response('Not found', { status: 404 });
    const owner = req.headers.get('x-owner') || '';
    if (!/^[\w-]{16,64}$/.test(owner)) return json({ error: 'owner' }, 400);
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS sheep(id INTEGER PRIMARY KEY, owner TEXT NOT NULL UNIQUE, name TEXT NOT NULL, wish TEXT NOT NULL, clover INTEGER NOT NULL, born INTEGER NOT NULL)').run();
    if (req.method === 'GET' && !m[1]) {
      const { results } = await env.DB.prepare('SELECT * FROM sheep').all();
      return json(results.map(({ owner: o, ...r }) => ({ ...r, mine: o === owner })));
    }
    if (req.method === 'PUT' && m[1]) {
      const id = +m[1], b = await req.json().catch(() => null);
      const name = String(b?.name || '').trim().slice(0, 12), wish = String(b?.wish || '').trim().slice(0, 300);
      if (id > 199 || !name || !wish) return json({ error: 'input' }, 400);
      const clover = Math.max(0, Math.min(8, b.clover | 0));
      try {
        // 빈 양은 새로 입양, 이미 있는 양은 주인만 고칠 수 있다. owner는 UNIQUE라 한 사람에 한 마리.
        const r = await env.DB.prepare('INSERT INTO sheep VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET name=?3, wish=?4, clover=?5 WHERE sheep.owner=?2')
          .bind(id, owner, name, wish, clover, Date.now()).run();
        return r.meta.changes ? json({ ok: true }) : json({ error: 'taken' }, 409);
      } catch (e) {
        if (String(e).includes('UNIQUE')) return json({ error: 'one' }, 409);
        throw e;
      }
    }
    return new Response('Method not allowed', { status: 405 });
  }
};
