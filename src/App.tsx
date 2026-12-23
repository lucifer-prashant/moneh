import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {App as NativeApp} from '@capacitor/app';
import {CalendarCheck, ChartNoAxesColumn, History, Plus} from 'lucide-react';
import {AddView} from './components/AddView';
import {BillsView} from './components/BillsView';
import {HistoryFilter, HistoryView, NO_FILTER} from './components/HistoryView';
import {MonthView} from './components/MonthView';
import {SecurityGate} from './components/SecurityGate';
import {SettingsView} from './components/SettingsView';
import {useExpenseStore} from './hooks/useExpenseStore';
import {AppTab} from './types/expense';
import {computeBudgets} from './utils/analytics';
import {goBack, useBackHandler} from './utils/backStack';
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

  const budgets = useMemo(
    () => computeBudgets(store.expenses, store.categories, settings.monthlyBudget),
    [store.expenses, store.categories, settings.monthlyBudget, todayKey]
  );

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

  const undoFromSheet = store.undoState && tab !== 'add' && !showSettings;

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
            expenses={store.expenses}
            categories={store.activeCategories}
            paymentMethods={store.activePaymentMethods}
            tags={store.tags}
            settings={settings}
            budgets={budgets}
            todayKey={todayKey}
            historyLocked={locked}
            onSave={store.addExpense}
            onUndo={store.performUndo}
            onOpenToday={() => openHistory({from: todayKey, to: todayKey})}
            onOpenSettings={() => setShowSettings(true)}
          />
        ) : tab === 'history' ? (
          <HistoryView
            expenses={store.expenses}
            categories={store.categories}
            paymentMethods={store.paymentMethods}
            tags={store.tags}
            settings={settings}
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
            onSetBudget={() => setShowSettings(true)}
          />
        ) : (
          <BillsView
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

      {undoFromSheet && (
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
