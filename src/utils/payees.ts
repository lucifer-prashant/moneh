import {Payee} from '../types/expense';

/**
 * Deciding who is who. The bank does not write a payee the same way every time: shops and people
 * have several UPI IDs, companies come with and without "Ltd", and long names get cut off.
 * A key is "name|visible part of the UPI ID", see payeeKey in PaymentParser.java.
 */

// PaymentParser.shopName has the same rules.
const COMPANY =
  /(?: (?:private|pvt|p))?(?: (?:limited|ltd|llp|limite|limit|limi|lim))$| (?:private|privat|pvt)$/;
const COMPANY_WORD = / (?:media|marketplace|technologies|technology|internet|india)$/;
const OUTLET = /^(\S+ .*\S) [a-z]+\d+$/;

/** At least this much of a UPI ID must be showing before it can identify anyone. */
const MIN_VPA = 4;

const shopNames = new Map<string, string>();

/** "zomato media private limited" and "zomato ltd" are both "zomato". */
export function shopName(name: string): string {
  let shop = shopNames.get(name);
  if (shop === undefined) {
    const short = name.replace(COMPANY, '');
    // "swiggy instamart grocery1" is one of its outlets.
    shop = (short === name ? name : short.replace(COMPANY_WORD, '')).replace(OUTLET, '$1');
    shopNames.set(name, shop);
  }
  return shop;
}

export const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export const nameOf = (key: string) => key.split('|')[0];

