import {describe,it,expect} from 'vitest';
import {initialRevenue,moneyTotals} from './crm-display';
describe('Valores comerciais',()=>{
 it('LeCapital apresenta setup e um mês de MRR sem duplicar amount',()=>expect(initialRevenue({amount:15000,setup_amount:35000,mrr_amount:15000})).toBe(50000));
 it('preserva zero e desconhecido como valores distintos',()=>{expect(moneyTotals([{setup_amount:null,mrr_amount:null}]).setup).toBeNull();expect(moneyTotals([{setup_amount:0,mrr_amount:0}]).initial).toBe(0);});
 it('não inventa a composição de valores legados',()=>expect(moneyTotals([{amount:1000}])).toEqual({setup:null,mrr:null,initial:1000,incomplete:1}));
 it('soma conhecidos e informa cadastros incompletos',()=>expect(moneyTotals([{setup_amount:35000,mrr_amount:15000},{setup_amount:null,mrr_amount:5000}])).toEqual({setup:35000,mrr:20000,initial:55000,incomplete:1}));
 it('lista vazia não contém receita',()=>expect(moneyTotals([])).toEqual({setup:0,mrr:0,initial:0,incomplete:0}));
});
