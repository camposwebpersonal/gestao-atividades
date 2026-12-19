// Regras da caixa mulher@sertania.pe.gov.br (Ricardo, 19/12/2026): o que é caso da Secretaria da Mulher, de onde veio
// e de quem é a ficha. Funções puras (sem banco), testadas em tests/mulher-email-entrada.test.mjs.
// Nada aqui grava ou registra dado da vítima: só decide.

export type Email = {de?: string; assunto?: string; corpo?: string; anexos?: string[]};
export type Ficha = {id: string; description?: string | null; cpf?: string | null; auto?: boolean};

export const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9@.\s]/g, ' ').replace(/\s+/g, ' ').trim();
const so = (s: unknown) => String(s ?? '').replace(/\D/g, '');
const palavras = (s: unknown) => norm(s).replace(/[^A-Z0-9]+/g, ' ').trim();   // só letras e números (nome no meio de pontuação)

// origem pelo remetente, assunto e começo do texto; a ordem importa (a primeira que bate vence)
const ORIGENS: [string, RegExp, string][] = [
  ['TJPE', /TJPE\.JUS\.BR|TRIBUNAL DE JUSTICA|PODER JUDICIARIO|\bVARA\b|JUIZADO|CENTRAL DE CUSTODIA|MEDIDA[S]? PROTETIVA[S]? DE URGENCIA/, 'Medida protetiva'],
  ['Delegacia', /DELEGACIA|\bDEPOL\b|POLICIA CIVIL|PC\.PE\.GOV\.BR|\bDEAM\b|INFOPOL|BOLETIM DE OCORRENCIA|\bBOE\b|INQUERITO/, 'Boletim de ocorrência'],
  ['Ministério Público', /MPPE\.MP\.BR|MINISTERIO PUBLICO|PROMOTORIA|PROMOTOR[A]? DE JUSTICA/, 'Encaminhamento'],
  ['Hospital', /HOSPITAL|\bHMAGL\b|\bIMIP\b|\bUPA\b|MATERNIDADE|PRONTO SOCORRO/, 'Encaminhamento'],
  ['CREAS', /\bCREAS\b/, 'Encaminhamento'],
  ['CRAS', /\bCRAS\b/, 'Encaminhamento'],
  ['Disque Denúncia', /DISQUE DENUNCIA|LIGUE 180|DISQUE 100|CENTRAL DE ATENDIMENTO A MULHER|OUVIDORIA/, 'Encaminhamento'],
  ['Defensoria', /DEFENSORIA/, 'Encaminhamento'],
];
// remetentes oficiais que sempre contam (justiça, polícia, MP)
const SEMPRE = /@(TJPE\.JUS\.BR|MPPE\.MP\.BR|PC\.PE\.GOV\.BR|SDS\.PE\.GOV\.BR|DEFENSORIA\.PE\.DEF\.BR)\b/;
// assunto da violência contra a mulher
const TEMA = /VIOLENCIA|MARIA DA PENHA|MEDIDA[S]? PROTETIVA|\bMPU\b|ACOLHIMENTO|VITIMA|AGRESS|AMEACA|ESTUPRO|FEMINICIDIO|LESAO CORPORAL|ABRIGAMENTO|CASA ABRIGO|DESCUMPRIMENTO|ENCAMINHAMENTO|NOTIFICACAO COMPULSORIA|SINAN/;
// o que não é caso: propaganda, curso, convite, confirmação de recebimento
const FORA = /ACUSO RECEBIMENTO|CONFIRMO RECEBIMENTO|CONFIRMAMOS O RECEBIMENTO|RECEBIDO COM SUCESSO|NEWSLETTER|WEBINAR|INSCRICOES|INSCRICAO|CURSO|CAPACITACAO|CONVITE|PROMOCAO|DESCONTO|UNSUBSCRIBE|DESCADASTR/;
// criança/adolescente: a Secretaria não abre ficha sozinha (vai para o Conselho Tutelar); fica para a equipe ver
const CRIANCA = /CONSELHO TUTELAR|\bECA\b|CRIANCA|ADOLESCENTE|INFANT/;

