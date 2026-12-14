/* Região de cada local do Controle de Contas: área urbana (sede), distrito/povoado, zona rural,
   vários locais do município ou fora do município. Pedido do Ricardo (14/12/2026): os locais
   separados por distrito, com a cidade bem identificada, e dentro de cada um por secretaria.
   O campo "Região" do cadastro do local manda; sem ele, a região sai do nome, do endereço e do
   campo "Distrito / Povoado / Sitio / Vila". Funciona no site e no Node (testes e bot). */
(function (root) {
  'use strict';
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

  // distritos e povoados de Sertânia (nome bonito; chaves sem acento)
  const DISTRITOS = [
    ['ALBUQUERQUE NE', 'Albuquerque Né'], ['HENRIQUE DIAS', 'Henrique Dias'], ['MODERNA', 'Moderna'],
    ['PERNAMBUQUINHO', 'Pernambuquinho'], ['RIO DA BARRA', 'Rio da Barra'], ['VARZEA VELHA', 'Várzea Velha'],
    ['CAROALINA', 'Caroalina'], ['ALGODOES', 'Algodões'], ['CRUZEIRO DO NORDESTE', 'Cruzeiro do Nordeste']
  ];
  // sítios que ficam perto de um distrito (do próprio cadastro: "RIACHO DOS PORCOS (ALBUQUERQUE NÉ)", "PITOMBEIRA (VÁRZEA VELHA)")
  const SITIO_DO_DISTRITO = [['RIACHO DOS PORCOS', 'ALBUQUERQUE NE'], ['PITOMBEIRA', 'VARZEA VELHA']];
  // bairros e pontos da cidade
  const BAIRROS = ['CENTRO', 'COHAB', 'MARIO MELO', 'NOVA SERTANIA', 'ALTO DO RIO BRANCO', 'JARDIM COCANE', 'CERAMICA',
    'FERRO NOVO', 'FERRO VELHO', '13 DE MAIO', 'TREZE DE MAIO', 'PRESIDENTE VARGAS', 'CENTRO SOCIAL URBANO', 'SEDE',
    'RUA DA ESTACAO', 'JOSE DE ALENCAR', 'TRAVESSA JOSE HONORIO', 'RUA MOXOTO', 'IMACULADA CONCEICAO', 'AGAMENON MAGALHAES',
    'ENTRADA DA CIDADE', 'DE SERTANIA'];
  // contas que juntam vários locais do município (iluminação, praças, poços…)
  const VARIOS = /^(OUTROS|ESCOLAS DO MUNICIPIO|POCOS DO MUNICIPIO|ILUMINACAO PUBLICA|PRACAS PUBLICAS|DEMAIS PREDIOS PUBLICOS|CEMITERIOS PUBLICOS|QUADRAS POLIESPORTIVAS|SEMAFOROS PUBLICOS|UNIDADES BASICAS DE SAUDE|ACORDO PARCELAMENTO CELPE|ACOUGUES PUBLICOS MUNICIPAIS|RODOVIA BR 110|SAUDE)$/;
  const RURAL = /^(SITIO|FAZENDA|ASSENTAMENTO)\b|\bSITIO\b|\bFAZENDA\b|\bCAROA\b|PAU D ARCO/;
  // escolas e prédios da cidade sem endereço no cadastro (prédios conhecidos da sede)
  const URBANO_PELO_TIPO = /^(SECRETARIA|PREFEITURA|ADMINISTRACAO|AGRICULTURA|INFRAESTRUTURA|ESPORTE|SEGURANCA|ALMOXARIFADO|ARQUIVO|CAPS|SAMU|HOSPITAL|CAF|CEO|CENTRO DE|CENTRAL DE|CONSELHO|NUCLEO|CASA DA JUVENTUDE|CASA AMARELA|CASA DE ACOLHIMENTO|BIBLIOTECA|CRECHE|DEPOSITO|SALA AZUL|PREDIO ALUGADO|NEMIP|UFPE|CINE|GINASIO|MATADOURO|PARQUE DE EXPOSICAO|PRACA DE EVENTOS|PRACA DE LAZER|AGENCIA DOS CORREIOS SEDE|CEMITERIO MUNICIPAL DE SERTANIA|BAIRRO|RUA|AV|POCO ARTESIANO I|POCO DE ABASTECIMENTO|SEMAFORO|COZINHA)/;

  const R = {
    urbana: {chave: 'urbana', nome: 'Sertânia — área urbana (sede)', curto: 'Área urbana', ico: '🏙️', ordem: 0},
    rural: {chave: 'rural', nome: 'Zona rural (sítios e fazendas)', curto: 'Zona rural', ico: '🌵', ordem: 2},
    varios: {chave: 'varios', nome: 'Vários locais do município', curto: 'Vários locais', ico: '🗺️', ordem: 3},
    fora: {chave: 'fora', nome: 'Fora do município', curto: 'Fora do município', ico: '🚌', ordem: 4},
    sem: {chave: 'sem', nome: 'Local sem região no cadastro', curto: 'Sem região', ico: '❔', ordem: 5}
  };
  const distrito = nome => ({chave: 'd:' + norm(nome), nome, curto: nome, ico: '📍', ordem: 1, distrito: true});
  const acharDistrito = t => { for (const [k, nome] of DISTRITOS) if ((' ' + t + ' ').includes(' ' + k + ' ')) return nome; return ''; };

  const campo = (local, ...nomes) => {
    const ef = local && (typeof local.extra_fields === 'string' ? (() => { try { return JSON.parse(local.extra_fields); } catch { return {}; } })() : local.extra_fields) || {};
    for (const [k, v] of Object.entries(ef)) if (v != null && String(v).trim() && nomes.some(n => norm(k) === norm(n))) return String(v).trim();
    return '';
  };

  // texto livre (o que a pessoa escreveu no campo Região) → região
  function deTexto(txt) {
    const t = norm(txt); if (!t) return null;
    if (/URBAN|^SEDE\b|CIDADE|^CENTRO\b/.test(t)) return R.urbana;
    if (/FORA|RECIFE|OUTRO MUNICIPIO/.test(t)) return R.fora;
    if (/VARIOS|MUNICIPIO TODO|TODO O MUNICIPIO/.test(t)) return R.varios;
    const d = acharDistrito(t); if (d) return distrito(d);
    for (const [s, k] of SITIO_DO_DISTRITO) if (t.includes(s)) return distrito(DISTRITOS.find(x => x[0] === k)[1]);
    if (/RURAL|SITIO|FAZENDA|ASSENTAMENTO/.test(t)) return R.rural;
    return null;
  }

  function regiaoDoLocal(local) {
    if (!local) return R.sem;
    const manual = deTexto(campo(local, 'Região', 'Regiao'));
    if (manual) return manual;
    const nome = norm(local.description || local.name);
    const end = norm([campo(local, 'Endereço', 'Endereco', 'ENDEREÇO EQUIPAMENTO'), campo(local, 'Obs. endereço')].join(' '));
    const dist = norm(campo(local, 'Distrito / Povoado / Sitio / Vila', 'Distrito', 'LOCALIDADE', 'Local'));
    if (/RECIFE|OLINDA|JABOATAO|CARUARU|ARCOVERDE/.test(end)) return R.fora;
    if (VARIOS.test(nome)) return R.varios;
    // distrito/povoado: pelo campo, pelo nome ou pelo endereço
    for (const t of [dist, nome, end]) { const d = acharDistrito(t); if (d) return distrito(d); }
    for (const [s, k] of SITIO_DO_DISTRITO) if ([dist, nome, end].some(t => t.includes(s))) return distrito(DISTRITOS.find(x => x[0] === k)[1]);
    if (/^SEDE\b/.test(dist)) return R.urbana;
    if (RURAL.test(dist) || RURAL.test(nome) || /^(SITIO|FAZENDA)\b/.test(end)) return R.rural;
    if (/SERTANIA/.test(end) || BAIRROS.some(b => (' ' + nome + ' ' + end + ' ').includes(' ' + b + ' '))) return R.urbana;
    if (URBANO_PELO_TIPO.test(nome)) return R.urbana;
    if (end && /^(RUA|AV|AVENIDA|TRAVESSA|PRACA)\b/.test(end)) return R.urbana;
    return R.sem;
  }

  // nome bonito da secretaria ("EDUCAÇÃO" → "Educação")
  const MINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  const bonito = s => String(s || '').toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).split(' ').map((w, i) => i && MINUSC.has(w.toLowerCase()) ? w.toLowerCase() : w).join(' ');

  const api = {regiaoDoLocal, deTexto, REGIOES: R, DISTRITOS: DISTRITOS.map(d => d[1]), nomeBonito: bonito, norm};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.regiaoLocal = api;
})(typeof window !== 'undefined' ? window : null);
