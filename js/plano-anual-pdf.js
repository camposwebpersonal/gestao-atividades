// PDF do "Plano anual" (mesmo timbre e desenho dos relatórios do site; o bot do Telegram, o PEPE, usa este mesmo código).
// Folha deitada, faixa fina com o brasão, cabeçalho compacto com o anel de progresso e uma tabela por seção do plano.
// Recebe os dados prontos (já filtrados pelo acesso de quem pediu): nada é buscado aqui dentro.
import {drawCompactHeader, drawSituacao, pdfSafe, safePdf} from './pdf-records.js?v=71d7bd18';
import {tabelaCompacta} from './pdf-tabela.js?v=a899e466';

export const STATUS_PLANO = {
  planejamento: {rotulo: 'Em planejamento', tom: 'pending'},
  execucao: {rotulo: 'Em execução', tom: 'doing'},
  executado: {rotulo: 'Executado', tom: 'done'},
};
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataBr = v => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}); };
const arquivo = nome => String(nome || 'PLANO-ANUAL').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();

/** Contagem por situação de uma lista de itens. */
export function resumoPlano(itens) {
  const r = {total: itens.length, planejamento: 0, execucao: 0, executado: 0};
  itens.forEach(i => { r[i.status in STATUS_PLANO ? i.status : 'planejamento']++; });
  r.pct = r.total ? Math.round(r.executado * 1000 / r.total) / 10 : 0;
  return r;
}

/**
 * planos: [{id, ano, titulo, lema, vigencia, coordenacao, secretaria_id}]
 * itens: [{plano_id, secao, codigo, titulo, mes, periodo, descricao, meta, parceiras, status, status_em, status_por_nome, observacao, ordem}]
 * secretariaNome: id -> nome · opts: {completo: bool (texto inteiro de cada item), filtro: 'descrição do filtro', responsaveis: plano_id -> [nomes]}
 */
