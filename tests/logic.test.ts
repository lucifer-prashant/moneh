// Run with: bun run test. Every name and number here is made up.
import {test, expect} from 'bun:test';
import {paydayIn, makePlan, periodRange, expectedAmount, upcomingBills, shareUntilPayday} from '../src/utils/plan';
import {makeInsights, spanRange} from '../src/utils/insights';
import {findHeadsUps} from '../src/utils/headsUp';
import {applyCaptures, fileKnown, fileRest, fileUnsorted, CaptureState} from '../src/utils/capture';
import {findBill, joinSplit, leftOver, splitExpense} from '../src/utils/split';
import {categoryPace} from '../src/utils/headsUp';
import {moveInstamart} from '../src/utils/corrections';
import {findDuplicates, findPayee, joinPayees, mergePayees, rememberPayee, samePayee, separatePayee, shopName, tidyName} from '../src/utils/payees';
const cats:any=[{id:'cat_food',name:'Food',order:0},{id:'cat_chai',name:'Chai',order:1},{id:'cat_subs',name:'Subs',order:2}];
const pms:any=[{id:'pm_upi'},{id:'pm_debit'}];
const now=new Date(2026,11,23,12); const ctx={categories:cats,paymentMethods:pms,now};
const empty:CaptureState={expenses:[],unsorted:[],payees:[],rules:[]};
const pay=(seq:number,id:string,amount:number|undefined,extra:any={})=>({seq,id,op:'payment',amount,payee:'Mrs ASHA DEMO',key:'asha demo|demo@okbank',card:false,at:now.getTime(),...extra}) as any;
const settings=(o:any={}):any=>({currencySymbol:'₹',currencyPosition:'prefix',decimals:0,numberFormat:'en-IN',monthlyBudget:null,salary:{amount:50000,payday:'second-last-working-day',savings:5000},...o});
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

test('before the first payday, a share of the salary counts', () => {
  // 27 Nov to 30 Dec is 33 days, and 7 are left.
  const {salary} = settings();
  expect(shareUntilPayday(salary, [], [], '2026-12-23')).toBe(Math.round((45000 * 7) / 33));
  // A bill still to come is added, and its monthly amount taken out of the free money.
  expect(shareUntilPayday(salary, [rule({})], [], '2026-12-23')).toBe(Math.round((44100 * 7) / 33 + 900));
});
test('insights compare up to the same day', () => {
  const none = settings({salary: null});
  const es = [
    exp({amount: 100, timestamp: at(2026, 12, 1)}),
    exp({amount: 50, timestamp: at(2026, 12, 23), note: 'Chai'}),
    exp({amount: 70, timestamp: at(2026, 11, 2), note: 'chai'}),
    exp({amount: 999, timestamp: at(2026, 11, 28)}),
  ];
  const today = '2026-12-23';
  const i = makeInsights({
    expenses: es,
    categories: cats,
    payees: [],
    range: spanRange(1, 0, none, [], today),
    previous: spanRange(1, -1, none, [], today),
    todayKey: today,
  });
  expect(i.total).toBe(150);
  expect(i.previousTotal).toBe(70);
  expect(i.running.length).toBe(23);
  expect(i.previousRunning.at(-1)).toBe(1069);
  expect(i.payees).toEqual([{id: 'chai', name: 'Chai', total: 50, previous: 70}]);
  expect(spanRange(6, 0, none, [], today)).toEqual({from: '2026-07-01', to: '2027-01-01'});
});
test('heads-up when a category passes last month, or a bill goes up', () => {
  const none = settings({salary: null});
  const find = (es: any[], rules: any[] = []) =>
    findHeadsUps([...es, exp({amount: 1, timestamp: at(2026, 10, 1)})], cats, rules, none, [], '2026-12-23').map((h) => h.text);
  const nov = exp({amount: 1000, timestamp: at(2026, 11, 5)});
  expect(find([nov, exp({amount: 900})])).toEqual([]);
  expect(find([nov, exp({amount: 1100})])).toEqual([]); // a single payment
  expect(find([nov, exp({amount: 900}), exp({amount: 101})])).toEqual(["Food is past last month's total"]);
  // Tracking began mid-November, so November's total means nothing.
  expect(findHeadsUps([exp({amount: 1000, timestamp: at(2026, 11, 20)}), exp({amount: 900}), exp({amount: 101})], cats, [], none, [], '2026-12-23')).toEqual([]);
  const bill = (amount: number, month: number) => exp({amount, recurringRuleId: 'r', timestamp: at(2026, month, 5)});
  expect(find([bill(199, 11), bill(249, 12)], [rule({title: 'Demo TV'})])).toEqual(['Demo TV went up by ₹50']);
  expect(find([bill(199, 11), bill(249, 12)], [rule({varies: true})])).toEqual([]);
});

