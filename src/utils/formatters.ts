import {AppSettings, Expense, Category, PaymentMethod} from '../types/expense';

export function formatCurrency(amount: number, settings: AppSettings): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(settings.numberFormat, {
    minimumFractionDigits: settings.decimals,
    maximumFractionDigits: settings.decimals,
  }).format(Math.abs(safe));

  const sign = safe < 0 ? '-' : '';
  return settings.currencyPosition === 'prefix'
    ? `${sign}${settings.currencySymbol}${formatted}`
    : `${sign}${formatted} ${settings.currencySymbol}`;
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toLocalMonthKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function toDatetimeLocalInput(iso: string): string {
  const d = new Date(iso);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', {hour: '2-digit', minute: '2-digit', hour12: true});
}

export function formatDateFriendly(dateKey: string): string {
  const todayKey = toLocalDateKey(new Date());
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yestKey = toLocalDateKey(yest);

  if (dateKey === todayKey) return 'Today';
  if (dateKey === yestKey) return 'Yesterday';

  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {weekday: 'short', day: 'numeric', month: 'short'});
}

/** "₹12K" or "₹1.5L", for charts. */
export function formatCompact(amount: number, settings: AppSettings): string {
  const units: Array<[number, string]> =
    settings.numberFormat === 'en-IN'
      ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']]
      : [[1e6, 'M'], [1e3, 'K']];
  const unit = units.find(([size]) => amount >= size);
  if (!unit) return formatCurrency(Math.round(amount), {...settings, decimals: 0});
  const short = Number((amount / unit[0]).toFixed(amount / unit[0] < 10 ? 1 : 0)) + unit[1];
  return settings.currencyPosition === 'prefix'
    ? `${settings.currencySymbol}${short}`
    : `${short} ${settings.currencySymbol}`;
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "30 Dec" */
export function formatDay(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {day: 'numeric', month: 'short'});
}

export function exportExpensesToCsv(
  expenses: Expense[],
  categories: Category[],
  paymentMethods: PaymentMethod[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(paymentMethods.map((p) => [p.id, p.name]));

  const escapeCsv = (val: string) => {
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const header = ['Date', 'Time', 'Amount', 'Category', 'Payment Method', 'Tags', 'Note'];
  const rows = expenses.map((e) => {
    const dt = new Date(e.timestamp);
    return [
      toLocalDateKey(dt),
      dt.toTimeString().slice(0, 5),
      String(e.amount),
      escapeCsv(catMap.get(e.categoryId) ?? 'Uncategorized'),
      escapeCsv(pmMap.get(e.paymentMethodId) ?? 'Unknown'),
      escapeCsv(e.tags.join('; ')),
      escapeCsv(e.note || ''),
    ].join(',');
  });

  return [header.join(','), ...rows].join('\n');
}

// Cryptographic PIN hashing (Web Crypto SHA-256 + salt)
export function createRandomSalt(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!expectedHash || !salt) return false;
  const candidate = await hashPin(pin, salt);
  return candidate === expectedHash;
}

// Optional Biometric WebAuthn unlock for Android Chrome / S24 FE fingerprint sensor
export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function registerBiometricCredential(): Promise<string | null> {
  if (!isWebAuthnSupported()) return null;
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {name: 'SlateTap Expense Tracker'},
        user: {
          id: userId,
          name: 'slatetap-local-user',
          displayName: 'SlateTap Owner',
        },
        pubKeyCredParams: [
          {alg: -7, type: 'public-key'},
          {alg: -257, type: 'public-key'},
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) return null;
    return bufferToBase64(cred.rawId);
  } catch {
    return null;
  }
}

export async function verifyBiometricCredential(credentialId: string): Promise<boolean> {
  if (!isWebAuthnSupported() || !credentialId) return false;
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: base64ToBuffer(credentialId),
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return !!assertion;
  } catch {
    return false;
  }
}
