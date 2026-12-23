import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {App as NativeApp} from '@capacitor/app';
import {CalendarCheck, ChartNoAxesColumn, History, Plus} from 'lucide-react';
import {AddView} from './components/AddView';
import {BillsView} from './components/BillsView';
import {HistoryFilter, HistoryView, NO_FILTER} from './components/HistoryView';
import {MonthView} from './components/MonthView';
import {SecurityGate} from './components/SecurityGate';
import {PlanSheet, SalaryInSheet, SalarySetupSheet} from './components/SalarySheets';
import {SettingsView} from './components/SettingsView';
import {SortSheet} from './components/SortSheet';
import {EmailsSheet} from './components/CaptureSettings';
import {useExpenseStore} from './hooks/useExpenseStore';
import {AppTab} from './types/expense';
import {backUpToday} from './utils/autoBackup';
import {goBack, useBackHandler} from './utils/backStack';
import {toLocalDateKey} from './utils/formatters';
import {makeSnapshot, NativeStatus, ReadEmail, SlateTap} from './utils/native';
import {makePlan} from './utils/plan';
import {isNativeApp} from './utils/platform';

// Coming back after this long counts as opening the app again.
const REOPEN_AFTER_MS = 60000;

const TABS: Array<{id: AppTab; label: string; Icon: typeof Plus}> = [
  {id: 'add', label: 'Add', Icon: Plus},
  {id: 'history', label: 'History', Icon: History},
  {id: 'month', label: 'Month', Icon: ChartNoAxesColumn},
  {id: 'bills', label: 'Bills', Icon: CalendarCheck},
];