test('old payments: matched to typed ones by day, and never change a bill', () => {
  const morning = new Date(2026, 9, 5, 9).getTime();
  const typed = (o: any) => exp({amount: 20, timestamp: at(2026, 10, 5, 20), ...o});
  const old = {old: true, at: morning};
  const link = (es: any[], ops: any[]) => applyCaptures({...empty, expenses: es}, ops, ctx);
  expect(link([typed({})], [pay(1, '1', 20, old)]).unsorted.length).toBe(0);
  // The typed one says who this is, so the next one files itself.
  const two = link([typed({})], [pay(1, '1', 20, old), pay(2, '2', 20, old)]);
  expect([two.unsorted.length, two.expenses.length]).toEqual([0, 2]);
  expect(link([typed({paymentMethodId: 'pm_cash'})], [pay(1, '1', 20, old)]).unsorted.length).toBe(1);
  expect(link([typed({})], [pay(1, '1', 20, {at: morning})]).unsorted.length).toBe(1);
  const bills = {...empty, rules: [rule({amount: 249, payeeKey: 'demo tv|', lastProcessedMonth: '2026-12'})]};
  const s = applyCaptures(bills, [pay(1, '1', 199, {...old, key: 'demo tv|'})], ctx);
  expect(s.rules[0]).toMatchObject({amount: 249, lastProcessedMonth: '2026-12'});
  expect(s.expenses[0]).toMatchObject({amount: 199, recurringRuleId: 'r'});
});
test('tagging one files the rest from that payee, but not an unusual amount', () => {
  let s = applyCaptures(empty, [pay(1, '1', 20), pay(2, '2', 30), pay(3, '3', 5000), pay(4, '4', 10, {key: 'other|'})], ctx);
  s = fileUnsorted(s, '1', {categoryId: 'cat_chai', remember: true}, ctx);
  s = fileRest(s, 'asha demo|demo@okbank', 'cat_chai', ctx);
  expect(s.expenses.map((e) => e.amount).sort((a, b) => a - b)).toEqual([20, 30]);
  expect(s.unsorted.map((u) => u.id).sort()).toEqual(['3', '4']);
});

const KEY = 'asha demo|demo@okbank';
const chai = {key: KEY, name: 'Chai', categoryId: 'cat_chai', ask: false, max: 20};
test('a payment read just before its payee was sorted is filed when it arrives', () => {
  const s = applyCaptures({...empty, payees: [chai]}, [pay(1, '1', 30, {old: true})], ctx);
  expect(s.unsorted).toEqual([]);
  expect(s.expenses[0]).toMatchObject({categoryId: 'cat_chai', note: 'Chai', amount: 30});
});
test('the same payee written differently', () => {
  expect(samePayee(KEY, 'asha demo|asha@otherbank')).toBe(true);
  expect(samePayee(KEY, 'asha demo|')).toBe(true);
  expect(samePayee('asha demo|ashademo@okbank', 'asha de|demo@okbank')).toBe(true);
  expect(samePayee(KEY, 'ravi demo|demo@okbank')).toBe(false);
  expect(samePayee('one|mo@okbank', '|mo@okbank')).toBe(false);
  expect(samePayee('', '')).toBe(false);
  const other = {...chai, key: 'asha demo|x@y', categoryId: 'cat_food'};
  const ops = [pay(1, '1', 30, {key: 'asha demo|new@bank'})];
  expect(applyCaptures({...empty, payees: [chai]}, ops, ctx).unsorted).toEqual([]);
  // Two people with one name, filed differently.
  expect(applyCaptures({...empty, payees: [chai, other]}, ops, ctx).unsorted.length).toBe(1);
});
test('payments already waiting are filed once their payee is known', () => {
  const waiting = applyCaptures(
    empty,
    [pay(1, '1', 30), pay(2, '2', 40, {key: 'asha demo|new@bank'}), pay(3, '3', 900), pay(4, '4', 9, {key: 'other|'}), pay(5, '5', 25)],
    ctx,
  ).unsorted.map((u) => (u.id === '5' ? {...u, undone: true} : u));
  const s = fileKnown({...empty, payees: [chai], unsorted: waiting}, ctx);
  expect(s.expenses.map((e) => e.id).sort()).toEqual(['cap_1', 'cap_2']);
  expect(s.unsorted.map((u) => u.id).sort()).toEqual(['3', '4', '5']);
  expect(s.payees).toEqual([chai]);
  expect(fileKnown({...empty, payees: [{...chai, ask: true}], unsorted: waiting}, ctx).unsorted.length).toBe(5);
});

