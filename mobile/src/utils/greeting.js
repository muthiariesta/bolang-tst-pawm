export const INVITE = 'Yuk, rencanakan perjalananmu bersama Bolang!';

export function greeting(name) {
  const first = String(name || '').trim().split(/\s+/)[0];
  return { title: first ? `Halo, ${first}` : 'Halo, penjelajah', subtitle: INVITE };
}
