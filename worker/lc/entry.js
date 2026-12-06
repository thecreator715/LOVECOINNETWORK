export default {
  async fetch(req, env) { const u = new URL(req.url); if (u.pathname === '/' || u.pathname === '/health') return new Response(JSON.stringify({ ok: true, service: 'lovecoin-payout' }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }); return (await globalThis.__LC.handle(req, env, u)) || new Response('not found', { status: 404 }); },
  async scheduled(e, env, ctx) { ctx.waitUntil(globalThis.__LC.autoRun(env)); },
};