const shop = (key: string, name: string, categoryId = 'cat_food', x: any = {}) => ({key, name, categoryId, ask: false, max: 100, ...x});
test('company endings do not make a new shop', () => {
  for (const n of ['zomato', 'zomato ltd', 'zomato limited', 'zomato media private limited', 'zomato pvt ltd', 'zomato private lim'])
    expect(shopName(n)).toBe('zomato');
  expect(shopName('swiggy instamart private limited')).toBe('swiggy instamart');
  expect(shopName('swiggy instamart grocery1')).toBe('swiggy instamart');
  for (const n of ['the 99', 'swiggy', 'asha rao', 'demo media', 'limited']) expect(shopName(n)).toBe(n);
  expect(tidyName('ZOMATO PVT LTD')).toBe('Zomato');
  expect(samePayee('swiggy ltd|', 'swiggy instamart|')).toBe(false);
  expect(samePayee('asha rao|', 'asha rani|')).toBe(false);
});
const instamart = [
  shop('swiggy instamart|a@x', 'Swiggy Instamart'), shop('swiggy instamart|b@y', 'Swiggy Instamart', 'cat_food', {max: 900}),
  shop('swiggy instamart private limited|', 'Swiggy Instamart Private Limited'), shop('swiggy instamart grocery1|', 'Swiggy Instamart Grocery1', 'cat_groceries'),
  shop('swiggy ltd|a@x', 'Swiggy Ltd'), shop('swiggy ltd|b@y', 'Swiggy Ltd'), shop('zomato media private limited|', 'Zomato Media Private Limited'), shop('zomato|', 'Zomato'),
];
test('duplicates merge into one entry, and different categories are left to choose', () => {
  const merged = mergePayees(instamart);
  expect(merged.map((p) => [p.name, p.categoryId, 1 + (p.also?.length ?? 0)])).toEqual([
    ['Swiggy Instamart', 'cat_food', 3], ['Swiggy Instamart Grocery1', 'cat_groceries', 1], ['Swiggy', 'cat_food', 2], ['Zomato', 'cat_food', 2],
  ]);
  expect(merged[0].max).toBe(900);
  expect(mergePayees(merged)).toBe(merged);
  const [group, ...none] = findDuplicates(merged);
  expect([group.length, none.length]).toEqual([2, 0]);
  expect(findPayee(merged, 'swiggy instamart|new@z')).toBeUndefined();
  const joined = joinPayees(merged, group, 'cat_groceries');
  expect(joined.length).toBe(3);
  expect(joined[0]).toMatchObject({name: 'Swiggy Instamart', categoryId: 'cat_groceries'});
  expect(findPayee(joined, 'swiggy instamart|new@z')).toBe(joined[0]);
  const apart = merged.map((p) => (group.includes(p) ? {...p, apart: true} : p));
  expect(findDuplicates(apart)).toEqual([]);
  expect(mergePayees(apart)).toBe(apart);
});
test('two people with one name can be told apart', () => {
  const named = [shop('asha rao|a@x', 'Chai'), shop('asha rao|b@y', 'Tailor')];
  expect(mergePayees(named)).toBe(named);
  const [one] = mergePayees([shop('asha rao|a@x', 'Asha Rao'), shop('asha rao|b@y', 'Asha Rao')]);
  const two = separatePayee([one], one, 'asha rao|b@y');
  expect(two.map((p) => p.key)).toEqual(['asha rao|a@x', 'asha rao|b@y']);
  expect(mergePayees(two)).toBe(two);
  const changed = rememberPayee(two, 'asha rao|b@y', {categoryId: 'cat_chai', amount: 10});
  expect(changed.map((p) => p.categoryId)).toEqual(['cat_food', 'cat_chai']);
});
test('Instamart moves to groceries, and Swiggy stays', () => {
  const es = [
    exp({id: '1', payeeKey: 'swiggy instamart|a@x'}), exp({id: '2', payeeKey: 'swiggy instamart private limited|q@z'}), exp({id: '3', note: 'swiggy instamart'}),
    exp({id: '4', payeeKey: 'swiggy ltd|a@x'}), exp({id: '5', payeeKey: 'swiggy instamart|a@x', categoryId: 'cat_chai'}), exp({id: '6'}),
  ];
  const {moved, payees} = moveInstamart(es, instamart);
  expect(moved.map((e) => e.id)).toEqual(['1', '2', '3']);
  expect(payees.map((p) => [p.name, p.categoryId])).toEqual([['Swiggy Instamart', 'cat_groceries'], ['Swiggy', 'cat_food'], ['Zomato', 'cat_food']]);
});

