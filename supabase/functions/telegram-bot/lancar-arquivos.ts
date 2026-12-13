// Arquivos que chegam na conversa de lançamento (fotos, imagens e PDFs) e o lugar comum de anexos do site:
// tabela anexos (um arquivo por espaço, sem repetir o mesmo conteúdo) + anexo_links (conta | item | subitem),
// bucket privado `anexos`, caminho <atividade_id>/<aaaa>/<mm>/<uuid>.<ext>. Ver /mnt/project-files/notas/anexos-api.md.
type Rec = Record<string, any>;
type Ctx = {db: any; tg: (m: string, p?: Rec) => Promise<Rec>; token: string};

export const MAX_BYTES = 10 * 1024 * 1024; // limite do bucket anexos
export type Pend = {file_id: string; t: number; caption: string; tipo: 'foto' | 'img' | 'pdf'; mime: string; nome: string; tam: number};
const MIMES: Record<string, string> = {'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'};

/** O arquivo da mensagem: foto, imagem enviada como arquivo ou PDF. */
export function arquivoDaMsg(msg: Rec): {f: Rec; tipo: Pend['tipo']; mime: string; nome: string; tam: number} | {erro: 'tipo' | 'grande'; nome: string} | null {
  if (Array.isArray(msg.photo) && msg.photo.length) {
    const f = msg.photo[msg.photo.length - 1];
    return {f, tipo: 'foto', mime: 'image/jpeg', nome: 'foto.jpg', tam: Number(f.file_size) || 0};
  }
  const d = msg.document; if (!d) return null;
  const nome = String(d.file_name || 'arquivo');
  let mime = String(d.mime_type || '').toLowerCase();
  if (!MIMES[mime] && /\.pdf$/i.test(nome)) mime = 'application/pdf';
  if (mime === 'image/jpg') mime = 'image/jpeg';
  if (!MIMES[mime]) return {erro: 'tipo', nome};
  if (Number(d.file_size) > MAX_BYTES) return {erro: 'grande', nome};
  return {f: d, tipo: mime === 'application/pdf' ? 'pdf' : 'img', mime, nome, tam: Number(d.file_size) || 0};
}

export async function baixar(ctx: Ctx, fileId: string): Promise<Uint8Array | null> {
  try {
    const info = await ctx.tg('getFile', {file_id: fileId});
    const path = info?.result?.file_path; if (!path) return null;
    const r = await fetch(`https://api.telegram.org/file/bot${ctx.token}/${path}`); if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    return b.length && b.length <= MAX_BYTES ? b : null;
  } catch (e) { console.error('baixar', e); return null; }
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

/** Guarda o arquivo no lugar comum de anexos (reaproveita o mesmo conteúdo já guardado no espaço) e liga aos lançamentos. */
export async function guardarAnexo(ctx: Ctx, atividadeId: string, arq: {bytes: Uint8Array; mime: string; nome: string}, links: {entidade: 'conta' | 'item' | 'subitem'; id: string; pagina?: number}[], autor: string): Promise<boolean> {
  try {
    const sha = hex(await crypto.subtle.digest('SHA-256', arq.bytes));
    const achar = async () => (await ctx.db.from('anexos').select('id').eq('atividade_id', atividadeId).eq('sha256', sha).maybeSingle()).data?.id as string | undefined;
    let anexoId = await achar();
    if (!anexoId) {
      const d = new Date(), ext = MIMES[arq.mime] || 'bin';
      const path = `${atividadeId}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
      const up = await ctx.db.storage.from('anexos').upload(path, arq.bytes, {contentType: arq.mime, upsert: false});
      if (up.error) { console.error('anexo upload', up.error); return false; }
      const nome = arq.nome && arq.nome !== 'foto.jpg' ? arq.nome : `foto-telegram-${d.toISOString().slice(0, 10)}.${ext}`;
      const ins = await ctx.db.from('anexos').insert({atividade_id: atividadeId, path, nome: nome.slice(0, 200), mime: arq.mime, tamanho: arq.bytes.length, sha256: sha, created_by_name: autor}).select('id').maybeSingle();
      if (ins.error) { // outro envio do mesmo arquivo chegou antes
        await ctx.db.storage.from('anexos').remove([path]).catch(() => {});
        anexoId = await achar(); if (!anexoId) { console.error('anexo insert', ins.error); return false; }
      } else anexoId = ins.data?.id;
    }
    if (!anexoId) return false;
    const {error} = await ctx.db.from('anexo_links').upsert(links.map(l => ({entidade: l.entidade, entidade_id: l.id, anexo_id: anexoId, created_by_name: autor, pagina: l.pagina ?? null})), {onConflict: 'entidade,entidade_id,anexo_id', ignoreDuplicates: true});
    if (error) { console.error('anexo link', error); return false; }
    return true;
  } catch (e) { console.error('guardarAnexo', e); return false; }
}

/** Texto de cada página de um PDF (faturas). Só carrega o leitor quando chega um PDF. Vazio se não deu para ler (PDF escaneado, por exemplo). */
export async function paginasPdf(bytes: Uint8Array): Promise<string[]> {
  try {
    const {extractText, getDocumentProxy} = await import('npm:unpdf@3.1.0');
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const {text} = await extractText(pdf, {mergePages: false});
    const pags = (Array.isArray(text) ? text : [text]).map(t => String(t || '').slice(0, 20000)).slice(0, 60);
    return pags.some(t => t.trim()) ? pags : [];
  } catch (e) { console.error('pdf texto', e); return []; }
}
/** Texto de um PDF inteiro (uma fatura). */
export async function textoPdf(bytes: Uint8Array): Promise<string> { return (await paginasPdf(bytes)).join('\n').slice(0, 20000); }
