import {Expense, Payee} from '../types/expense';
import {payeeName} from './insights';
import {keysOf, mergePayees, nameOf, plain, shopName} from './payees';

const INSTAMART = 'swiggy instamart';

/**
 * Swiggy Instamart sells groceries, but was often filed as food along with Swiggy. Version 2.5
 * moves it once. After that it is like any other shop.
 */
export function moveInstamart(
  expenses: Expense[],
  payees: Payee[],
): {moved: Expense[]; payees: Payee[]} {
  const isInstamart = (name: string) => shopName(plain(name)) === INSTAMART;
  return {
    moved: expenses.filter(
      (e) =>
        e.categoryId === 'cat_food' &&
        (isInstamart(nameOf(e.payeeKey ?? '')) || isInstamart(payeeName(e, payees))),
    ),
    payees: mergePayees(
      payees.map((p) =>
        isInstamart(p.name) || keysOf(p).some((k) => isInstamart(nameOf(k)))
          ? {...p, categoryId: 'cat_groceries', ask: false}
          : p,
      ),
    ),
  };
}