const transfer = exp({id: 'cap_77', amount: 5000, note: 'Self', payeeKey: 'self demo|', timestamp: at(2026, 12, 3)});
const apply = (es: any[], c: any) => [...c.added, ...es.filter((e) => !c.removed.includes(e))];
test('a split payment becomes one expense for each part', () => {
  const drafts = [{amount: 3200, note: 'SIP', categoryId: 'cat_subs'}, {amount: 1600.1, note: 'Rent', categoryId: 'cat_chai'}];
  expect(leftOver(5000, [3200, 1600.1])).toBe(199.9);
  expect(leftOver(0.3, [0.1, 0.2])).toBe(0);
  const c = splitExpense([transfer], [], transfer, drafts, now);
  const es = apply([transfer], c);
  expect(es.map((e) => [e.id, e.amount, e.categoryId, e.split.amount])).toEqual([['cap_77', 3200, 'cat_subs', 5000], ['cap_77_2', 1600.1, 'cat_chai', 5000]]);
  // The email is not added again, and a late choice from its notification changes nothing.
  const s = {...empty, expenses: es};
  expect(applyCaptures(s, [pay(1, '77', 5000), {seq: 2, id: '77', op: 'category', categoryId: 'cat_food'}], ctx)).toEqual(s);
  const back = applyCaptures(s, [{seq: 3, id: '77', op: 'undo'}], ctx);
  expect(back.expenses).toEqual([]);
  expect(back.unsorted[0]).toMatchObject({id: '77', amount: 5000, key: 'self demo|'});
  // Drop the first part and add another.
  const again = apply(es, splitExpense(es, [], es[1], [{id: 'cap_77_2', amount: 1600, note: 'Rent', categoryId: 'cat_chai'}, {amount: 3400, note: 'SIP', categoryId: 'cat_subs'}], now));
  expect(again.map((e) => [e.id, e.amount])).toEqual([['cap_77_2', 1600], ['cap_77', 3400]]);
});
test('a part that pays a bill does not count twice', () => {
  const rent = rule({title: 'Rent', amount: 1600, categoryId: 'cat_chai', dayOfMonth: 1, autoLog: true, lastProcessedMonth: '2026-12'});
  const logged = exp({id: 'exp_rec_r_2026-12', amount: 1600, categoryId: 'cat_chai', recurringRuleId: 'r', timestamp: at(2026, 12, 1)});
  const nov = exp({id: 'exp_rec_r_2026-11', amount: 1600, recurringRuleId: 'r', timestamp: at(2026, 11, 1)});
  const part = {amount: 1600, note: 'My rent', categoryId: 'cat_chai'};
  const on = (day: number) => ({...transfer, timestamp: at(2026, 12, day)});
  const months = (es: any[], day: number) => findBill([on(day), ...es], [rent], on(day), part)?.months.map((m) => [m.month, m.replaces.length]);
  expect(months([logged, nov], 3)).toEqual([['2026-12', 1]]);
  // Midway through the month it is probably this month's, and just before the 1st the next one's.
  expect(months([logged, nov], 20)).toEqual([['2026-12', 1], ['2027-01', 0]]);
  expect(months([logged, nov], 28)).toEqual([['2027-01', 0], ['2026-12', 1]]);
  // Paid by another email already.
  expect(months([{...logged, id: 'cap_5'}], 3)).toBeUndefined();
  expect(findBill([transfer], [rent], transfer, {...part, note: 'x', amount: 1})).toBeUndefined();

  const t = on(20);
  const es = [t, logged, nov];
  const c = splitExpense(es, [rent], t, [{...part, billMonth: '2026-12'}, {amount: 3400, note: 'SIP', categoryId: 'cat_subs'}], now);
  const after = apply(es, c);
  expect(after.filter((e) => e.recurringRuleId === 'r').map((e) => e.id)).toEqual(['cap_77', nov.id]);
  // Undoing the split later brings back what it replaced.
  const u = joinSplit(after, c.rules, after[1], now);
  expect(apply(after, u).map((e) => [e.id, e.amount]).sort()).toEqual([[t.id, 5000], [nov.id, 1600], [logged.id, 1600]]);
  expect(u.rules[0].lastProcessedMonth).toBe('2026-12');
  // So does changing your mind about the bill.
  const no = splitExpense(after, c.rules, after[0], [{...part, id: 'cap_77'}, {amount: 3400, note: 'SIP', categoryId: 'cat_subs', id: 'cap_77_2'}], now);
  expect(apply(after, no).filter((e) => e.recurringRuleId === 'r').map((e) => e.id).sort()).toEqual([nov.id, logged.id]);

  // Not settled yet: it is settled now, and due again once undone.
  const due = {...rent, autoLog: false, lastProcessedMonth: '2026-11'};
  const s = splitExpense([t], [due], t, [{...part, billMonth: '2026-12'}], now);
  expect(s.rules[0].lastProcessedMonth).toBe('2026-12');
  expect(joinSplit(s.added, s.rules, s.added[0], now).rules[0].lastProcessedMonth).toBe('2026-11');
});
test('alerts count each part under its own category', () => {
  const es = [exp({amount: 600, categoryId: 'cat_chai', timestamp: at(2026, 11, 1)}), transfer];
  const c = splitExpense(es, [], transfer, [{amount: 1000, note: '', categoryId: 'cat_chai'}, {amount: 4000, note: '', categoryId: 'cat_subs'}], now);
  const pace = categoryPace(apply(es, c), cats, settings({salary: null}), [], '2026-12-23');
  expect(pace.find((p) => p.category.id === 'cat_chai')).toMatchObject({spent: 1000, last: 600});
});
test('an email for a payment you typed and split is linked to it', () => {
  const typed = exp({id: 'exp_1', amount: 5000, note: 'Self', timestamp: at(2026, 12, 23)});
  const es = apply([typed], splitExpense([typed], [], typed, [{amount: 3000, note: 'A', categoryId: 'cat_food'}, {amount: 2000, note: 'B', categoryId: 'cat_chai'}], now));
  const s = applyCaptures({...empty, expenses: es}, [pay(1, '88', 5000)], ctx);
  expect([s.expenses.length, s.unsorted.length, s.payees.length]).toEqual([2, 0, 0]);
  expect(s.expenses.map((e) => e.split?.payeeKey)).toEqual(['asha demo|demo@okbank', 'asha demo|demo@okbank']);
});
