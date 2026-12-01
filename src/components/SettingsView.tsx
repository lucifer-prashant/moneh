import React, {useRef, useState} from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Download,
  Fingerprint,
  Lock,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import {CATEGORY_COLOR_SWATCHES} from '../data/defaults';
import {AppSettings, Category, Expense, PaymentMethod} from '../types/expense';
import {
  createRandomSalt,
  exportExpensesToCsv,
  hashPin,
  isWebAuthnSupported,
  registerBiometricCredential,
  toLocalDateKey,
} from '../utils/formatters';
import {
  CATEGORY_ICON_OPTIONS,
  DynamicIcon,
  PAYMENT_ICON_OPTIONS,
} from './IconPicker';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateSecurity: (patch: Partial<AppSettings['security']>) => void;
  onSaveCategory: (cat: Omit<Category, 'order'> & {order?: number}) => void;
  onMoveCategory: (id: string, dir: -1 | 1) => void;
  onSavePaymentMethod: (pm: Omit<PaymentMethod, 'order'> & {order?: number}) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onExportBackup: () => string;
  onImportBackup: (raw: string) => {ok: boolean; message: string};
  onLoadSampleData: () => void;
  onClearAllExpenses: () => void;
  onOpenQuickEntry: () => void;
  onLockNow: () => void;
}

