import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/main.js', import.meta.url), 'utf8');
const start = main.indexOf('function calcPay(');
const end = main.indexOf('function searchProducts(', start);
const source = main.slice(start, end);

function build({ especial = true } = {}) {
  const METHODS = [
    { id: 'efUSD', cur: 'USD' }, { id: 'zelle', cur: 'USD' }, { id: 'cashea', cur: 'USD' },
    { id: 'efBs', cur: 'BS' }, { id: 'pagoMovil', cur: 'BS' }, { id: 'punto', cur: 'BS' }
  ];
  const S = { cfg: { igtfContribuyenteEspecial: especial } };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const IGTF = 0.03;
  const calcPay = new Function('S', 'METHODS', 'r2', 'IGTF', source + ';return calcPay;')(S, METHODS, r2, IGTF);
  return calcPay;
}

test('calcPay no percibe IGTF cuando el negocio no es sujeto pasivo especial', () => {
  const calcPay = build({ especial: false });
  const st = calcPay(100, 36, { efUSD: 103 });
  assert.equal(st.igtf, 0);
  assert.equal(st.due, 100);
});

test('calcPay no grava con IGTF el saldo financiado a crédito', () => {
  const calcPay = build();
  const st = calcPay(100, 36, { efUSD: 40 });
  assert.equal(st.igtf, 1.16, 'el IGTF se percibe solo sobre la porción pagada en divisa');
  assert.equal(st.pending, 61.17, 'el saldo a crédito es capital pendiente, no impuesto');
  assert.equal(st.due, 101.16);
  const sale = { total: 100, igtf: st.igtf, credit: st.pending };
  assert.equal(Number((sale.total - sale.credit).toFixed(2)), Number((40 - sale.igtf - st.change).toFixed(2)), 'el capital pagado no incluye el impuesto ni el vuelto');
  assert.equal(st.change, 0.01, 'la diferencia de redondeo se devuelve, no se suma a la deuda');
});

test('calcPay percibe el 3 % completo cuando la factura se paga en efectivo en divisas', () => {
  const calcPay = build();
  const st = calcPay(100, 36, { efUSD: 103 });
  assert.equal(st.igtf, 3);
  assert.equal(st.pending, 0);
  assert.equal(st.change, 0);
  assert.equal(st.due, 103);
});

test('calcPay no percibe IGTF si el cobro es en moneda nacional', () => {
  const calcPay = build();
  const st = calcPay(100, 36, { efBs: 3600 });
  assert.equal(st.igtf, 0);
  assert.equal(st.pending, 0);
  assert.equal(st.due, 100);
});