export default function App() {
  const store = useExpenseStore();
  const {settings, todayKey, setIsUnlocked, dismissUndo} = store;
  const [tab, setTab] = useState<AppTab>('add');
  const [showSettings, setShowSettings] = useState(false);
  const [filter, setFilter] = useState<HistoryFilter>(NO_FILTER);
  const scroller = useRef<HTMLElement>(null);

  const {pinEnabled, allowQuickEntryBypass} = settings.security;
  const locked = pinEnabled && !store.isUnlocked;
  const showGate = locked && !(tab === 'add' && !showSettings && allowQuickEntryBypass);

  const [sheet, setSheet] = useState<'sort' | 'salary' | 'salary-in' | 'plan' | null>(null);
  const [emails, setEmails] = useState<ReadEmail[] | null>(null);
  const [native, setNative] = useState<NativeStatus | null>(null);
  const closeSheet = () => setSheet(null);

  const {expenses, categories, payees, unsorted, incomes, recurringRules} = store;
  const plan = useMemo(
    () => makePlan({settings, incomes, expenses, unsorted, rules: recurringRules, todayKey}),
    [settings, incomes, expenses, unsorted, recurringRules, todayKey]
  );
  const spentToday = useMemo(
    () =>
      expenses
        .filter((e) => toLocalDateKey(e.timestamp) === todayKey)
        .reduce((sum, e) => sum + e.amount, 0),
    [expenses, todayKey]
  );

  // Android: take in what was captured, then hand back what the widget and reminders need.
  const {takeCaptures, exportFullBackup} = store;
  const readUpTo = useRef(0);
  const refreshNative = useCallback(async () => {
    if (isNativeApp) setNative(await SlateTap.status());
  }, []);

  useEffect(() => {
    if (!isNativeApp) return;
    let running = Promise.resolve();
    const drain = () => {
      running = running
        .then(async () => {
          const {ops} = await SlateTap.pending();
          const fresh = ops.filter((op) => op.seq > readUpTo.current);
          if (fresh.length > 0) {
            await takeCaptures(fresh);
            readUpTo.current = fresh[fresh.length - 1].seq;
            await SlateTap.sync({readUpTo: readUpTo.current});
          }
          await refreshNative();
        })
        .catch((e) => console.error('Could not take in payments', e));
    };
    const onVisible = () => {
      if (document.hidden) return;
      drain();
      void SlateTap.checkMail();
    };
    drain();
    void SlateTap.checkMail();
    document.addEventListener('visibilitychange', onVisible);
    const capture = SlateTap.addListener('capture', drain);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void capture.then((handle) => handle.remove());
    };
  }, [takeCaptures, refreshNative]);

  useEffect(() => {
    if (!isNativeApp) return;
    const timer = window.setTimeout(() => {
      const snapshot = makeSnapshot({
        categories,
        payees,
        expenses,
        rules: recurringRules,
        settings,
        plan,
        todayKey,
      });
      void SlateTap.sync({snapshot});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [categories, payees, expenses, recurringRules, settings, plan, todayKey]);

  useEffect(() => {
    if (!isNativeApp || expenses.length === 0) return;
    const timer = window.setTimeout(() => void backUpToday(todayKey, exportFullBackup), 3000);
    return () => window.clearTimeout(timer);
  }, [todayKey, expenses.length, exportFullBackup]);

  const openTab = useCallback((next: AppTab) => {
    setTab(next);
    setShowSettings(false);
    scroller.current?.scrollTo(0, 0);
  }, []);

  const openHistory = (patch: Partial<HistoryFilter>) => {
    setFilter({...NO_FILTER, ...patch});
    openTab('history');
  };

  useEffect(() => {
    if (!store.undoState) return;
    const timer = window.setTimeout(dismissUndo, 6000);
    return () => window.clearTimeout(timer);
  }, [store.undoState, dismissUndo]);

  // Android keeps the app in memory, so reopen it on Add, locked again if there is a PIN.
  const hiddenAt = useRef(0);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current && Date.now() - hiddenAt.current >= REOPEN_AFTER_MS) {
        if (pinEnabled) setIsUnlocked(false);
        openTab('add');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pinEnabled, setIsUnlocked, openTab]);

  // Screens opened from a notification or the widget.
  useEffect(() => {
    if (!isNativeApp) return;
    const listener = SlateTap.addListener('open', ({screen}) => {
      if (screen === 'sort') {
        openTab('history');
        setSheet('sort');
      } else if (screen === 'salary') {
        openTab('month');
        setSheet('salary-in');
      } else if (screen === 'settings') {
        setShowSettings(true);
      } else if (screen === 'history' || screen === 'month' || screen === 'bills' || screen === 'add') {
        openTab(screen);
      }
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [openTab]);

  useBackHandler(() => openTab('add'), tab !== 'add');
  useEffect(() => {
    if (!isNativeApp) return;
    const listener = NativeApp.addListener('backButton', () => {
      if (!goBack()) void NativeApp.minimizeApp();
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, []);

  if (showGate) {
    return (
      <SecurityGate
        security={settings.security}
        onUnlock={() => setIsUnlocked(true)}
        onBypassToQuickEntry={allowQuickEntryBypass ? () => openTab('add') : undefined}
      />
    );
  }

  const showUndo = store.undoState && (tab !== 'add' || store.undoState.expense.payeeKey) && !showSettings;
  const notice = locked
    ? null
    : native?.needsSignIn
      ? {text: 'Reconnect Gmail', onClick: () => setShowSettings(true)}
      : unsorted.length > 0
        ? {
            text: `${unsorted.length} ${unsorted.length === 1 ? 'payment' : 'payments'} to sort`,
            onClick: () => setSheet('sort'),
          }
        : plan?.salaryDue
          ? {text: 'Salary in?', onClick: () => setSheet('salary-in')}
          : native && native.unreadable > 0
            ? {
                text: `${native.unreadable} HDFC ${native.unreadable === 1 ? 'email' : 'emails'} could not be read`,
                onClick: async () => {
                  setEmails((await SlateTap.mailLog()).emails);
                  await refreshNative();
                },
              }
            : null;

  return (
    <div className="mx-auto flex h-[100dvh] max-w-md flex-col bg-black pt-safe text-slate-50">
      <main ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        {showSettings ? (
          <SettingsView
            expenses={store.expenses}
            categories={store.categories}
            paymentMethods={store.paymentMethods}
            tags={store.tags}
            settings={settings}
            payees={payees}
            native={native}
            onNativeChange={refreshNative}
            onSavePayee={store.savePayee}
            onForgetPayee={store.forgetPayee}
            onOpenSalary={() => setSheet('salary')}
            onUpdateSettings={store.updateSettings}
            onUpdateSecurity={(patch) => {
              // Whoever just set the PIN is already in.
              if (patch.pinEnabled) setIsUnlocked(true);
              store.updateSecurity(patch);
            }}
            onSaveCategory={store.saveCategory}
            onMoveCategory={store.moveCategoryOrder}
            onSavePaymentMethod={store.savePaymentMethod}
            onAddTag={store.addTag}
            onRemoveTag={store.removeTag}
            onExportBackup={store.exportFullBackup}
            onImportBackup={store.importFullBackup}
            onLoadSampleData={store.loadSampleData}
            onClearAllExpenses={store.clearAllExpenses}
            onClose={() => setShowSettings(false)}
          />
        ) : tab === 'add' ? (
          <AddView
            categories={store.activeCategories}
            paymentMethods={store.activePaymentMethods}
            tags={store.tags}
            settings={settings}
            plan={plan}
            spentToday={spentToday}
            notice={notice}
            historyLocked={locked}
            onSave={store.addExpense}
            onUndo={store.performUndo}
            onOpenToday={() => openHistory({from: todayKey, to: todayKey})}
            onOpenPlan={() => setSheet('plan')}
            onOpenSettings={() => setShowSettings(true)}
          />
        ) : tab === 'history' ? (
          <HistoryView
            expenses={store.expenses}
            categories={store.categories}
            paymentMethods={store.paymentMethods}
            tags={store.tags}
            settings={settings}
            unsortedCount={unsorted.length}
            onSort={() => setSheet('sort')}
            filter={filter}
            onFilterChange={setFilter}
            onUpdate={store.updateExpense}
            onDelete={store.deleteExpense}
          />
        ) : tab === 'month' ? (
          <MonthView
            expenses={store.expenses}
            categories={store.categories}
            paymentMethods={store.paymentMethods}
            settings={settings}
            todayKey={todayKey}
            onOpenHistory={openHistory}
            incomes={incomes}
            plan={plan}
            onOpenPlan={() => setSheet('plan')}
            onSetSalary={() => setSheet('salary')}
          />
        ) : (
          <BillsView
            expenses={expenses}
            rules={store.recurringRules}
            dueRules={store.dueRecurringRules}
            categories={store.categories}
            paymentMethods={store.paymentMethods}
            settings={settings}
            todayKey={todayKey}
            onSaveRule={store.saveRecurringRule}
            onDeleteRule={store.deleteRecurringRule}
            onMarkPaid={store.markRecurringPaid}
            onSkip={store.skipRecurringThisMonth}
          />
        )}
      </main>

      {showUndo && (
        <div
          role="status"
          className="mx-4 mb-2 flex items-center justify-between rounded-xl bg-[#1A2029] pl-4 text-sm"
        >
          <span>{store.undoState?.label}</span>
          <button
            type="button"
            onClick={store.performUndo}
            className="min-h-[48px] px-4 font-semibold text-emerald-400"
          >
            Undo
          </button>
        </div>
      )}

      {sheet === 'sort' && (
        <SortSheet
          payments={unsorted}
          payees={payees}
          categories={store.activeCategories}
          settings={settings}
          onSort={(id, choice) => {
            store.sortPayment(id, choice);
            if (isNativeApp) void SlateTap.dismiss({id});
            if (unsorted.length === 1) closeSheet();
          }}
          onDismiss={(id) => {
            store.dismissPayment(id);
            if (isNativeApp) void SlateTap.dismiss({id});
            if (unsorted.length === 1) closeSheet();
          }}
          onClose={closeSheet}
        />
      )}
      {sheet === 'salary' && (
        <SalarySetupSheet
          settings={settings}
          needsOpening={incomes.length === 0}
          onSave={(salary, opening) => {
            store.updateSettings({salary, monthlyBudget: null});
            if (opening !== null) store.addIncome('opening', opening);
            closeSheet();
          }}
          onRemove={() => {
            store.updateSettings({salary: null});
            closeSheet();
          }}
          onClose={closeSheet}
        />
      )}
      {sheet === 'salary-in' && settings.salary && (
        <SalaryInSheet
          settings={settings}
          onConfirm={(amount) => {
            store.addIncome('salary', amount);
            closeSheet();
          }}
          onClose={closeSheet}
        />
      )}
      {sheet === 'plan' && plan && (
        <PlanSheet settings={settings} plan={plan} onClose={closeSheet} />
      )}
      {emails && <EmailsSheet emails={emails} onClose={() => setEmails(null)} />}

      {!showSettings && (
        <nav aria-label="Main" className="border-t border-white/10 pb-safe">
          <div className="grid h-14 grid-cols-4">
            {TABS.map(({id, label, Icon}) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? 'page' : undefined}
                onClick={() => {
                  if (id === 'history') setFilter(NO_FILTER);
                  openTab(id);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  tab === id ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
                {id === 'bills' && !locked && store.dueRecurringRules.length > 0 && (
                  <span className="absolute left-1/2 top-2 ml-2.5 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
