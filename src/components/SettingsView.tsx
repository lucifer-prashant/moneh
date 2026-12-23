import React, {useRef, useState} from 'react';
import {ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronRight, Plus, X} from 'lucide-react';
import {CATEGORY_COLOR_SWATCHES} from '../data/defaults';
import {AppSettings, Category, Expense, Payee, PaymentMethod} from '../types/expense';
import {
  createRandomSalt,
  exportExpensesToCsv,
  formatCurrency,
  formatDateFriendly,
  hashPin,
  isWebAuthnSupported,
  registerBiometricCredential,
  toLocalDateKey,
} from '../utils/formatters';
import {LAST_BACKUP_KEY} from '../utils/autoBackup';
import {isNativeApp, persist, saveTextFile} from '../utils/platform';
import {NativeStatus, SlateTap} from '../utils/native';
import {useScreenState} from '../utils/screenState';
import {CaptureSettings} from './CaptureSettings';
import {CATEGORY_ICON_OPTIONS, DynamicIcon} from './IconPicker';
import {PayeeSheet} from './PayeeSheet';
import {
  CategoryIcon,
  Chip,
  Field,
  fieldClass,
  primaryButton,
  quietButton,
  Sheet,
  Toggle,
} from './ui';

const CURRENCIES = [
  {symbol: '₹', format: 'en-IN' as const},
  {symbol: '$', format: 'en-US' as const},
  {symbol: '€', format: 'en-US' as const},
  {symbol: '£', format: 'en-US' as const},
];

interface SettingsViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateSecurity: (patch: Partial<AppSettings['security']>) => void;
  onSaveCategory: (category: Omit<Category, 'order'>) => void;
  onMoveCategory: (id: string, dir: -1 | 1) => void;
  onSavePaymentMethod: (method: Omit<PaymentMethod, 'order'>) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onExportBackup: () => string;
  onImportBackup: (raw: string) => {ok: boolean; message: string};
  payees: Payee[];
  duplicateCount: number;
  onOpenDuplicates: () => void;
  onSeparatePayee: (payee: Payee, key: string) => void;
  native: NativeStatus | null;
  onNativeChange: () => void;
  onSavePayee: (payee: Payee) => void;
  onForgetPayee: (key: string) => void;
  onOpenSalary: () => void;
  onLoadSampleData: () => void;
  onClearAllExpenses: () => void;
  onClose: () => void;
}

const Section: React.FC<{title: string; children: React.ReactNode}> = ({title, children}) => (
  <section className="border-t border-white/10 py-6">
    <h2 className="mb-3 text-base font-semibold">{title}</h2>
    {children}
  </section>
);