const CURRENCY_PRESETS = [
  {symbol: '₹', label: 'INR (₹)', format: 'en-IN' as const},
  {symbol: '$', label: 'USD ($)', format: 'en-US' as const},
  {symbol: '€', label: 'EUR (€)', format: 'en-US' as const},
  {symbol: '£', label: 'GBP (£)', format: 'en-US' as const},
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  tags,
  settings,
  onUpdateSettings,
  onUpdateSecurity,
  onSaveCategory,
  onMoveCategory,
  onSavePaymentMethod,
  onAddTag,
  onRemoveTag,
  onExportBackup,
  onImportBackup,
  onLoadSampleData,
  onClearAllExpenses,
  onOpenQuickEntry,
  onLockNow,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('tag');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_COLOR_SWATCHES[0]);
  const [newCatLimit, setNewCatLimit] = useState('');

  // New Payment Method form
  const [newPmName, setNewPmName] = useState('');
  const [newPmIcon, setNewPmIcon] = useState('smartphone');

  // New Tag form
  const [newTag, setNewTag] = useState('');

  // PIN setup
  const [pinDraft, setPinDraft] = useState('');
  const [pinLength, setPinLength] = useState<4 | 6>(settings.security.pinLength);
  const [confirmClear, setConfirmClear] = useState(false);

  const flashMsg = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const lim = newCatLimit ? parseFloat(newCatLimit) : null;
    onSaveCategory({
      id: `cat_${Date.now()}`,
      name: newCatName.trim(),
      iconKey: newCatIcon,
      colorHex: newCatColor,
      archived: false,
      monthlyLimit: lim && lim > 0 ? lim : null,
    });
    setNewCatName('');
    setNewCatLimit('');
    flashMsg('Category added');
  };

  const handleAddPaymentMethod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPmName.trim()) return;
    onSavePaymentMethod({
      id: `pm_${Date.now()}`,
      name: newPmName.trim(),
      iconKey: newPmIcon,
      archived: false,
    });
    setNewPmName('');
    flashMsg('Payment method added');
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinDraft.length !== pinLength || !/^\d+$/.test(pinDraft)) {
      flashMsg(`PIN must be exactly ${pinLength} digits`);
      return;
    }
    const salt = createRandomSalt();
    const hash = await hashPin(pinDraft, salt);
    onUpdateSecurity({
      pinEnabled: true,
      pinLength,
      pinSalt: salt,
      pinHash: hash,
    });
    setPinDraft('');
    flashMsg(`${pinLength}-digit PIN protection enabled`);
  };

  const handleEnableBiometric = async () => {
    if (!isWebAuthnSupported()) {
      flashMsg('Biometric WebAuthn is not supported in this browser');
      return;
    }
    const credId = await registerBiometricCredential();
    if (credId) {
      onUpdateSecurity({
        biometricEnabled: true,
        credentialId: credId,
      });
      flashMsg('Device fingerprint / biometric unlock registered');
    } else {
      flashMsg('Biometric setup cancelled or unavailable on this device');
    }
  };

  const handleDownloadJson = () => {
    const raw = onExportBackup();
    const blob = new Blob([raw], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slatetap-backup-${toLocalDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const csv = exportExpensesToCsv(expenses, categories, paymentMethods);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slatetap-all-expenses-${toLocalDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = onImportBackup(text);
    flashMsg(res.message);
    e.target.value = '';
  };

  const sortedCategories = [...categories].sort((a, b) => a.order - b.order);
  const sortedPaymentMethods = [...paymentMethods].sort((a, b) => a.order - b.order);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-6 pb-24 lg:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-50">Customize &amp; S24 FE Setup</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Budgets, categories, payment rails, security lock, and Android PWA trigger
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {statusMessage}
        </div>
      )}

      {/* 1. Samsung S24 FE Double-Press & Standalone Install Guide */}
      <section className="rounded-2xl border border-emerald-500/25 bg-[#0C0E12] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-50">
                Samsung S24 FE Standalone App &amp; Double-Press Power Trigger
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Runs standalone on Android via Chrome WebAPK — no Android Studio or .exe needed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenQuickEntry}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400 transition whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Test Quick Entry</span>
          </button>
        </div>

        <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside bg-black/50 rounded-xl p-4 border border-white/8">
          <li>
            Open SlateTap in <strong className="text-white">Chrome</strong> on your Galaxy S24 FE
            and tap <strong className="text-white">Install App</strong> (or Chrome menu{' '}
            <code className="font-mono-tabular text-emerald-300">⋮</code> →{' '}
            <strong className="text-white">Add to Home screen → Install</strong>).
          </li>
          <li>
            On your S24 FE, open{' '}
            <strong className="text-white">
              Settings → Advanced features → Side button
            </strong>
            .
          </li>
          <li>
            Under <strong className="text-white">Double press</strong>, choose{' '}
            <strong className="text-white">Open app</strong> and select{' '}
            <strong className="text-emerald-300">SlateTap</strong>.
          </li>
          <li>
            Enable <strong className="text-white">Launch straight into Quick Entry</strong> below so
            double-pressing the power button opens directly to the minimal keypad &amp; category
            screen.
          </li>
        </ol>

        <div className="text-[11px] text-slate-400">
          Direct Quick-Capture URL for Samsung Modes &amp; Routines:{' '}
          <code className="font-mono-tabular text-emerald-400">
            {typeof window !== 'undefined' ? `${window.location.origin}/?mode=quick` : '/?mode=quick'}
          </code>
        </div>
      </section>

      {/* 2. Quick-Entry Preferences */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">Quick-Entry Behavior</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              key: 'launchIntoQuickEntry' as const,
              title: 'Launch straight into Quick Entry',
              desc: 'Recommended when mapped to S24 FE double-press side button',
            },
            {
              key: 'quickEntryShowPayment' as const,
              title: 'Show payment rail strip',
              desc: 'Switch UPI, Cash, Credit/Debit, Bank on Quick Entry',
            },
            {
              key: 'quickEntryShowTags' as const,
              title: 'Show tags toggle on Quick Entry',
              desc: 'Keep off for an ultra-minimal Amount + Category screen',
            },
            {
              key: 'quickEntryShowNote' as const,
              title: 'Show note toggle on Quick Entry',
              desc: 'Optional merchant note button on the keypad screen',
            },
            {
              key: 'hapticsEnabled' as const,
              title: 'Haptic vibration on save',
              desc: 'Subtle tactile confirmation when logging an expense',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/40 p-3 cursor-pointer"
            >
              <div>
                <div className="text-xs font-medium text-slate-200">{item.title}</div>
                <div className="text-[11px] text-slate-500">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => onUpdateSettings({[item.key]: e.target.checked})}
                className="w-4 h-4 accent-emerald-500 shrink-0"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <label className="block">
            <span className="text-xs text-slate-400 block mb-1">Default Category</span>
            <select
              value={settings.defaultCategoryId}
              onChange={(e) => onUpdateSettings({defaultCategoryId: e.target.value})}
              className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              {sortedCategories
                .filter((c) => !c.archived)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-slate-400 block mb-1">Default Payment Method</span>
            <select
              value={settings.defaultPaymentMethodId}
              onChange={(e) => onUpdateSettings({defaultPaymentMethodId: e.target.value})}
              className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              {sortedPaymentMethods
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </section>

      {/* 3. Budgets & Currency */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">Monthly Budget &amp; Currency</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs text-slate-400 block mb-1">
              Overall Monthly Budget ({settings.currencySymbol})
            </span>
            <input
              type="number"
              min="0"
              placeholder="No limit"
              value={settings.monthlyBudget ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                onUpdateSettings({monthlyBudget: v ? parseFloat(v) : null});
              }}
              className="w-full min-h-[44px] rounded-xl border border-white/10 bg-black px-3 text-sm font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">
              Triggers alerts automatically at 80% and 100%.
            </span>
          </label>

          <div>
            <span className="text-xs text-slate-400 block mb-1">Currency &amp; Format</span>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {CURRENCY_PRESETS.map((cp) => (
                <button
                  key={cp.symbol}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      currencySymbol: cp.symbol,
                      numberFormat: cp.format,
                    })
                  }
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium ${
                    settings.currencySymbol === cp.symbol
                      ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/10 bg-black text-slate-300'
                  }`}
                >
                  {cp.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                maxLength={4}
                value={settings.currencySymbol}
                onChange={(e) => onUpdateSettings({currencySymbol: e.target.value || '₹'})}
                placeholder="Symbol"
                className="min-h-[38px] rounded-xl border border-white/10 bg-black px-2.5 text-xs text-white"
              />
              <select
                value={settings.numberFormat}
                onChange={(e) =>
                  onUpdateSettings({numberFormat: e.target.value as 'en-IN' | 'en-US'})
                }
                className="min-h-[38px] rounded-xl border border-white/10 bg-black px-2 text-xs text-white"
              >
                <option value="en-IN">1,00,000 (IN)</option>
                <option value="en-US">100,000 (Intl)</option>
              </select>
              <select
                value={String(settings.decimals)}
                onChange={(e) =>
                  onUpdateSettings({decimals: Number(e.target.value) as 0 | 2})
                }
                className="min-h-[38px] rounded-xl border border-white/10 bg-black px-2 text-xs text-white"
              >
                <option value="0">0 decimals</option>
                <option value="2">2 decimals</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Categories & Category Limits */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">
          Categories &amp; Category Limits
        </h2>

        <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category name"
            className="sm:col-span-4 min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
          <select
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className="sm:col-span-3 min-h-[42px] rounded-xl border border-white/10 bg-black px-2.5 text-xs text-white"
          >
            {CATEGORY_ICON_OPTIONS.map((ic) => (
              <option key={ic.key} value={ic.key}>
                {ic.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            value={newCatLimit}
            onChange={(e) => setNewCatLimit(e.target.value)}
            placeholder={`Limit (${settings.currencySymbol})`}
            className="sm:col-span-3 min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs font-mono-tabular text-white"
          />
          <button
            type="submit"
            className="sm:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 text-black text-xs font-semibold hover:bg-emerald-400 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
          <div className="sm:col-span-12 flex items-center gap-1.5 pt-1">
            {CATEGORY_COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewCatColor(hex)}
                className={`w-6 h-6 rounded-full border-2 transition ${
                  newCatColor === hex ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{backgroundColor: hex}}
                aria-label={`Pick color ${hex}`}
              />
            ))}
          </div>
        </form>

        <div className="divide-y divide-white/6 border border-white/8 rounded-xl overflow-hidden bg-black/40">
          {sortedCategories.map((cat, idx) => (
            <div
              key={cat.id}
              className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 ${
                cat.archived ? 'opacity-45' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{backgroundColor: `${cat.colorHex}20`, color: cat.colorHex}}
                >
                  <DynamicIcon name={cat.iconKey} className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-medium text-slate-200 truncate">
                  {cat.name}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  placeholder="No limit"
                  value={cat.monthlyLimit ?? ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    onSaveCategory({
                      ...cat,
                      monthlyLimit: v ? parseFloat(v) : null,
                    });
                  }}
                  className="w-24 min-h-[34px] rounded-lg border border-white/10 bg-black px-2 text-xs font-mono-tabular text-slate-200"
                  aria-label={`${cat.name} monthly limit`}
                />
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onMoveCategory(cat.id, -1)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-white/8 text-slate-400 hover:text-white disabled:opacity-30"
                  aria-label="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === sortedCategories.length - 1}
                  onClick={() => onMoveCategory(cat.id, 1)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-white/8 text-slate-400 hover:text-white disabled:opacity-30"
                  aria-label="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSaveCategory({...cat, archived: !cat.archived})}
                  className="min-h-[34px] px-2.5 rounded-lg border border-white/8 text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                >
                  <Archive className="w-3 h-3" />
                  <span>{cat.archived ? 'Restore' : 'Hide'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Payment Methods & Custom Tags */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 mb-3">Payment Methods</h2>
          <form onSubmit={handleAddPaymentMethod} className="flex flex-wrap gap-2 mb-3">
            <input
              type="text"
              value={newPmName}
              onChange={(e) => setNewPmName(e.target.value)}
              placeholder="Add custom method (e.g. RuPay UPI, Wallet)"
              className="flex-1 min-w-[180px] min-h-[40px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
            <select
              value={newPmIcon}
              onChange={(e) => setNewPmIcon(e.target.value)}
              className="min-h-[40px] rounded-xl border border-white/10 bg-black px-2.5 text-xs text-white"
            >
              {PAYMENT_ICON_OPTIONS.map((po) => (
                <option key={po.key} value={po.key}>
                  {po.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-black text-xs font-semibold hover:bg-emerald-400 transition"
            >
              Add Method
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {sortedPaymentMethods.map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => onSavePaymentMethod({...pm, archived: !pm.archived})}
                className={`min-h-[38px] inline-flex items-center gap-2 rounded-xl border px-3 text-xs transition ${
                  pm.archived
                    ? 'border-white/5 bg-black/20 text-slate-500 line-through'
                    : 'border-white/10 bg-black/50 text-slate-200 hover:border-white/25'
                }`}
                title="Tap to hide or restore"
              >
                <DynamicIcon name={pm.iconKey} className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pm.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-white/8">
          <h2 className="text-sm font-semibold text-slate-100 mb-3">Custom Tags</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTag.trim()) return;
              onAddTag(newTag);
              setNewTag('');
            }}
            className="flex gap-2 mb-3"
          >
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Add custom tag..."
              className="flex-1 min-h-[40px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-white/10 text-xs font-medium text-white hover:bg-white/20 transition"
            >
              Add Tag
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-xs text-slate-300"
              >
                <span>{t}</span>
                <button
                  type="button"
                  onClick={() => onRemoveTag(t)}
                  className="text-slate-500 hover:text-rose-400"
                  aria-label={`Remove tag ${t}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Data Protection (PIN & Biometrics) */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Data Protection (PIN &amp; Biometric Lock)
            </h2>
          </div>
          {settings.security.pinEnabled && (
            <button
              type="button"
              onClick={onLockNow}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-black px-3 text-xs font-medium text-slate-200 hover:border-emerald-500/40"
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Lock Now</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSetPin} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <select
            value={pinLength}
            onChange={(e) => setPinLength(Number(e.target.value) as 4 | 6)}
            className="sm:col-span-3 min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white"
          >
            <option value={4}>4-digit PIN</option>
            <option value={6}>6-digit PIN</option>
          </select>
          <input
            type="password"
            inputMode="numeric"
            maxLength={pinLength}
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
            placeholder={
              settings.security.pinEnabled
                ? `Enter new ${pinLength}-digit PIN to change`
                : `Enter ${pinLength}-digit PIN`
            }
            className="sm:col-span-6 min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="sm:col-span-3 min-h-[42px] rounded-xl bg-emerald-500 text-black text-xs font-semibold hover:bg-emerald-400 transition"
          >
            {settings.security.pinEnabled ? 'Update PIN' : 'Enable PIN'}
          </button>
        </form>

        {settings.security.pinEnabled && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleEnableBiometric}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                <Fingerprint className="w-4 h-4" />
                <span>
                  {settings.security.biometricEnabled
                    ? 'Biometric Unlock Active (Re-register)'
                    : 'Enable S24 FE Fingerprint Unlock'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSecurity({
                    pinEnabled: false,
                    pinHash: '',
                    pinSalt: '',
                    biometricEnabled: false,
                    credentialId: undefined,
                  })
                }
                className="min-h-[40px] rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition"
              >
                Disable Lock
              </button>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/40 p-3 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-200">
                  Allow Quick Entry without unlocking Insights
                </div>
                <div className="text-[11px] text-slate-500">
                  Log expenses fast via power-button shortcut while keeping history locked
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.security.allowQuickEntryBypass}
                onChange={(e) =>
                  onUpdateSecurity({allowQuickEntryBypass: e.target.checked})
                }
                className="w-4 h-4 accent-emerald-500 shrink-0"
              />
            </label>
          </div>
        )}
      </section>

      {/* 7. Data Backup & Reset */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">
          Offline Data Backup &amp; Portability
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black px-3.5 text-xs font-medium text-slate-200 hover:border-white/25 transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black px-3.5 text-xs font-medium text-slate-200 hover:border-white/25 transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Full JSON Backup</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black px-3.5 text-xs font-medium text-slate-200 hover:border-white/25 transition"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>Import JSON Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              onLoadSampleData();
              flashMsg('Loaded sample Indian spending month');
            }}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black px-3.5 text-xs font-medium text-slate-200 hover:border-white/25 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>Load Sample Month</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All Expenses</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllExpenses();
                  setConfirmClear(false);
                  flashMsg('All expenses cleared');
                }}
                className="min-h-[42px] rounded-xl bg-rose-500 px-3.5 text-xs font-semibold text-white"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[42px] rounded-xl border border-white/10 px-3 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
