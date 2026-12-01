import React, {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  ListOrdered,
  Lock,
  Plus,
  Repeat,
  SlidersHorizontal,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import {InsightsView} from './components/InsightsView';
import {LedgerView} from './components/LedgerView';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {QuickEntryView} from './components/QuickEntryView';
import {RecurringView} from './components/RecurringView';
import {SecurityGate} from './components/SecurityGate';
import {SettingsView} from './components/SettingsView';
import {DEFAULT_FILTER_STATE} from './data/defaults';
import {useExpenseStore} from './hooks/useExpenseStore';
import {AppTab, FilterState} from './types/expense';
import {computeBudgets} from './utils/analytics';

function resolveInitialTab(launchIntoQuickEntry: boolean): AppTab {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const tab = params.get('tab');
    const hash = window.location.hash;
    if (mode === 'quick' || hash === '#/quick') return 'quick';
    if (tab === 'insights' || tab === 'ledger' || tab === 'recurring' || tab === 'settings') {
      return tab;
    }
  }
  return launchIntoQuickEntry ? 'quick' : 'insights';
}

export default function App() {
  const store = useExpenseStore();
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    resolveInitialTab(store.settings.launchIntoQuickEntry)
  );
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER_STATE);

  // Auto-clear undo banner after 5s
  useEffect(() => {
    if (!store.undoState) return;
    const t = window.setTimeout(() => store.dismissUndo(), 5000);
    return () => window.clearTimeout(t);
  }, [store.undoState, store.dismissUndo]);

  const budgets = useMemo(
    () =>
      computeBudgets(
        store.expenses,
        store.categories,
        store.settings.monthlyBudget
      ),
    [store.expenses, store.categories, store.settings.monthlyBudget]
  );

  const handleOpenLedgerForDay = (dateKey: string) => {
    setFilter({
      ...DEFAULT_FILTER_STATE,
      datePreset: 'custom',
      customStart: dateKey,
      customEnd: dateKey,
    });
    setActiveTab('ledger');
  };

  // Security Gate Check
  const requiresUnlock =
    store.settings.security.pinEnabled &&
    !store.isUnlocked &&
    !(activeTab === 'quick' && store.settings.security.allowQuickEntryBypass);

  if (requiresUnlock) {
    return (
      <>
        <SecurityGate
          security={store.settings.security}
          onUnlock={() => store.setIsUnlocked(true)}
          onBypassToQuickEntry={
            store.settings.security.allowQuickEntryBypass
              ? () => setActiveTab('quick')
              : undefined
          }
        />
        <OfflineIndicator />
      </>
    );
  }

  const navItems: Array<{id: AppTab; label: string; icon: React.ReactNode}> = [
    {id: 'quick', label: 'Quick', icon: <Zap className="w-5 h-5" />},
    {id: 'insights', label: 'Insights', icon: <BarChart3 className="w-5 h-5" />},
    {id: 'ledger', label: 'Ledger', icon: <ListOrdered className="w-5 h-5" />},
    {id: 'recurring', label: 'Recurring', icon: <Repeat className="w-5 h-5" />},
    {id: 'settings', label: 'Customize', icon: <SlidersHorizontal className="w-5 h-5" />},
  ];

  const isQuickTab = activeTab === 'quick';

  return (
    <div className="min-h-[100dvh] bg-black text-slate-50 lg:flex">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between border-r border-white/8 bg-[#050608] p-4 sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2 pt-1">
            <span className="font-display text-lg font-bold tracking-tight text-white">
              SlateTap
            </span>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <span className={active ? 'text-emerald-400' : 'text-slate-500'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                  {item.id === 'recurring' && store.dueRecurringRules.length > 0 && (
                    <span className="ml-auto font-mono-tabular text-[11px] bg-emerald-500 text-black font-semibold rounded-md px-1.5 py-0.5">
                      {store.dueRecurringRules.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-white/8">
          <PWAInstallButton />
          {store.settings.security.pinEnabled && (
            <button
              type="button"
              onClick={() => {
                store.setIsUnlocked(false);
                if (!store.settings.security.allowQuickEntryBypass) {
                  setActiveTab('insights');
                }
              }}
              className="w-full min-h-[40px] flex items-center gap-2 rounded-xl border border-white/10 bg-[#0C0E12] px-3 text-xs font-medium text-slate-300 hover:text-white transition"
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Lock SlateTap</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Header (hidden on QuickEntryView so power-button popup stays ultra-minimal) */}
        {!isQuickTab && (
          <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-4 bg-black/85 backdrop-blur-md border-b border-white/8 pt-safe">
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              SlateTap
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton compact />
              {store.settings.security.pinEnabled && (
                <button
                  type="button"
                  onClick={() => store.setIsUnlocked(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/10 bg-[#0C0E12] text-slate-300"
                  aria-label="Lock app"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('quick')}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-black hover:bg-emerald-400 transition whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </header>
        )}

        <main className="flex-1 min-w-0">
          {activeTab === 'quick' && (
            <QuickEntryView
              categories={store.activeCategories}
              paymentMethods={store.activePaymentMethods}
              tags={store.tags}
              settings={store.settings}
              budgets={budgets}
              onSave={store.addExpense}
              onGoToInsights={() => setActiveTab('insights')}
              onLockNow={() => store.setIsUnlocked(false)}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsView
              expenses={store.expenses}
              categories={store.activeCategories}
              paymentMethods={store.activePaymentMethods}
              tags={store.tags}
              recurringRules={store.recurringRules}
              dueRecurringRules={store.dueRecurringRules}
              settings={store.settings}
              filter={filter}
              onFilterChange={setFilter}
              onMarkRecurringPaid={store.markRecurringPaid}
              onSkipRecurring={store.skipRecurringThisMonth}
              onOpenQuickEntry={() => setActiveTab('quick')}
              onOpenBudgetSettings={() => setActiveTab('settings')}
              onOpenLedgerForDay={handleOpenLedgerForDay}
              onLoadSampleData={store.loadSampleData}
            />
          )}

          {activeTab === 'ledger' && (
            <LedgerView
              expenses={store.expenses}
              categories={store.categories}
              paymentMethods={store.paymentMethods}
              tags={store.tags}
              settings={store.settings}
              filter={filter}
              onFilterChange={setFilter}
              onUpdateExpense={store.updateExpense}
              onDeleteExpense={store.deleteExpense}
              onOpenQuickEntry={() => setActiveTab('quick')}
            />
          )}

          {activeTab === 'recurring' && (
            <RecurringView
              rules={store.recurringRules}
              categories={store.activeCategories}
              paymentMethods={store.activePaymentMethods}
              settings={store.settings}
              onSaveRule={store.saveRecurringRule}
              onDeleteRule={store.deleteRecurringRule}
              onMarkPaid={store.markRecurringPaid}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              expenses={store.expenses}
              categories={store.categories}
              paymentMethods={store.paymentMethods}
              tags={store.tags}
              settings={store.settings}
              onUpdateSettings={store.updateSettings}
              onUpdateSecurity={store.updateSecurity}
              onSaveCategory={store.saveCategory}
              onMoveCategory={store.moveCategoryOrder}
              onSavePaymentMethod={store.savePaymentMethod}
              onAddTag={store.addTag}
              onRemoveTag={store.removeTag}
              onExportBackup={store.exportFullBackup}
              onImportBackup={store.importFullBackup}
              onLoadSampleData={store.loadSampleData}
              onClearAllExpenses={store.clearAllExpenses}
              onOpenQuickEntry={() => setActiveTab('quick')}
              onLockNow={() => store.setIsUnlocked(false)}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (<= 15% viewport height) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-black/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition ${
                active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              {item.id === 'recurring' && store.dueRecurringRules.length > 0 && (
                <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Undo Snackbar */}
      {store.undoState && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex items-center gap-3 rounded-2xl border border-white/15 bg-[#14181F] px-4 py-2.5 text-xs text-slate-100 shadow-xl">
          <span>{store.undoState.label}</span>
          <button
            type="button"
            onClick={store.performUndo}
            className="inline-flex items-center gap-1 font-semibold text-emerald-400 hover:text-emerald-300"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={store.dismissUndo}
            className="text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
