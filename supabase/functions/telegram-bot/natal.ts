// Época de Natal do Pepe: liga sozinha de 1º de dezembro a 6 de janeiro, no horário do Recife, todo ano.
export function diaRecife(d: Date = new Date()): {m: number; dia: number} {
  try {
    const p = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Recife', month: 'numeric', day: 'numeric'}).formatToParts(d);
    return {m: +p.find(x => x.type === 'month')!.value, dia: +p.find(x => x.type === 'day')!.value};
  } catch (_) { return {m: d.getMonth() + 1, dia: d.getDate()}; }
}
export function ehNatal(d: Date = new Date()): boolean {
  const {m, dia} = diaRecife(d);
  return m === 12 || (m === 1 && dia <= 6);
}
// Linha natalina para as saudações; vazia fora da época.
export function saudacaoNatal(d: Date = new Date()): string {
  if (!ehNatal(d)) return '';
  return diaRecife(d).m === 1 ? '🎅🎆 Feliz Ano Novo! ' : '🎅🎄 Feliz Natal! ';
}
