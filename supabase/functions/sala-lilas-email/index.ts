// Sala Lilás (Secretaria da Mulher): manda por e-mail os avisos de encaminhamento que estão "pendente".
// Chamada só pelo pg_cron (pms_sala_lilas_tick, cabeçalho x-cron-secret) e só quando sala_lilas_config.envio_auto
// está ligado. O e-mail leva o mínimo: protocolo, serviço solicitado e o link do sistema (que pede login).
// Nome, endereço e dados da violência NUNCA vão no e-mail (LGPD / sigilo da notificação compulsória).
import {createClient} from 'npm:@supabase/supabase-js@2';
import {SMTPClient} from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), {status, headers: {'Content-Type': 'application/json'}});
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
// deno-lint-ignore no-explicit-any
type Rec = Record<string, any>;

async function settings() {
  const {data} = await db.from('mail_settings').select('*').eq('id', 1).maybeSingle();
  const {data: pass} = await db.rpc('pms_smtp_password');
  if (!data?.smtp_user || !pass) return null;
  return {...data, pass: String(pass)} as Rec;
}

const dataBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', {timeZone: 'America/Recife'});

export function montarEmail(v: Rec, cfg: Rec, contato: string) {
  const site = String(cfg.site_url || 'https://camposwebpersonal.github.io/gestao-atividades/');
  const subject = `Encaminhamento da Sala Lilás · Secretaria da Mulher · Protocolo ${v.protocolo}`;
  const linhas = [
    `À equipe da ${v.secretaria_nome},`,
    '',
    `A Secretaria da Mulher de Sertânia (Sala Lilás) registrou um encaminhamento para a sua secretaria em ${dataBR(v.created_at)}.`,
    '',
    `Protocolo: ${v.protocolo}`,
    v.servico ? `Serviço solicitado: ${v.servico}` : '',
    '',
    'Por sigilo (LGPD e notificação compulsória), os dados da pessoa atendida não seguem por e-mail.',
    `Para os detalhes, entre em contato com: ${contato}, informando o protocolo.`,
    '',
    `Sistema de Gestão de Atividades (acesso com login): ${site}`,
    '',
    'Prefeitura Municipal de Sertânia · Secretaria da Mulher',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === ''));
  const text = linhas.join('\n');
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;margin:auto;color:#1f1235">
<div style="height:6px;background:linear-gradient(90deg,#a78bfa,#7c3aed,#f9a8d4);border-radius:4px"></div>
<h2 style="margin:20px 0 4px;color:#3b0764">Encaminhamento da Sala Lilás</h2>
<p style="margin:0 0 16px;color:#4c1d95;font-size:14px">Secretaria da Mulher · Prefeitura Municipal de Sertânia</p>
<p style="font-size:15px;line-height:1.55">À equipe da <b>${esc(v.secretaria_nome)}</b>,</p>
<p style="font-size:15px;line-height:1.55">A Secretaria da Mulher de Sertânia (Sala Lilás) registrou um encaminhamento para a sua secretaria em <b>${esc(dataBR(v.created_at))}</b>.</p>
<table style="font-size:15px;border-collapse:collapse;margin:8px 0 16px"><tr><td style="padding:4px 12px 4px 0;color:#4c1d95">Protocolo</td><td style="padding:4px 0"><b style="font-family:monospace">${esc(v.protocolo)}</b></td></tr>${v.servico ? `<tr><td style="padding:4px 12px 4px 0;color:#4c1d95">Serviço solicitado</td><td style="padding:4px 0"><b>${esc(v.servico)}</b></td></tr>` : ''}</table>
<p style="font-size:14px;line-height:1.5;background:#f5f3ff;border-radius:8px;padding:10px 12px;color:#3b0764">Por sigilo (LGPD e notificação compulsória), os dados da pessoa atendida não seguem por e-mail. Para os detalhes, entre em contato com: <b>${esc(contato)}</b>, informando o protocolo.</p>
<p style="font-size:14px"><a href="${esc(site)}" style="color:#6d28d9">Abrir o sistema de Gestão de Atividades</a> (acesso com login)</p>
<p style="font-size:12px;color:#5b5670;margin-top:22px">Prefeitura Municipal de Sertânia · Secretaria da Mulher</p></div>`;
  return {subject, text, html};
}

async function rodar() {
  const {data: c} = await db.from('sala_lilas_config').select('envio_auto,contato_retorno').eq('id', 1).maybeSingle();
  if (!c?.envio_auto) return {ok: true, enviados: 0, detail: 'envio automático desligado'};
  const {data: fila} = await db.from('sala_lilas_envios').select('*').eq('situacao', 'pendente').order('created_at').limit(20);
  if (!fila?.length) return {ok: true, enviados: 0};
  const cfg = await settings();
  if (!cfg) return {ok: false, detail: 'SMTP não configurado'};
  let enviados = 0;
  for (const v of fila as Rec[]) {
    // trava o registro (evita envio duplo se dois ticks rodarem juntos)
    const {data: trava} = await db.from('sala_lilas_envios').update({situacao: 'enviando', tentativas: (v.tentativas || 0) + 1, updated_at: new Date().toISOString()})
      .eq('id', v.id).eq('situacao', 'pendente').select('id');
    if (!trava?.length) continue;
    const para = (v.emails || []).map((e: string) => String(e).trim().toLowerCase()).filter((e: string) => EMAIL.test(e));
    if (!para.length) { await db.from('sala_lilas_envios').update({situacao: 'sem_email', updated_at: new Date().toISOString()}).eq('id', v.id); continue; }
    const m = montarEmail(v, cfg, c.contato_retorno || 'Secretaria da Mulher de Sertânia');
    const client = new SMTPClient({connection: {hostname: cfg.smtp_host, port: Number(cfg.smtp_port) || 465, tls: Number(cfg.smtp_port) !== 587, auth: {username: cfg.smtp_user, password: cfg.pass}}});
    try {
      await client.send({from: `${cfg.from_name} <${cfg.from_email || cfg.smtp_user}>`, to: para, subject: m.subject, content: m.text, html: m.html});
      await db.from('sala_lilas_envios').update({situacao: 'enviado', enviado_em: new Date().toISOString(), erro: null, updated_at: new Date().toISOString()}).eq('id', v.id);
      enviados++;
    } catch (e) {
      const volta = (v.tentativas || 0) + 1 < 3 ? 'pendente' : 'falhou';
      await db.from('sala_lilas_envios').update({situacao: volta, erro: String((e as Error)?.message || e).slice(0, 300), updated_at: new Date().toISOString()}).eq('id', v.id);
    } finally { try { await client.close(); } catch { /* */ } }
  }
  return {ok: true, enviados};
}

Deno.serve(async req => {
  const secret = req.headers.get('x-cron-secret');
  if (!secret) return json({error: 'não autorizado'}, 401);
  const {data: ok} = await db.rpc('pms_whatsapp_check_secret', {candidate: secret});
  if (!ok) return json({error: 'não autorizado'}, 401);
  try { return json(await rodar()); } catch (e) { return json({ok: false, detail: String((e as Error)?.message || e)}, 500); }
});