export const SettingsView: React.FC<SettingsViewProps> = (props) => {
  const {expenses, categories, paymentMethods, tags, settings, onUpdateSettings} = props;
  const {security} = settings;
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [newMethod, setNewMethod] = useState('');
  const [newTag, setNewTag] = useState('');
  const [pin, setPin] = useState('');
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const [editingPayee, setEditingPayee] = useState<Payee | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem(LAST_BACKUP_KEY));

  const sortedCategories = [...categories].sort((a, b) => a.order - b.order);
  const today = toLocalDateKey(new Date());

  const savePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length !== 4 && pin.length !== 6) return;
    const pinSalt = createRandomSalt();
    props.onUpdateSecurity({
      pinEnabled: true,
      pinLength: pin.length as 4 | 6,
      pinSalt,
      pinHash: await hashPin(pin, pinSalt),
    });
    setPin('');
    setMessage('PIN lock is on.');
  };

  const setUpFingerprint = async () => {
    const credentialId = await registerBiometricCredential();
    if (credentialId) props.onUpdateSecurity({biometricEnabled: true, credentialId});
    setMessage(credentialId ? 'Fingerprint unlock is on.' : 'Fingerprint setup did not finish.');
  };

  const backUp = async () => {
    const done = await saveTextFile(
      `slatetap-backup-${today}.json`,
      props.onExportBackup(),
      'application/json',
    );
    if (!done) return;
    persist(LAST_BACKUP_KEY, today);
    setLastBackup(today);
  };

  return (
    <div className="px-4 pb-10">
      <div className="sticky top-0 z-10 -mx-4 flex items-center gap-1 bg-black px-2 pt-2 pb-2">
        <button
          type="button"
          aria-label="Back"
          onClick={props.onClose}
          className="flex h-12 w-12 items-center justify-center text-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-semibold">Settings</h1>
      </div>

      <section className="pb-6 pt-2">
        <button
          type="button"
          onClick={props.onOpenSalary}
          className="flex min-h-[64px] w-full items-center justify-between rounded-xl bg-[#14181F] px-4 text-left"
        >
          <span className="text-base">Salary</span>
          <span className="flex items-center gap-2 text-slate-300">
            <span className="num text-lg font-semibold">
              {settings.salary ? formatCurrency(settings.salary.amount, settings) : 'Not set'}
            </span>
            <ChevronRight className="h-4 w-4" />
          </span>
        </button>
      </section>

      {props.native && (
        <Section title="HDFC payments">
          <CaptureSettings native={props.native} onChange={props.onNativeChange} />
        </Section>
      )}

      {props.payees.length > 0 && (
        <FoldedSection title="People and shops" summary={String(props.payees.length)}>
          {props.duplicateCount > 0 && (
            <button
              type="button"
              onClick={props.onOpenDuplicates}
              className="mb-2 flex min-h-[48px] w-full items-center justify-between rounded-xl bg-[#14181F] px-4 text-sm font-semibold text-amber-300"
            >
              {props.duplicateCount} filed two ways
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          <ul>
            {[...props.payees]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((p) => {
                const category = categories.find((c) => c.id === p.categoryId);
                return (
                  <li key={p.key}>
                    <button
                      type="button"
                      onClick={() => setEditingPayee(p)}
                      className="flex min-h-[56px] w-full items-center gap-3 text-left"
                    >
                      <CategoryIcon category={category} />
                      <span className="min-w-0 flex-1 truncate text-base">{p.name}</span>
                      <span className="text-sm text-slate-400">
                        {p.ask ? 'Ask' : category?.name}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </FoldedSection>
      )}

      <FoldedSection
        title="Categories"
        summary={String(categories.filter((c) => !c.archived).length)}
      >
        <ul>
          {sortedCategories.map((c, i) => (
            <li key={c.id} className="flex items-center">
              <button
                type="button"
                onClick={() => setEditing(c)}
                className={`flex min-h-[56px] min-w-0 flex-1 items-center gap-3 text-left ${c.archived ? 'opacity-45' : ''}`}
              >
                <CategoryIcon category={c} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base">{c.name}</span>
                  {(c.archived || !!c.monthlyLimit) && (
                    <span className="num block text-[13px] text-slate-500">
                      {c.archived
                        ? 'Hidden'
                        : `${settings.currencySymbol}${c.monthlyLimit!.toLocaleString(settings.numberFormat)} limit`}
                    </span>
                  )}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Move ${c.name} up`}
                disabled={i === 0}
                onClick={() => props.onMoveCategory(c.id, -1)}
                className="flex h-12 w-10 items-center justify-center text-slate-400 disabled:opacity-20"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Move ${c.name} down`}
                disabled={i === sortedCategories.length - 1}
                onClick={() => props.onMoveCategory(c.id, 1)}
                className="flex h-12 w-10 items-center justify-center text-slate-400 disabled:opacity-20"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className={`${quietButton} mt-2 inline-flex items-center gap-1.5`}
        >
          <Plus className="h-4 w-4 text-emerald-400" />
          Add category
        </button>
      </FoldedSection>

      <FoldedSection
        title="Ways you pay"
        summary={paymentMethods.find((p) => p.id === settings.defaultPaymentMethodId)?.name ?? ''}
      >
        <ul>
          {[...paymentMethods]
            .sort((a, b) => a.order - b.order)
            .map((p) => {
              const isDefault = p.id === settings.defaultPaymentMethodId;
              return (
                <li key={p.id} className="flex min-h-[48px] items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={p.archived}
                    onClick={() => onUpdateSettings({defaultPaymentMethodId: p.id})}
                    className={`min-h-[48px] flex-1 text-left text-base ${p.archived ? 'text-slate-600' : ''}`}
                  >
                    {p.name}
                    {isDefault && <span className="ml-2 text-sm text-emerald-400">Default</span>}
                  </button>
                  {!isDefault && (
                    <button
                      type="button"
                      onClick={() => props.onSavePaymentMethod({...p, archived: !p.archived})}
                      className="min-h-[48px] px-2 text-sm text-slate-400"
                    >
                      {p.archived ? 'Show' : 'Hide'}
                    </button>
                  )}
                </li>
              );
            })}
        </ul>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newMethod.trim()) return;
            props.onSavePaymentMethod({
              id: `pm_${Date.now()}`,
              name: newMethod.trim(),
              iconKey: 'wallet',
              archived: false,
            });
            setNewMethod('');
          }}
        >
          <input
            aria-label="New way to pay"
            value={newMethod}
            onChange={(e) => setNewMethod(e.target.value)}
            placeholder="Add another"
            className={fieldClass}
          />
          <button type="submit" className={quietButton}>
            Add
          </button>
        </form>
      </FoldedSection>

      <FoldedSection title="Tags" summary={String(tags.length)}>
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <button
              key={t}
              type="button"
              aria-label={`Remove tag ${t}`}
              onClick={() => props.onRemoveTag(t)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#14181F] px-3.5 text-sm text-slate-200"
            >
              {t}
              <X className="h-3.5 w-3.5 text-slate-500" />
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            props.onAddTag(newTag);
            setNewTag('');
          }}
        >
          <input
            aria-label="New tag"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="Add a tag"
            className={fieldClass}
          />
          <button type="submit" className={quietButton}>
            Add
          </button>
        </form>
      </FoldedSection>

      <FoldedSection title="PIN lock" summary={security.pinEnabled ? 'On' : 'Off'}>
        <form onSubmit={savePin} className="flex gap-2">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            aria-label="New PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder={security.pinEnabled ? 'New PIN' : '4 or 6 digits'}
            className={fieldClass}
          />
          <button
            type="submit"
            disabled={pin.length !== 4 && pin.length !== 6}
            className={`${quietButton} shrink-0 disabled:opacity-40`}
          >
            {security.pinEnabled ? 'Change' : 'Turn on'}
          </button>
        </form>
        {security.pinEnabled && (
          <div className="mt-3">
            <Toggle
              label="Add expenses without the PIN"
              checked={security.allowQuickEntryBypass}
              onChange={(allowQuickEntryBypass) => props.onUpdateSecurity({allowQuickEntryBypass})}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {/* Android's in-app web view has no fingerprint support for pages. */}
              {!isNativeApp && isWebAuthnSupported() && !security.biometricEnabled && (
                <button type="button" onClick={setUpFingerprint} className={quietButton}>
                  Use fingerprint
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  props.onUpdateSecurity({
                    pinEnabled: false,
                    pinHash: '',
                    pinSalt: '',
                    biometricEnabled: false,
                    credentialId: undefined,
                  })
                }
                className={quietButton}
              >
                Turn off PIN
              </button>
            </div>
          </div>
        )}
      </FoldedSection>

      <FoldedSection title="Currency" summary={settings.currencySymbol}>
        <div className="flex flex-wrap gap-2">
          {CURRENCIES.map((c) => (
            <Chip
              key={c.symbol}
              active={settings.currencySymbol === c.symbol}
              onClick={() => onUpdateSettings({currencySymbol: c.symbol, numberFormat: c.format})}
            >
              {c.symbol}
            </Chip>
          ))}
        </div>
      </FoldedSection>

      <section className="border-t border-white/10 py-3">
        <Toggle
          label="Heads-up alerts"
          checked={settings.headsUps !== false}
          onChange={(headsUps) => onUpdateSettings({headsUps})}
        />
        <Toggle
          label="Vibrate when saving"
          checked={settings.hapticsEnabled}
          onChange={(hapticsEnabled) => onUpdateSettings({hapticsEnabled})}
        />
        <Toggle
          label="Show paise and cents"
          checked={settings.decimals === 2}
          onChange={(on) => onUpdateSettings({decimals: on ? 2 : 0})}
        />
      </section>

      <Section title="Backup">
        <p className="mb-3 text-sm text-slate-400">
          {lastBackup ? `Last backup: ${formatDateFriendly(lastBackup)}` : 'No backup yet'}
          {isNativeApp && lastBackup && ', in Documents/SlateTap'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={backUp} className={quietButton}>
            Back up
          </button>
          <button type="button" onClick={() => fileInput.current?.click()} className={quietButton}>
            Restore
          </button>
          <button
            type="button"
            onClick={() =>
              void saveTextFile(
                `slatetap-expenses-${today}.csv`,
                exportExpensesToCsv(expenses, categories, paymentMethods),
                'text/csv',
              )
            }
            className={quietButton}
          >
            Export for Excel
          </button>
          {/* The sample replaces every expense, so only offer it when there are none. */}
          {expenses.length === 0 && (
            <button type="button" onClick={props.onLoadSampleData} className={quietButton}>
              Try sample data
            </button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          aria-label="Backup file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) setPendingImport(await file.text());
          }}
        />
      </Section>

      {isNativeApp && (
        <Section title="Home screen">
          <button type="button" onClick={() => void SlateTap.addWidget()} className={quietButton}>
            Add widget
          </button>
        </Section>
      )}

      {expenses.length > 0 && (
        <button
          type="button"
          onClick={() => setConfirmClear(true)}
          className="flex min-h-[52px] w-full items-center justify-between border-t border-white/10 text-base text-rose-400"
        >
          Delete all expenses
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {message && (
        <Sheet title={message} onClose={() => setMessage('')}>
          <button type="button" onClick={() => setMessage('')} className={primaryButton}>
            OK
          </button>
        </Sheet>
      )}

      {pendingImport !== null && (
        <Sheet title="Restore this backup?" onClose={() => setPendingImport(null)}>
          <p className="mb-5 text-base text-slate-300">
            It replaces everything in the app now, including {expenses.length}{' '}
            {expenses.length === 1 ? 'expense' : 'expenses'}.
          </p>
          <button
            type="button"
            onClick={() => {
              setMessage(props.onImportBackup(pendingImport).message);
              setPendingImport(null);
            }}
            className={primaryButton}
          >
            Restore
          </button>
        </Sheet>
      )}

      {confirmClear && (
        <Sheet title="Delete all expenses?" onClose={() => setConfirmClear(false)}>
          <p className="mb-5 text-base text-slate-300">
            This removes {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'} and
            cannot be undone. Categories, bills and settings stay.
          </p>
          <button
            type="button"
            onClick={() => {
              props.onClearAllExpenses();
              setConfirmClear(false);
            }}
            className="min-h-[52px] w-full rounded-xl bg-rose-500 text-base font-semibold text-white"
          >
            Delete all
          </button>
        </Sheet>
      )}

      {editingPayee && (
        <PayeeSheet
          payee={editingPayee}
          categories={categories}
          onSave={(payee) => {
            props.onSavePayee(payee);
            setEditingPayee(null);
          }}
          onForget={() => {
            props.onForgetPayee(editingPayee.key);
            setEditingPayee(null);
          }}
          onSeparate={(key) => {
            props.onSeparatePayee(editingPayee, key);
            setEditingPayee(null);
          }}
          onClose={() => setEditingPayee(null)}
        />
      )}

      {editing && (
        <CategorySheet
          category={editing === 'new' ? null : editing}
          currencySymbol={settings.currencySymbol}
          onSave={(category) => {
            props.onSaveCategory(category);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

/** A section you rarely need, closed until you tap it. */
const FoldedSection: React.FC<{title: string; summary: string; children: React.ReactNode}> = ({
  title,
  summary,
  children,
}) => {
  const [open, setOpen] = useScreenState(`open ${title}`, false);
  return (
    <section className="border-t border-white/10">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-[60px] w-full items-center justify-between gap-4 text-left font-sans text-base"
        >
          {title}
          <span className="flex items-center gap-2 text-slate-400">
            {summary}
            <ChevronDown className={`h-4 w-4 ${open ? 'rotate-180' : ''}`} />
          </span>
        </button>
      </h2>
      {open && <div className="pb-5">{children}</div>}
    </section>
  );
};

const CategorySheet: React.FC<{
  category: Category | null;
  currencySymbol: string;
  onSave: (category: Omit<Category, 'order'>) => void;
  onClose: () => void;
}> = ({category, currencySymbol, onSave, onClose}) => {
  const [name, setName] = useState(category?.name ?? '');
  const [limit, setLimit] = useState(category?.monthlyLimit ? String(category.monthlyLimit) : '');
  const [iconKey, setIconKey] = useState(category?.iconKey ?? 'tag');
  const [colorHex, setColorHex] = useState(category?.colorHex ?? CATEGORY_COLOR_SWATCHES[0]);
  const [visible, setVisible] = useState(!category?.archived);

  return (
    <Sheet title={category ? 'Edit category' : 'New category'} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const parsed = parseFloat(limit);
          onSave({
            id: category?.id ?? `cat_${Date.now()}`,
            name: name.trim(),
            iconKey,
            colorHex,
            archived: !visible,
            monthlyLimit: parsed > 0 ? parsed : null,
          });
        }}
      >
        <Field label="Name">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <Field label={`Monthly limit (${currencySymbol})`}>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            placeholder="No limit"
            className={fieldClass}
          />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm text-slate-400">Icon</span>
          <div className="grid grid-cols-6 gap-2">
            {CATEGORY_ICON_OPTIONS.map((o) => (
              <button
                key={o.key}
                type="button"
                aria-label={o.label}
                aria-pressed={iconKey === o.key}
                onClick={() => setIconKey(o.key)}
                className={`flex h-12 items-center justify-center rounded-xl ${
                  iconKey === o.key ? 'bg-white text-black' : 'bg-[#14181F] text-slate-300'
                }`}
              >
                <DynamicIcon name={o.key} className="h-5 w-5" />
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1.5 block text-sm text-slate-400">Color</span>
          <div className="grid grid-cols-5 gap-2">
            {CATEGORY_COLOR_SWATCHES.map((hex, i) => (
              <button
                key={hex}
                type="button"
                aria-label={`Color ${i + 1}`}
                aria-pressed={colorHex === hex}
                onClick={() => setColorHex(hex)}
                className={`h-11 rounded-xl ${colorHex === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0C0E12]' : ''}`}
                style={{backgroundColor: hex}}
              />
            ))}
          </div>
        </div>
        {category && (
          <Toggle label="Show on the Add screen" checked={visible} onChange={setVisible} />
        )}
        <button type="submit" disabled={!name.trim()} className={primaryButton}>
          Save category
        </button>
      </form>
    </Sheet>
  );
};