export function classificar(e: Email) {
  const de = norm(e.de), assunto = norm(e.assunto), corpo = norm(String(e.corpo ?? '').slice(0, 6000));
  const tudo = `${de} ${assunto} ${corpo} ${norm((e.anexos || []).join(' '))}`;
  const achou = ORIGENS.find(([, re]) => re.test(`${de} ${assunto}`)) || ORIGENS.find(([, re]) => re.test(corpo.slice(0, 1500)));
  const origem = achou?.[0] || 'Outro órgão';
  const tipo = achou?.[2] || 'Encaminhamento';
  const oficial = SEMPRE.test(de);
  const tema = TEMA.test(tudo);
  if (/MULHER@SERTANIA\.PE\.GOV\.BR/.test(de)) return {relevante: false, origem, tipo, motivo: 'enviado pela própria caixa'};
  if (FORA.test(assunto) && !TEMA.test(assunto)) return {relevante: false, origem, tipo, motivo: 'aviso, curso, convite ou confirmação'};
  const relevante = oficial || (!!achou && tema);
  return {relevante, origem, tipo, crianca: CRIANCA.test(tudo), motivo: relevante ? (oficial ? 'remetente oficial' : 'órgão da rede + assunto de violência') : 'não parece caso da Secretaria'};
}

// CPFs que aparecem no texto (só os válidos pelo dígito verificador)
export function cpfsDoTexto(txt: string) {
  const out = new Set<string>();
  for (const m of String(txt || '').matchAll(/(?<!\d)(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})(?!\d)/g)) { const c = m.slice(1, 5).join(''); if (cpfValido(c)) out.add(c); }
  return [...out];
}
export function cpfValido(c: string) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +c[9] && dv(10) === +c[10];
}

// de quem é a ficha: CPF igual (válido) ou nome completo igual (3+ palavras) no texto; só quando dá UMA ficha
export function acharFicha(e: Email, fichas: Ficha[]) {
  const texto = `${e.assunto ?? ''}\n${e.corpo ?? ''}`, cpfs = new Set(cpfsDoTexto(texto));
  const reais = fichas.filter(f => !f.auto);
  const porCpf = reais.filter(f => { const c = so(f.cpf); return c.length === 11 && cpfValido(c) && cpfs.has(c); });
  if (porCpf.length === 1) return {id: porCpf[0].id, por: 'CPF'};
  if (porCpf.length > 1) return null;
  const t = ` ${palavras(texto)} `;
  const porNome = reais.filter(f => { const n = palavras(f.description); return n.split(' ').length >= 3 && n.length >= 12 && t.includes(` ${n} `); });
  return porNome.length === 1 ? {id: porNome[0].id, por: 'nome completo'} : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function quando(iso: string) {
  const d = new Date(iso); if (isNaN(+d)) return {data: '', curto: ''};
  const r = new Date(d.getTime() - 3 * 3600e3);   // America/Recife (UTC-3, sem horário de verão)
  return {data: `${r.getUTCFullYear()}-${pad(r.getUTCMonth() + 1)}-${pad(r.getUTCDate())}`, curto: `${pad(r.getUTCDate())}/${pad(r.getUTCMonth() + 1)} ${pad(r.getUTCHours())}:${pad(r.getUTCMinutes())}`};
}

// textos que vão para o site (ficha/ocorrência). O título da ficha nova não leva nome de ninguém.
export function textos(e: Email & {recebido_em: string; msg_id: string}, c: {origem: string; crianca?: boolean}, anexosOk: string[], anexosFora: string[]) {
  const q = quando(e.recebido_em);
  const assunto = String(e.assunto || '(sem assunto)').replace(/\s+/g, ' ').trim();
  const corpo = String(e.corpo || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  const relato = [
    `🚨 Chegou por e-mail em ${q.curto.replace(' ', ' às ')}, de ${String(e.de || '').trim() || 'remetente não informado'}.`,
    `Assunto: ${assunto}`,
    c.crianca ? '⚠️ O e-mail fala de criança ou adolescente: conferir se é caso da Secretaria ou do Conselho Tutelar.' : '',
    '',
    corpo.length > 5000 ? corpo.slice(0, 5000) + '\n[… texto cortado: o e-mail inteiro está no link abaixo]' : corpo,
    '',
    anexosOk.length ? `📎 Anexos: ${anexosOk.join(', ')}` : '',
    anexosFora.length ? `📎 Só no e-mail (formato ou tamanho que o cofre não guarda): ${anexosFora.join(', ')}` : '',
    `🔗 E-mail original: https://mail.google.com/mail/?authuser=mulher@sertania.pe.gov.br#all/${e.msg_id}`,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n').trim();
  return {
    data: q.data,
    titulo_ficha: `A CONFERIR · ${c.origem.toUpperCase()} · ${q.curto}`,
    titulo_ocorrencia: `🚨 E-mail urgente · ${c.origem} — ${assunto.slice(0, 90)}`,
    relato,
  };
}
