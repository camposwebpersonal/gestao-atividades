// O Pepe do site manda para o Pepe do servidor (o mesmo do Telegram) os pedidos que só ele sabe fazer.
// Inclui as frases do Ricardo de 14/12/2026 ("gráfico de barras dos custos de contas por localidade e secretaria") e muitas variações.
import assert from 'node:assert/strict';
globalThis.window = globalThis; globalThis.document = {addEventListener() {}, createElement: () => ({})};
const {intencao} = await import('../js/pepe-bot.js');
let casos = 0;
const espera = (lista, alvo) => { for (const t of lista) { casos++; assert.equal(intencao(t), alvo, `${t} → ${alvo}`); } };
espera([
  'gráfico de barras dos custos de contas por localidade e secretaria',
  'Eu quero um gráfico de barras dos custos de contas por localidade e secretaria',
  'gráfico de pizza dos lançamentos por secretaria',
  'gráfico de linha dos gastos com energia',
  'ranking dos lugares que mais gastam com água',
  'curva dos gastos com contas de luz',
  'evolução em linha dos gastos com contas',
  'grafico de colunas das contas mês a mês',
  'gráfico de linha dos gastos com energia em 2026',
  'quero um gráfico em barras do valor das contas por lugar',
  'barras com os gastos de água por prédio',
  'pizza das demandas atendidas e pendentes da saúde',
  'tabela com os quantitativos dos extintores de cada lugar',
  'ranking dos lugares que mais gastam com luz',
  'comparativo das contas de outubro e novembro',
  'percentual de poços perfurados em pdf',
  'um quadro com os totais de pipa por comunidade',
  'GRÁFICO DE BARRAS DOS CUSTOS DE CONTAS POR LOCALIDADE E SECRETARIA',
], 'grafico');
espera(['plano anual', 'plano anual da secretaria da mulher', 'plano de ação 2027', 'plano anual de janeiro pdf'], 'plano');
espera(['/plano', '/lancar', '/conta luz da escola', '/menu'], 'comando');
espera(['cadastre uma conta de luz da escola x de 230 reais', 'lance no grupo de iluminação: troca de lâmpada na rua 7', 'registrar um pedido de pipa para o sítio Caroá'], 'lancar');
espera(['manda as fotos do poço 12', 'fotos dos lançamentos de iluminação de hoje', 'quero as faturas de energia de novembro', 'os comprovantes das contas pagas'], 'anexos');
espera(['quanto espaço o site está usando?', 'como está o armazenamento do sistema'], 'espaco');
espera(['quantos usuários tem no site?'], 'usuarios');
// Extintores (15/12/2026): o relatório sai do Pepe do servidor, igual ao Telegram; "onde fica" continua na ajuda do site.
espera(['extintores vencidos', 'PDF dos extintores', 'quais extintores estão vencidos', 'relatório dos extintores para recarga'], 'extintores');
espera(['quantos poços foram perfurados em novembro?', 'quantas contas estão vencidas', 'tem pedido de pipa hoje?', 'quem é o responsável pela iluminação?', 'qual o total gasto com energia em novembro', 'cadê as demandas da saúde?', 'total de lançamentos da defesa civil'], 'pergunta');
// fica com o próprio site (ajuda de como usar, relatórios do site, busca em tudo)
espera(['como lanço um pedido?', 'como gerar o PDF', 'onde fica o mapa', 'o que é o painel', 'qual o caminho para os extintores', 'tem como exportar?', 'João Neto', 'rua das flores', 'relatório das contas pagas e a pagar de Henrique Dias', 'PDF de poços perfurados e não pagos', 'solicitação de luminária', 'oi', 'obrigado', ''], null);
console.log(`pepe-intencao ok (${casos} frases)`);
