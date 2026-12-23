// Run with: bun run test. Every name and number here is made up.
import {test, expect} from 'bun:test';
import {paydayIn, makePlan, periodRange, expectedAmount, upcomingBills} from '../src/utils/plan';
import {applyCaptures, fileUnsorted, CaptureState} from '../src/utils/capture';
const cats:any=[{id:'cat_food',name:'Food',order:0},{id:'cat_chai',name:'Chai',order:1},{id:'cat_subs',name:'Subs',order:2}];
const pms:any=[{id:'pm_upi'},{id:'pm_debit'}];
const now=new Date(2026,11,23,12); const ctx={categories:cats,paymentMethods:pms,now};
const empty:CaptureState={expenses:[],unsorted:[],payees:[],rules:[]};
const pay=(seq:number,id:string,amount:number|undefined,extra:any={})=>({seq,id,op:'payment',amount,payee:'Mrs ASHA DEMO',key:'asha demo|demo@okbank',card:false,at:now.getTime(),...extra}) as any;
const settings=(o:any={}):any=>({currencySymbol:'₹',numberFormat:'en-IN',monthlyBudget:null,salary:{amount:50000,payday:'second-last-working-day',savings:5000},...o});
const at=(y:number,m:number,d:number,h=12)=>new Date(y,m-1,d,h).toISOString();
const exp=(o:any)=>({id:'e'+Math.random(),amount:100,categoryId:'cat_food',paymentMethodId:'pm_upi',tags:[],note:'',timestamp:at(2026,12,23),createdAt:'',updatedAt:'',...o}) as any;
const rule=(o:any)=>({id:'r',title:'Power',amount:900,categoryId:'cat_food',paymentMethodId:'pm_upi',dayOfMonth:28,autoLog:false,active:true,...o}) as any;

test('paydays',()=>{
  expect(paydayIn('2026-12','second-last-working-day')).toBe('2026-12-30');
  expect(paydayIn('2027-01','second-last-working-day')).toBe('2027-01-28');
  expect(paydayIn('2027-02','last-working-day')).toBe('2027-02-26');
  expect(paydayIn('2027-02',31)).toBe('2027-02-28');
});
test('plan sets aside bills and savings',()=>{
  const p=makePlan({settings:settings(),incomes:[{id:'i',kind:'salary',timestamp:at(2026,11,27,9),amount:50000}],expenses:[exp({amount:1000,timestamp:at(2026,12,1)}),exp({amount:200})],unsorted:[],rules:[rule({})],todayKey:'2026-12-23'})!;
  expect(p.until).toBe('2026-12-30'); expect(p.daysLeft).toBe(7);
  expect(p.left).toBe(50000-5000-1200-900);
  expect(p.safeToday).toBeCloseTo((p.left+200)/7-200);
  expect(p.salaryDue).toBe(false);
});
test('opening balance, due day, no plan',()=>{
  const inc:any=[{id:'i',kind:'opening',timestamp:at(2026,12,23,9),amount:7000}];
  const p=makePlan({settings:settings(),incomes:inc,expenses:[],unsorted:[],rules:[],todayKey:'2026-12-23'})!;
  expect(p.safeToday).toBe(1000); expect(p.savings).toBe(0);
  expect(makePlan({settings:settings(),incomes:inc,expenses:[],unsorted:[],rules:[],todayKey:'2026-12-30'})!.salaryDue).toBe(true);
  expect(makePlan({settings:settings(),incomes:[],expenses:[],unsorted:[],rules:[],todayKey:'2026-12-23'})).toBeNull();
});
test('early salary runs to next month',()=>{
  const p=makePlan({settings:settings(),incomes:[{id:'i',kind:'salary',timestamp:at(2026,12,28),amount:50000}],expenses:[],unsorted:[],rules:[],todayKey:'2026-12-28'})!;
  expect(p.until).toBe('2027-01-28');
});
test('period range',()=>{
  expect(periodRange(0,settings(),[],'2026-12-23')).toEqual({from:'2026-11-27',to:'2026-12-30'});
  expect(periodRange(0,settings({salary:null}),[],'2026-12-23')).toEqual({from:'2026-12-01',to:'2027-01-01'});
});
test('varying bill averages its last three',()=>{
  const es=[800,1000,1200,5000].map((a,i)=>exp({amount:a,recurringRuleId:'r',timestamp:at(2026,11-i,28)}));
  expect(expectedAmount(rule({varies:true}),es)).toBe(1000);
  expect(expectedAmount(rule({varies:true}),[])).toBe(900);
  expect(upcomingBills([rule({lastProcessedMonth:'2026-12'})],[],'2026-12-23','2026-12-30')).toEqual([]);
});
test('unknown payee waits, tag remembers, known files itself, undo returns it',()=>{
  let s=applyCaptures(empty,[pay(1,'1',20)],ctx);
  expect(s.unsorted.length).toBe(1);
  s=applyCaptures(s,[{seq:2,id:'1',op:'category',categoryId:'cat_chai'}],ctx);
  expect(s.unsorted.length).toBe(0); expect(s.expenses[0].note).toBe('Asha Demo');
  expect(s.payees[0]).toMatchObject({categoryId:'cat_chai',max:20});
  s=applyCaptures(s,[pay(3,'2',30,{categoryId:'cat_chai'})],ctx);
  expect(s.expenses.length).toBe(2);
  s=applyCaptures(s,[{seq:4,id:'2',op:'undo'}],ctx);
  expect(s.expenses.length).toBe(1); expect(s.unsorted[0]).toMatchObject({id:'2',amount:30});
  expect(applyCaptures(s,[pay(1,'1',20),pay(3,'2',30)],ctx)).toEqual(s);
});
test('typed-in payment is linked, not doubled',()=>{
  const s=applyCaptures({...empty,expenses:[exp({amount:20,note:'chai',categoryId:'cat_chai',timestamp:new Date(now.getTime()-60000).toISOString()})]},[pay(1,'1',20)],ctx);
  expect(s.expenses.length).toBe(1); expect(s.unsorted.length).toBe(0); expect(s.payees[0].categoryId).toBe('cat_chai');
});
test('missing amount asks for it',()=>{
  let s=applyCaptures(empty,[pay(1,'1',undefined)],ctx);
  expect(s.unsorted[0].amount).toBeNull();
  expect(fileUnsorted(s,'1',{categoryId:'cat_food',remember:true},ctx)).toBe(s);
  s=fileUnsorted(s,'1',{categoryId:'cat_food',amount:75,remember:true},ctx);
  expect(s.expenses[0].amount).toBe(75);
});
test('bill payment settles the bill; autopay adds one bill',()=>{
  const s=applyCaptures({...empty,rules:[rule({title:'Demo Power',varies:true})]},[pay(1,'1',1100,{payee:'DEMO POWER LTD',key:'demo power ltd|'})],ctx);
  expect(s.expenses[0]).toMatchObject({recurringRuleId:'r',amount:1100}); expect(s.rules[0].lastProcessedMonth).toBe('2026-12');
  const op:any={seq:1,id:'m',op:'autopay',amount:119,payee:'DEMO MUSIC',key:'demo music|',day:7};
  const a=applyCaptures(empty,[op,{...op,seq:2,id:'n',amount:129}],ctx);
  expect(a.rules.length).toBe(1); expect(a.rules[0]).toMatchObject({title:'Demo Music',amount:129,dayOfMonth:7}); expect(a.expenses.length).toBe(0);
});
