// Backup semanal: devolve links assinados (30 min) de todos os arquivos dos buckets PRIVADOS,
// só para quem traz uma senha de uso único que o fluxo do GitHub gravou (como hash) em
// public.backup_tokens usando o acesso ao banco. Sem senha válida → 403. Não altera arquivos.
// Sem bibliotecas externas: fala direto com a API REST e a de Storage do próprio projeto.
const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const H = {apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json'};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});

async function rpc(nome: string, args: Record<string, unknown> = {}) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${nome}`, {method: 'POST', headers: H, body: JSON.stringify(args)});
  if (!r.ok) throw new Error(`rpc ${nome}: ${r.status}`);
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({error: 'use POST'}, 405);
  let token = '';
  try { token = String((await req.json())?.token ?? ''); } catch { /* corpo inválido */ }
  if (token.length < 32) return json({error: 'senha inválida'}, 403);

  try {
    if ((await rpc('backup_consume_token', {p_token: token})) !== true) {
      return json({error: 'senha inválida ou vencida'}, 403);
    }
    const rows = (await rpc('backup_private_objects')) as {bucket_id: string; name: string}[];
    const porBucket = new Map<string, string[]>();
    for (const r of rows) {
      if (!porBucket.has(r.bucket_id)) porBucket.set(r.bucket_id, []);
      porBucket.get(r.bucket_id)!.push(r.name);
    }
    const arquivos: {bucket: string; name: string; url: string | null}[] = [];
    for (const [bucket, nomes] of porBucket) {
      for (let i = 0; i < nomes.length; i += 100) {
        const lote = nomes.slice(i, i + 100);
        const r = await fetch(`${URL_BASE}/storage/v1/object/sign/${encodeURIComponent(bucket)}`, {
          method: 'POST', headers: H, body: JSON.stringify({expiresIn: 1800, paths: lote}),
        });
        const data = r.ok ? ((await r.json()) as {path: string | null; signedURL: string | null}[]) : [];
        const porNome = new Map(data.map((d) => [d.path ?? '', d.signedURL]));
        for (const name of lote) {
          const s = porNome.get(name);
          arquivos.push({bucket, name, url: s ? `${URL_BASE}/storage/v1${s}` : null});
        }
      }
    }
    return json({arquivos});
  } catch (_e) {
    return json({error: 'falha interna'}, 500);
  }
});