/** "Mrs ASHA RAO" becomes "Asha Rao", and "SWIGGY LTD" becomes "Swiggy". */
export function tidyName(raw: string): string {
  const name = raw
    .replace(/^(mr|mrs|ms|miss|dr|shri|smt|m\/s)\.?\s+(?=\S)/i, '')
    .trim()
    .replace(/(?<=\S)[\s,]+(?:(?:\(?p\)?|pvt\.?|private)\s+)?(?:ltd\.?|limited|llp)$/i, '');
  if (name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  return name
    .toLowerCase()
    .replace(/(^|[\s.&-])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase());
}

/** PaymentParser.samePayee does the same on the Android side. */
export function samePayee(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [nameA, idA = ''] = a.split('|');
  const [nameB, idB = ''] = b.split('|');
  if (nameA && shopName(nameA) === shopName(nameB)) return true;
  const visible = (id: string) => id.split('@')[0].length;
  return (
    Math.min(visible(idA), visible(idB)) >= MIN_VPA &&
    (idA.endsWith(idB) || idB.endsWith(idA)) &&
    (nameA.startsWith(nameB) || nameB.startsWith(nameA))
  );
}

export const keysOf = (p: Payee) => [p.key, ...(p.also ?? [])];
export const ownerOf = (payees: Payee[], key: string) =>
  key ? payees.find((p) => keysOf(p).includes(key)) : undefined;
export const isAlike = (p: Payee, key: string) => keysOf(p).some((k) => samePayee(k, key));
/** Where its payments go: a category, or "" to ask every time. */
export const goesTo = (p: Payee) => (p.ask ? '' : p.categoryId);

const found = new WeakMap<Payee[], Map<string, Payee | undefined>>();

/** Who a key belongs to. Nobody, if the ones it could be are filed differently. */
export function findPayee(payees: Payee[], key: string): Payee | undefined {
  if (!key) return undefined;
  let known = found.get(payees);
  if (!known) found.set(payees, (known = new Map()));
  if (!known.has(key)) {
    const alike = payees.filter((p) => isAlike(p, key)).sort((a, b) => b.max - a.max);
    const agree = alike.every((p) => !p.ask && p.categoryId === alike[0].categoryId);
    known.set(key, ownerOf(payees, key) ?? (agree ? alike[0] : undefined));
  }
  return known.get(key);
}

/** ₹2,000 to the chai stall is worth a question. */
export const isUnusual = (payee: Payee, amount: number) => amount > 500 && amount > payee.max * 3;

export function rememberPayee(
  payees: Payee[],
  key: string,
  patch: {name?: string; categoryId: string; amount: number},
): Payee[] {
  if (!key) return payees;
  const alike = payees.filter((p) => isAlike(p, key));
  const known = ownerOf(payees, key) ?? alike.find((p) => goesTo(p) === patch.categoryId);
  if (!known) {
    return [
      ...payees,
      {
        key,
        name: patch.name || '',
        categoryId: patch.categoryId,
        ask: false,
        max: patch.amount,
        ...(alike.length > 0 && alike.every((p) => p.apart) ? {apart: true} : {}),
      },
    ];
  }
  const next: Payee = {
    ...known,
    name: patch.name || known.name,
    categoryId: patch.categoryId,
    max: Math.max(known.max, patch.amount),
  };
  if (!keysOf(known).includes(key)) next.also = [...(known.also ?? []), key];
  return payees.map((p) => (p === known ? next : p));
}

/** A name you typed, and not one the bank gave. */
function ownName(p: Payee): string {
  const name = shopName(plain(p.name));
  return keysOf(p).some((k) => shopName(nameOf(k)) === name) ? '' : name;
}

function isLinked(a: Payee, b: Payee): boolean {
  if (a.apart || b.apart) return false;
  const [mine, yours] = [ownName(a), ownName(b)];
  // Two people with one name, whom you call differently.
  if (mine && yours && mine !== yours) return false;
  const name = shopName(plain(a.name));
  if (name && name === shopName(plain(b.name))) return true;
  return keysOf(a).some((k) => isAlike(b, k));
}

/** Entries that look like one shop or person, in the order they were added. */
function groups(payees: Payee[]): Payee[][] {
  const result: Payee[][] = [];
  for (const p of payees) {
    const linked = result.filter((group) => group.some((other) => isLinked(p, other)));
    const [first, ...rest] = linked;
    if (!first) {
      result.push([p]);
      continue;
    }
    first.push(p, ...rest.flat());
    for (const group of rest) result.splice(result.indexOf(group), 1);
  }
  return result;
}

function join(group: Payee[], choice: Partial<Payee> = {}): Payee {
  const [first] = group;
  if (group.length === 1) return {...first, ...choice};
  const typed = group.find((p) => ownName(p));
  const shortest = [...group].sort((a, b) => a.name.length - b.name.length)[0];
  return {
    ...first,
    name: typed?.name ?? tidyName(shortest.name),
    max: Math.max(...group.map((p) => p.max)),
    also: [...new Set(group.flatMap(keysOf))].filter((k) => k !== first.key),
    ...choice,
  };
}

/** One entry for each shop or person. Entries that are filed differently are left for you. */
export function mergePayees(payees: Payee[]): Payee[] {
  const merged = groups(payees).flatMap((group) =>
    [...new Set(group.map(goesTo))].map((to) => join(group.filter((p) => goesTo(p) === to))),
  );
  return merged.length === payees.length ? payees : merged;
}

/** Entries that look like one shop or person but are filed differently. */
export const findDuplicates = (payees: Payee[]): Payee[][] =>
  groups(payees).filter((group) => group.length > 1);

/** Makes one entry of several. An empty categoryId asks every time. */
export function joinPayees(payees: Payee[], group: Payee[], categoryId: string): Payee[] {
  const joined = join(group, categoryId ? {categoryId, ask: false} : {ask: true});
  return payees.flatMap((p) => (p.key === joined.key ? [joined] : group.includes(p) ? [] : [p]));
}

/** Takes one UPI ID out of an entry, for two people who share a name. */
export function separatePayee(payees: Payee[], from: Payee, key: string): Payee[] {
  const [first, ...also] = keysOf(from).filter((k) => k !== key);
  if (!first) return payees;
  return payees.flatMap((p) =>
    p.key === from.key
      ? [
          {...p, key: first, also},
          {...p, key, also: undefined, name: tidyName(nameOf(key)) || p.name, apart: true},
        ]
      : [p],
  );
}