export async function gerarPlanoAnualPdf(planos, itens, secretariaNome = () => '', opts = {}) {
  const toast = window.toast || (() => {});
  if (!window.jspdf?.jsPDF) { toast('O gerador de PDF ainda não carregou. Recarregue a página.', 'error'); return; }
  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  safePdf(doc);
  const W = 297, H = 210, mx = 10, cw = W - mx * 2, footer = 8, band = 9, topo = band + 3.5, fundo = H - footer - 3;
  const ano = planos[0]?.ano || 2027;
  const emitido = new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
  const logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120).catch(() => null);
  const fonte = (s, b = false, c = [27, 45, 61]) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(s); doc.setTextColor(...c); };
  const faixa = () => {
    doc.setFillColor(247, 251, 249); doc.rect(0, 0, W, band, 'F');
    doc.setFillColor(34, 150, 90); doc.rect(0, band - 0.6, W * 0.5, 0.6, 'F'); doc.setFillColor(16, 140, 150); doc.rect(W * 0.5, band - 0.6, W * 0.5, 0.6, 'F');
    let lx = mx;
    if (logo) { const h = 6.4, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'plano-logo', 'FAST'); lx += w + 2.5; }
    fonte(7.4, true, [11, 37, 64]); doc.text(pdfSafe(`PREFEITURA MUNICIPAL DE SERTÂNIA  ·  PLANO ANUAL ${ano}`), lx, 5.6);
    fonte(6.8, false, [84, 100, 116]); doc.text('Emitido em ' + emitido, W - mx, 5.6, {align: 'right'});
  };
  faixa();
  let y = topo;
  const vazio = t => { fonte(8, false, [90, 104, 118]); doc.setFillColor(248, 250, 252); doc.roundedRect(mx, y, cw, 7, 1.4, 1.4, 'F'); doc.text(pdfSafe(t), mx + 4, y + 4.7); y += 9.5; };

  const visiveis = planos.filter(p => itens.some(i => i.plano_id === p.id));
  if (!visiveis.length) vazio('Nenhum item do plano anual para os filtros escolhidos.');
  visiveis.forEach((p, n) => {
    if (n) { doc.addPage(); faixa(); y = topo; }
    const meus = itens.filter(i => i.plano_id === p.id).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    const r = resumoPlano(meus), sec = secretariaNome(p.secretaria_id) || 'Secretaria';
    y = drawCompactHeader(doc, mx, y, cw, `${String(p.titulo || 'Plano anual').toUpperCase()} · ${sec.toUpperCase()}`, [
      {value: r.total, label: r.total === 1 ? 'item' : 'itens', color: [8, 81, 71]},
      {value: r.executado, label: r.executado === 1 ? 'executado' : 'executados', color: [15, 95, 50]},
      {value: r.execucao, label: 'em execução', color: [12, 74, 128]},
      {value: r.planejamento, label: 'em planejamento', color: [122, 72, 0]},
    ], r.pct) - 0.6;
    const sub = [p.lema && `"${p.lema}"`, p.vigencia && 'Vigência: ' + p.vigencia, p.coordenacao && 'Coordenação: ' + p.coordenacao, opts.responsaveis?.[p.id]?.length && 'Quem marca a situação: ' + opts.responsaveis[p.id].join(', '), opts.filtro && 'Filtro: ' + opts.filtro].filter(Boolean).join('  ·  ');
    if (sub) { fonte(7.4, false, [90, 105, 120]); const l = doc.splitTextToSize(pdfSafe(sub), cw); doc.text(l, mx, y + 2.4); y += l.length * 3.2 + 1.6; }
    const frase = !r.total ? 'Nenhum item neste filtro.' : r.executado === r.total ? 'Todos os itens deste recorte estão executados.'
      : `${r.executado} de ${r.total} ${r.total === 1 ? 'item executado' : 'itens executados'}, ${r.execucao} em execução e ${r.planejamento} em planejamento.`;
    y = drawSituacao(doc, mx, y, cw, frase, r.total && r.executado === r.total ? 'done' : r.execucao ? 'focus' : 'calm');

    const secoes = [];
    meus.forEach(i => { let s = secoes.find(x => x.nome === i.secao); if (!s) secoes.push(s = {nome: i.secao || 'Itens', itens: []}); s.itens.push(i); });
    secoes.forEach(s => {
      const rs = resumoPlano(s.itens);
      const cols = [
        {h: 'Nº', keep: true}, {h: 'Item', bold: true}, {h: 'Quando'}, {h: 'Situação', pill: true, keep: true},
        ...(opts.completo ? [{h: 'O que será feito', maxLinhas: 14}] : []),
        {h: 'Meta'}, {h: 'Parceiras'}, {h: 'Última mudança'},
      ];
      const rows = s.itens.map(i => {
        const st = STATUS_PLANO[i.status] || STATUS_PLANO.planejamento;
        const quando = i.periodo || (i.mes ? MESES[i.mes - 1] : '');
        const mud = i.status_em && i.status_por_nome ? `${i.status_por_nome} · ${dataBr(i.status_em)}${i.observacao ? ' · ' + i.observacao : ''}` : (i.observacao || '');
        return {tom: st.tom, cells: [i.codigo || '', i.titulo || '', quando, st.rotulo, ...(opts.completo ? [i.descricao || ''] : []), i.meta || '', (i.parceiras || []).join(', '), mud]};
      });
      y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `${s.nome} (${s.itens.length})`, tom: rs.executado === rs.total ? 'done' : 'pend', cols, rows, novaFolha: faixa}) + 3;
    });
  });
  window.pdfRodape?.todas(doc, {h: footer, cor: [8, 51, 68], secretaria: visiveis.length === 1 ? secretariaNome(visiveis[0].secretaria_id) : ''});
  const nomes = visiveis.length === 1 ? secretariaNome(visiveis[0].secretaria_id) : 'secretarias';
  doc.save(arquivo(`PLANO-ANUAL-${ano}-${nomes}`) + '-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('Relatório do plano anual gerado!', 'success');
}
