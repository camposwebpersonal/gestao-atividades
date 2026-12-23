/* ── MAPA DAS TELAS DO SITE PARA O PEPE (Ricardo, 15/12/2026) ──────────────────────────────
 * "Esse Pepe tem que saber de tudo tudo tudo do site, inclusive coisas novas que forem implantadas."
 * Uma lista só, usada pelo Pepe do site (js/ajuda-robo.js tem a ajuda completa de cada tela, com o mesmo id)
 * e pelo Pepe do Telegram (supabase/functions/telegram-bot/telas.ts responde "onde fica…", "como uso…").
 * Tela nova no site = uma linha nova aqui, e o teste tests/pepe-catalogo.test.mjs falha enquanto faltar.
 * Só descreve onde fica e o que pedir: nenhum dado de ninguém sai daqui.
 */
(function () {
  'use strict';
  const TELAS = [
    {id: 'contas', ic: '💰', nome: 'Controle de Contas', onde: 'Menu › Controle de Contas',
      faz: 'Água, luz, telefone, internet, aluguel e seguros de cada prédio, com a fatura em PDF.',
      pedir: ['contas de luz vencidas', 'quanto deu a conta de água em novembro'], k: 'conta contas agua luz energia telefone internet aluguel fatura faturas compesa aqua celpe'},
    {id: 'contasCompleto', ic: '📊', nome: 'Relatório completo de contas', onde: 'Menu › Controle de Contas › 📊 Relatório completo (botão no topo e em Mais ferramentas)',
      faz: 'Todas as contas pagas e a pagar do ano, organizadas por secretaria e por prédio: resumo no topo (por secretaria, por tipo, mês a mês, a pagar e vencidas, os que mais gastaram) e o detalhe de cada prédio com os 12 meses. Abre no ano atual; usa os filtros do topo (ano, mês, datas, secretaria, local ou grupo de unidades como as USF, tipo e situação); resumo por tipo de conta no topo e PDF com o timbre, com secretaria e ano repetidos em cada página.',
      pedir: ['relatório completo das contas', 'relatório completo das contas de 2025', 'relatório geral das contas pagas e a pagar da saúde em PDF', 'relatório completo das contas de luz'], k: 'relatorio completo geral anual consolidado contas pagas a pagar secretaria secretarias predio predios lugares ano resumo mes a mes'},
    {id: 'contasFiltros', ic: '🧭', nome: 'Filtros de tudo do Controle de contas', onde: 'Menu › Controle de Contas › barra no topo de todas as abas (ao lado do 📄 PDF)',
      faz: 'Uma barra só, no topo de todas as telas do Controle de contas: ano (abre no ano atual), mês, intervalo de datas (de/até pelo vencimento), secretaria, local ou grupo de unidades (ex.: USF, escolas, poços: escolhe o grupo e vê cada unidade separada com seus tipos de conta), tipo de conta e situação. O 📄 PDF de cada aba sai com esses mesmos filtros e mostra os Filtros aplicados no topo.',
      pedir: ['relatório completo das contas das USF', 'relatório completo das contas de março', 'contas de luz das escolas', 'contas vencidas da saúde'], k: 'filtro filtros filtrar ano mes meses intervalo datas periodo de ate secretaria local locais grupo unidades usf escolas pocos tipo situacao pdf topo'},
    {id: 'contasTudo', ic: '🧾', nome: 'Tudo que o financeiro paga no Controle de contas', onde: 'Menu › Controle de Contas (todas as abas, relatórios e PDFs)',
      faz: 'O Controle de contas junta tudo que vai para o financeiro pagar: luz, água, internet, aluguel, as parcelas dos SEGUROS da frota (tipo Seguro, cada veículo na secretaria dele) e as MULTAS de trânsito (tipo Multa, no grupo "MULTAS DE TRÂNSITO (FROTA)", um local por veículo, na secretaria da multa). As multas entram sozinhas: cada multa lançada no Controle de multas ganha a conta dela aqui; cancelada ou apagada, sai. Marcar a conta da multa como paga aqui também marca a multa como paga. Tudo vem agrupado primeiro por secretaria e, dentro dela, por local, em todas as seções, na tela e no PDF.',
      pedir: ['relatório completo das contas', 'qual o valor do aluguel da Casa da Juventude?', 'qual o valor da luz de agosto de 2026 do Conselho Tutelar de Sertânia?', 'relatório de 22 de agosto a 14 de outubro de 2026 dos gastos de luz da Secretaria de Saúde', 'quanto deu a luz da saúde em agosto?'],
      perguntas: 'O Pepe responde o valor lançado de qualquer conta (o último lançado, ou o do mês pedido, com a situação) e faz o relatório com PDF de qualquer recorte: datas por extenso (22 de agosto a 14 de outubro), meses, tipo de conta, secretaria, local e pagas/a pagar/vencidas.',
      k: 'tudo despesas despesa financeiro pagar seguro seguros parcela apolice multa multas transito frota veiculo agrupado secretaria local qual valor quanto foi deu custou ultimo lancado periodo intervalo datas de ate'},
    {id: 'fichas', ic: '🗃️', nome: 'Fichas dos locais', onde: 'Menu › Controle de Contas › Mais ferramentas › 🗃️ Fichas dos locais',
      faz: 'Uma tabelinha por prédio, com o relógio da Celpe, o hidrômetro da Compesa e todas as informações do cadastro dele. Tem PDF e filtros.',
      pedir: ['todas as informações do mercado público', 'PDF das fichas dos locais', 'relógios da Celpe', 'qual o relógio do mercado público', 'locais sem hidrômetro'], k: 'ficha fichas local locais predio predios relogio relogios hidrometro hidrometros matricula contrato contador medidor tabelinha'},
    {id: 'frota', ic: '🚗', nome: 'Frota: seguros, multas e IPVA', onde: 'Seguros: Controle de Contas › grupo SEGUROS. Multas: grupo Controle de Multas (Frota e Veículos)',
      faz: 'A vigência do seguro de cada veículo e o vencimento e o prazo de defesa de cada multa.',
      pedir: ['PDF dos seguros vencidos', 'multas a vencer', 'multas em aberto'], k: 'frota veiculo veiculos carro placa seguro seguros multa multas ipva infracao defesa'},
    {id: 'extintores', ic: '🧯', nome: 'Controle de Extintores', onde: 'Menu › Controle de Extintores',
      faz: 'Onde fica cada extintor, o tipo e as datas de recarga e validade.',
      pedir: ['extintores vencidos', 'tabela dos extintores de cada lugar'], k: 'extintor extintores recarga validade'},
    {id: 'estoque', ic: '📦', nome: 'Controle de Estoque', onde: 'Grupo de Controle de Estoque da secretaria',
      faz: 'Entradas, saídas, estoque crítico e requisições de compra.',
      pedir: ['estoque em pdf'], k: 'estoque produto produtos almoxarifado requisicao requisicoes compra'},
    {id: 'pocos', ic: '🕳️', nome: 'Perfuração de poços', onde: 'Grupo de perfuração de poços',
      faz: 'Situação de cada poço, pagamento, vazão e o PDF com os filtros da tela.',
      pedir: ['poços perfurados e não pagos'], k: 'poco pocos perfuracao perfurado perfurados vazao'},
    {id: 'pipa', ic: '🚰', nome: 'Água de pipa', onde: 'Grupo de água de pipa',
      faz: 'Último abastecimento de cada local, quando precisa de novo e necessidades especiais (acamado, idoso).',
      pedir: ['água de pipa últimos 7 dias'], k: 'pipa carro pipa abastecimento reabastecimento reabastecer cisterna'},
    {id: 'licitacoes', ic: '📑', nome: 'Licitações e contratos', onde: 'Central de licitações (grupo de licitações da secretaria)',
      faz: 'Cada processo por ano e grupo, com a situação e a vigência dos contratos.',
      pedir: ['contratos vencidos', 'contratos a vencer'], k: 'licitacao licitacoes contrato contratos pregao edital processo'},
    {id: 'salalilas', ic: '🟣', nome: 'Sala Lilás (notificações compulsórias)', onde: 'Secretaria da Mulher › 🟣 Sala Lilás',
      faz: 'Fichas de notificação compulsória (modelo SINAN) com situação Registrada, Conferida ou Encaminhada, e os encaminhamentos para as secretarias; cada notificação e encaminhamento tem 🗑️ Excluir (vai para a lixeira).',
      pedir: ['sala lilás', 'notificações da sala lilás', 'encaminhamentos da sala lilás'], k: 'sala lilas excluir apagar notificacao notificacoes compulsoria compulsorias sinan violencia ficha encaminhamento encaminhamentos'},
    {id: 'veiculomulher', ic: '🚐', nome: 'Veículo da Secretaria da Mulher (diário de bordo)', onde: 'Secretaria da Mulher › 🚐 VEÍCULO SECMULHER',
      faz: 'Diário de bordo do carro da Secretaria da Mulher: visitas domiciliares (nome, endereço, ponto de referência, contato, quem fez a visita, observação situacional, encaminhamento), viagens (destino, finalidade, quem está utilizando, motorista, contato e CNH) e cedências (solicitante, local de destino, finalidade, motorista e CNH). Cada saída é um card com a data na frente e o km rodado calculado (km final − km inicial). Bairro ou distrito obrigatório, com acompanhamento por bairro. A visita liga à ficha da mulher e marca a próxima visita (vencidas, em até 5 dias e em dia, também na ficha e na agenda da Casa Lilás). Viagem pode nascer de um evento. Filtro por tipo, período, bairro e busca; PDF com o timbre e os filtros no topo. 🗺️ Roteiro da semana: PDF sigiloso com duas listas de até 10 mulheres acompanhadas (zona urbana e zona rural, por bairro ou distrito) com nome, endereço, contato, nº do processo da medida protetiva e a data da visita; o Pepe manda toda segunda às 7h pelo Telegram a quem está marcado no painel Avisos › Roteiro semanal e tem acesso à Secretaria da Mulher.',
      pedir: ['roteiro de visitas da semana', 'visitas domiciliares do veículo da mulher', 'quais mulheres têm visita vencida', 'viagens da secmulher de dezembro', 'cedências do carro da mulher em pdf', 'km rodados do veículo da mulher este mês'], k: 'veiculo carro secmulher mulher diario de bordo roteiro semana zona rural urbana proxima visita vencida agenda bairro distrito evento visita visitas domiciliar domiciliares viagem viagens cedencia cedencias emprestimo motorista cnh habilitacao km quilometragem hodometro rodados'},
    {id: 'acoesmulher', ic: '🌺', nome: 'Ações e eventos da Secretaria da Mulher de Pernambuco (agenda)', onde: 'Secretaria da Mulher › 🌺 SECRETARIA DA MULHER DE PERNAMBUCO - AÇÕES E EVENTOS',
      faz: 'Agenda das ações, convites e eventos com a Secretaria da Mulher de Pernambuco: cada evento tem título, data, hora, local, bairro (ou distrito; fora de Sertânia, a cidade), finalidade, público-alvo e parceiros. Mostra o próximo evento em destaque com a contagem regressiva, 🗺️ ver no mapa e 📅 pôr na agenda do celular; linha do tempo por mês, abas Próximos/Já aconteceram/Todos, período, busca e 📍 por bairro; PDF com o timbre, os filtros no topo e uma tabela por bairro.',
      pedir: ['eventos da secretaria da mulher de pernambuco', 'próximos eventos da mulher', 'ações e eventos da mulher em pdf', 'agenda da mulher de dezembro'], k: 'acoes acao eventos evento agenda convite convites solenidade mulher pernambuco estado estadual secmulher pe local data hora finalidade publico alvo parceiros parceria bairro distrito proximo proximos'},
    {id: 'mulherAtendimentos', ic: '🗣️', nome: 'Atendimentos da Secretaria da Mulher (Psicoterapia, Orientação jurídica, Acompanhamento social)', onde: 'Secretaria da Mulher › 🗣️ ATENDIMENTOS',
      faz: 'Tela própria com três cards: 🌱 Psicoterapia, ⚖️ Orientação jurídica e 🤝 Acompanhamento social. Toque no card para ver só os atendimentos dele e em ＋ Registrar para lançar: escolha a mulher pela lista (nome, CPF ou nascimento; se ela não tem ficha, cadastra ali mesmo), a data, o bairro ou distrito (obrigatório, vem da ficha dela) e as anotações, com anexo. 📍 Por bairro mostra quantos atendimentos em cada bairro/distrito e filtra com um toque. Período, busca e 📄 PDF no topo com o timbre e os filtros aplicados. As fichas próprias de Psicoterapia e de Acompanhamento social entram quando chegarem os modelos.',
      pedir: ['atendimentos da mulher deste mês', 'atendimentos da mulher em pdf', 'onde registro um atendimento de psicoterapia'], k: 'atendimento atendimentos mulher secmulher psicoterapia psicologa psicologo terapia sessao orientacao juridica advogada juridico direitos acompanhamento social assistente bairro bairros distrito distritos anamnese'},
    {id: 'mulherbairros', ic: '📍', nome: 'Cuidado por bairro da Secretaria da Mulher', onde: 'Secretaria da Mulher › Casa Lilás › 📍 Cuidado por bairro',
      faz: 'Todo lançamento da Secretaria da Mulher (fichas, ocorrências, atendimentos, Sala Lilás, veículo, ações e os demais) tem o campo obrigatório Bairro ou distrito, com lista e busca (bairros da cidade, distritos, povoados, zona rural, outro município) e grafia padronizada. A tela Cuidado por bairro mostra a constelação dos lugares, o ranking com as cores de cada tipo de lançamento, filtros de período, região e tipo, a lista de cada bairro, o "Completar bairros" dos lançamentos antigos e o PDF com o timbre e os filtros aplicados.',
      pedir: ['atendimentos da mulher por bairro', 'mapa do cuidado em pdf', 'mulheres do bairro Centro', 'lançamentos da secmulher em Henrique Dias este ano', 'lançamentos da mulher sem bairro'], k: 'bairro bairros distrito distritos povoado povoados localidade zona rural mulher mulheres secmulher cuidado mapa constelacao ranking completar obrigatorio regiao'},
    {id: 'leite', ic: '🥛', nome: 'Recebimento de leite', onde: 'Grupo RECEBIMENTO DE LEITE (CEDOCA)',
      faz: 'Litros entregues por produtor em cada dia e quanto pagar na semana, quinzena ou mês.',
      pedir: ['leite desta quinzena', 'PDF do leite de novembro'], k: 'leite recebimento litros produtor produtores cabra resfriador cedoca'},
    {id: 'distribuicao', ic: '🚚', nome: 'Controle de Distribuição', onde: 'Grupo de distribuição (leite, cestas, benefícios)',
      faz: 'Cada beneficiário e se já recebeu.', pedir: ['distribuição deste mês'], k: 'distribuicao distribuir beneficiario beneficiarios cesta cestas beneficio'},
    {id: 'mulher', ic: '🙋‍♀️', nome: 'Rede de Assistência e Proteção da Mulher', onde: 'Menu › Rede da Mulher',
      faz: 'Mulheres cadastradas e os atendimentos de cada uma.', pedir: ['atendimentos da mulher deste mês'], k: 'mulher mulheres rede protecao assistencia casa lilas atendimento'},
    {id: 'mulherEmail', ic: '🚨', nome: 'E-mails urgentes da Secretaria da Mulher', onde: 'Secretaria da Mulher › Casa Lilás (aviso vermelho no topo) e Mulheres cadastradas (faixa 🚨 e selo nas fichas)',
      faz: 'Todo e-mail da Delegacia, TJPE, Ministério Público, hospital, CREAS/CRAS ou Disque Denúncia que chega em mulher@sertania.pe.gov.br entra sozinho no site em até 1 minuto, com os PDFs: na ficha da mulher (quando o e-mail traz o CPF ou o nome completo dela) ou numa ficha nova "A CONFERIR" no topo. A equipe confere e toca em ✔ Conferido ou 🔗 Juntar à ficha dela.',
      pedir: ['e-mails urgentes da mulher a conferir', 'fichas a conferir da Secretaria da Mulher'], k: 'email emails e-mail urgente urgentes conferir a conferir mulher@ caixa delegacia depol oficio tjpe medida protetiva chegou juntar conferido automatico'},
    {id: 'agenda', ic: '📅', nome: 'Agenda da Prefeita', onde: 'Menu › Agenda da Prefeita',
      faz: 'Compromissos da Prefeita com data e hora.', pedir: ['agenda da prefeita desta semana'], k: 'agenda prefeita compromisso compromissos'},
    {id: 'auditoria', ic: '📋', nome: 'Auditoria da Defesa Civil (TCE-PE ICM)', onde: 'Secretaria Defesa Civil › 📋 AUDITORIA',
      faz: 'Questionários do TCE-PE (ICM): diagnóstico de riscos e estrutura operacional de Proteção e Defesa Civil.',
      pedir: [], k: 'auditoria defesa civil questionario questionarios tce icm'},
    {id: 'agua', ic: '💧', nome: 'Locais de captação de água', onde: 'Secretaria de Agricultura › 💧 Locais de Captação de Água',
      faz: 'Pontos para os caminhões-pipa, com fotos, referência, mapa e rota.', pedir: [], k: 'captacao agua ponto pontos local locais caminhao rota'},
    {id: 'plano', ic: '🎯', nome: 'Plano anual', onde: 'Página de cada secretaria › card 🎯 Plano anual › toque no ano (2027, 2028…); também no Menu › 🎯 Plano anual',
      faz: 'Metas e ações de cada secretaria, ano a ano, e a situação de cada item. Ano sem plano cadastrado aparece como "Ainda sem plano".', pedir: ['plano anual', 'plano 2027 da mulher', 'plano em pdf'], k: 'plano anual meta metas acao acoes planejamento ano anos card 2027 2028'},
    {id: 'avisos', ic: '🔔', nome: 'Avisos Telegram', onde: 'Cadastros e sistema › 🔔 Avisos (administradores)',
      faz: 'Quem recebe avisos e resumos do Pepe no Telegram e de quais secretarias. O cartão 🗺️ Roteiro semanal de visitas liga ou desliga, pessoa por pessoa, o PDF do roteiro das visitas às mulheres acompanhadas que o Pepe manda toda segunda às 7h (só chega a quem tem acesso à Secretaria da Mulher).', pedir: [], k: 'aviso avisos resumo resumos notificacao telegram roteiro semanal visitas segunda'},
    {id: 'mapa', ic: '🗺️', nome: 'Mapa', onde: 'Menu › Mapa', faz: 'Os lançamentos com localização, no mapa.', pedir: [], k: 'mapa localizacao gps'},
    {id: 'areas', ic: '🗂️', nome: 'Eventos, projetos, obras, RH, cadastros e aluguéis', onde: 'Menu, cada área com seus grupos',
      faz: 'Grupos de lançamentos de cada área.', pedir: ['obras este mês pdf'], k: 'eventos evento projetos projeto obras obra infraestrutura rh emprego cadastros aluguel alugueis'}
  ];
  const dobra = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const RAIZ = w => w.length > 5 ? w.slice(0, w.length - 1) : w; // "extintores" ~ "extintor"
  /** As telas que a frase cita, a mais citada primeiro. */
  function achar(frase) {
    const ws = dobra(frase).split(' ').filter(w => w.length > 2);
    if (!ws.length) return [];
    return TELAS.map(t => {
      const ks = dobra(t.nome + ' ' + t.k).split(' ');
      const pts = ws.filter(w => ks.some(k => k === w || (w.length > 4 && k.length > 4 && (k.startsWith(RAIZ(w)) || w.startsWith(RAIZ(k)))))).length;
      return {t, pts};
    }).filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts).map(x => x.t);
  }
  const api = {TELAS, achar, dobra};
  globalThis.__pepeTelas = api;
  if (typeof window !== 'undefined') window.pepeTelas = api;
})();
