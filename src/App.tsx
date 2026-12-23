import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {App as NativeApp} from '@capacitor/app';
import {CalendarCheck, ChartNoAxesColumn, History, Plus} from 'lucide-react';
import {AddView} from './components/AddView';
import {BillsView} from './components/BillsView';
import {DuplicatesSheet} from './components/DuplicatesSheet';
import {HistoryFilter, HistoryView, NO_FILTER} from './components/HistoryView';
import {InsightsView} from './components/InsightsView';
import {SecurityGate} from './components/SecurityGate';
import {PlanSheet, SalaryInSheet, SalarySetupSheet} from './components/SalarySheets';
import {SettingsView} from './components/SettingsView';
import {SortSheet} from './components/SortSheet';
import {primaryButton, Sheet} from './components/ui';
import {EmailsSheet} from './components/CaptureSettings';
import {useExpenseStore} from './hooks/useExpenseStore';
import {AppTab, Expense, Payee} from './types/expense';
import {backUpToday} from './utils/autoBackup';
import {goBack} from './utils/backStack';
import {toLocalDateKey} from './utils/formatters';
import {findHeadsUps, newHeadsUp} from './utils/headsUp';
import {payeeId, payeeName} from './utils/insights';
import {makeSnapshot, NativeStatus, ReadEmail, SlateTap} from './utils/native';
import {findDuplicates, findPayee, ownerOf} from './utils/payees';
import {makePlan, shareUntilPayday} from './utils/plan';
import {isNativeApp} from './utils/platform';
import {ScreenContext} from './utils/screenState';

// Coming back after this long counts as opening the app again.
const REOPEN_AFTER_MS = 60000;

interface Screen {
  id: number;
  view: AppTab | 'settings';
  scroll: number;
  /** See useScreenState. */
  kept: Record<string, unknown>;
}

const MAX_SCREENS = 50;
let nextScreenId = 0;
const newScreen = (view: Screen['view'], kept: Screen['kept'] = {}): Screen => ({
  id: nextScreenId++,
  view,
  scroll: 0,
  kept,
});

const TABS: Array<{id: AppTab; label: string; Icon: typeof Plus}> = [
  {id: 'add', label: 'Add', Icon: Plus},
  {id: 'history', label: 'History', Icon: History},
  {id: 'month', label: 'Insights', Icon: ChartNoAxesColumn},
  {id: 'bills', label: 'Bills', Icon: CalendarCheck},
];

export default function App() {
  const store = useExpenseStore();
  const {settings, todayKey, setIsUnlocked, dismissUndo} = store;
  /** The screens you came through. The last one is showing. */
  const [screens, setScreens] = useState<Screen[]>(() => [newScreen('add')]);
  const screen = screens[screens.length - 1];
  const tab = screen.view;
  const showSettings = tab === 'settings';
  const scroller = useRef<HTMLElement>(null);
  const current = useRef(screens);
  current.current = screens;

  const openScreen = useCallback((view: Screen['view'], kept?: Screen['kept']) => {
    const list = current.current;
    const from = list[list.length - 1];
    from.scroll = scroller.current?.scrollTop ?? 0;
    if (from.view === view && !kept) {
      scroller.current?.scrollTo(0, 0);
      return;
    }
    setScreens([...list, newScreen(view, kept)].slice(-MAX_SCREENS));
  }, []);
  const openSettings = () => openScreen('settings');
  /** Returns false when there is nothing to go back to. */
  const back = useCallback(() => {
    if (current.current.length < 2) return false;
    setScreens(current.current.slice(0, -1));
    return true;
  }, []);
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, screen.scroll);
  }, [screen]);

  const {pinEnabled, allowQuickEntryBypass} = settings.security;
  const locked = pinEnabled && !store.isUnlocked;
  const showGate = locked && !(tab === 'add' && allowQuickEntryBypass);

  const [sheet, setSheet] = useState<
    'sort' | 'salary' | 'salary-in' | 'plan' | 'duplicates' | null
  >(null);
  const [emails, setEmails] = useState<ReadEmail[] | null>(null);
  const [native, setNative] = useState<NativeStatus | null>(null);
  const closeSheet = () => setSheet(null);

  const {expenses, categories, payees, unsorted, incomes, recurringRules} = store;
  const plan = useMemo(
    () => makePlan({settings, incomes, expenses, unsorted, rules: recurringRules, todayKey}),
    [settings, incomes, expenses, unsorted, recurringRules, todayKey],
  );
  const findAlerts = useCallback(
    (all: Expense[]) => findHeadsUps(all, categories, recurringRules, settings, incomes, todayKey),
    [categories, recurringRules, settings, incomes, todayKey],
  );
  const headsUps = useMemo(() => findAlerts(expenses), [findAlerts, expenses]);
  const duplicates = useMemo(() => findDuplicates(payees), [payees]);
  const spentToday = useMemo(
    () =>
      expenses
        .filter((e) => toLocalDateKey(e.timestamp) === todayKey)
        .reduce((sum, e) => sum + e.amount, 0),
    [expenses, todayKey],
  );

  // Android: take in what was captured, then hand back what the widget and reminders need.
  const {takeCaptures, exportFullBackup} = store;
  // Sorting one payment can sort others, so clear their notifications too.
  const waiting = useRef(unsorted);
  useEffect(() => {
    const left = new Set(unsorted.map((u) => u.id));
    const gone = waiting.current.filter((u) => !left.has(u.id));
    waiting.current = unsorted;
    if (isNativeApp) gone.forEach(({id}) => void SlateTap.dismiss({id}));
  }, [unsorted]);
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
            const left = new Set((await takeCaptures(fresh)).map((u) => u.id));
            // Android asked about these, but the app knew the answer.
            for (const op of fresh) {
              if (op.op === 'payment' && !op.categoryId && !left.has(op.id)) {
                void SlateTap.dismiss({id: op.id});
              }
            }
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
        incomes,
        plan,
        todayKey,
      });
      void SlateTap.sync({snapshot});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [categories, payees, expenses, recurringRules, settings, incomes, plan, todayKey]);

  useEffect(() => {
    if (!isNativeApp || expenses.length === 0) return;
    const timer = window.setTimeout(() => void backUpToday(todayKey, exportFullBackup), 3000);
    return () => window.clearTimeout(timer);
  }, [todayKey, expenses.length, exportFullBackup]);

  // After one category is corrected, offer the same for everything else from that payee.
  const [same, setSame] = useState<{
    ids: string[];
    categoryId: string;
    name: string;
    /** What to call leaving them as they are. */
    leave: string;
  } | null>(null);
  const offerSame = (
    candidates: Expense[],
    categoryId: string,
    name: string,
    leave = 'Leave past payments',
  ) => {
    const ids = candidates.filter((e) => e.categoryId !== categoryId).map((e) => e.id);
    if (ids.length > 0) setSame({ids, categoryId, name, leave});
    return ids.length > 0;
  };
  const paidTo = (payee: Payee) =>
    expenses.filter((e) => e.payeeKey && findPayee(payees, e.payeeKey)?.key === payee.key);
  const updateExpense = (id: string, patch: Partial<Expense>) => {
    const before = expenses.find((e) => e.id === id);
    if (!before) return;
    const who = payeeId(before, payees);
    const {payeeKey} = before;
    const asked =
      !!patch.categoryId &&
      patch.categoryId !== before.categoryId &&
      (who !== '' || !!payeeKey) &&
      offerSame(
        expenses.filter(
          (e) =>
            e.id !== id &&
            ((payeeKey && e.payeeKey === payeeKey) || (who && payeeId(e, payees) === who)),
        ),
        patch.categoryId,
        patch.note || payeeName(before, payees),
        'Only this one',
      );
    // The answer decides for a payee you know. One you do not could be someone else with that name.
    store.updateExpense(id, patch, !asked || !ownerOf(payees, payeeKey ?? ''));
  };

  const openHistory = (patch: Partial<HistoryFilter>) =>
    openScreen('history', {filter: {...NO_FILTER, ...patch}});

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
        setScreens([newScreen('add')]);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pinEnabled, setIsUnlocked]);

  // Screens opened from a notification or the widget.
  useEffect(() => {
    if (!isNativeApp) return;
    const listener = SlateTap.addListener('open', ({screen}) => {
      if (screen === 'sort') {
        openScreen('history');
        setSheet('sort');
      } else if (screen === 'salary') {
        openScreen('month');
        setSheet('salary-in');
      } else if (screen === 'settings') {
        openScreen('settings');
      } else if (
        screen === 'history' ||
        screen === 'month' ||
        screen === 'bills' ||
        screen === 'add'
      ) {
        openScreen(screen);
      }
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [openScreen]);

  useEffect(() => {
    if (!isNativeApp) return;
    const listener = NativeApp.addListener('backButton', () => {
      if (!goBack() && !back()) void NativeApp.minimizeApp();
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [back]);

  if (showGate) {
    return (
      <SecurityGate
        security={settings.security}
        onUnlock={() => setIsUnlocked(true)}
        onBypassToQuickEntry={allowQuickEntryBypass ? () => openScreen('add') : undefined}
      />
    );
  }

  // Add shows its own Undo for what was typed there.
  const typedHere =
    tab === 'add' &&
    store.undoState?.type === 'added' &&
    !store.undoState.expenses?.some((e) => e.payeeKey);
  const showUndo = store.undoState && !typedHere && !showSettings;
  const notice = locked
    ? null
    : native?.needsSignIn
      ? {text: 'Reconnect Gmail', onClick: openSettings}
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
            : native?.gmail && native.backfill === ''
              ? {
                  text: 'Add the last 4 months from HDFC',
                  onClick: async () => {
                    await SlateTap.backfill();
                    await refreshNative();
                  },
                }
              : duplicates.length > 0
                ? {
                    text: `${duplicates[0][0].name} is filed two ways`,
                    onClick: () => setSheet('duplicates'),
                  }
                : null;

  return (
    <div className="mx-auto flex h-[100dvh] max-w-md flex-col bg-black pt-safe text-slate-50">
      <main ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <ScreenContext.Provider key={screen.id} value={screen.kept}>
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
              onSavePayee={(payee) => {
                store.savePayee(payee);
                offerSame(payee.ask ? [] : paidTo(payee), payee.categoryId, payee.name);
              }}
              onForgetPayee={store.forgetPayee}
              onSeparatePayee={store.splitPayee}
              duplicateCount={duplicates.length}
              onOpenDuplicates={() => setSheet('duplicates')}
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
              onClose={back}
            />
          ) : tab === 'add' ? (
            <AddView
              expenses={expenses}
              todayKey={todayKey}
              onPaymentMethodChange={(defaultPaymentMethodId) =>
                store.updateSettings({defaultPaymentMethodId})
              }
              categories={store.activeCategories}
              paymentMethods={store.activePaymentMethods}
              tags={store.tags}
              settings={settings}
              plan={plan}
              spentToday={spentToday}
              notice={notice}
              historyLocked={locked}
              onSave={(input) => {
                const {expense, crossedAlerts} = store.addExpense(input);
                return {
                  crossedAlerts,
                  headsUp: newHeadsUp(headsUps, findAlerts([expense, ...expenses])),
                };
              }}
              onUndo={store.performUndo}
              onOpenToday={() => openHistory({from: todayKey, to: todayKey})}
              onOpenPlan={() => setSheet('plan')}
              onOpenSettings={openSettings}
            />
          ) : tab === 'history' ? (
            <HistoryView
              expenses={store.expenses}
              categories={store.categories}
              paymentMethods={store.paymentMethods}
              tags={store.tags}
              payees={payees}
              settings={settings}
              unsortedCount={unsorted.length}
              onSort={() => setSheet('sort')}
              onUpdate={updateExpense}
              onDelete={store.deleteExpense}
              rules={recurringRules}
              onSplit={store.splitInParts}
              onJoinParts={store.joinParts}
            />
          ) : tab === 'month' ? (
            <InsightsView
              expenses={store.expenses}
              categories={store.categories}
              paymentMethods={store.paymentMethods}
              payees={payees}
              settings={settings}
              todayKey={todayKey}
              onOpenHistory={openHistory}
              incomes={incomes}
              plan={plan}
              headsUps={headsUps}
              onHideHeadsUps={(hiddenHeadsUps) => store.updateSettings({hiddenHeadsUps})}
              unsorted={unsorted}
              onSort={() => setSheet('sort')}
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
        </ScreenContext.Provider>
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
            if (unsorted.length === 1) closeSheet();
          }}
          onDismiss={(ids) => {
            store.dismissPayments(ids);
            if (unsorted.length === ids.length) closeSheet();
          }}
          onClose={closeSheet}
        />
      )}
      {sheet === 'salary' && (
        <SalarySetupSheet
          settings={settings}
          onSave={(salary) => {
            store.updateSettings({salary, monthlyBudget: null});
            if (!incomes.some((i) => i.kind === 'salary')) {
              store.addIncome(
                'estimate',
                shareUntilPayday(salary, recurringRules, expenses, todayKey),
              );
            }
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
      {sheet === 'duplicates' && duplicates[0] && (
        <DuplicatesSheet
          group={duplicates[0]}
          payees={payees}
          expenses={expenses}
          categories={categories}
          onJoin={(categoryId) => {
            const [group] = duplicates;
            store.joinDuplicates(group, categoryId);
            if (categoryId) offerSame(group.flatMap(paidTo), categoryId, group[0].name);
            if (duplicates.length === 1) closeSheet();
          }}
          onKeepApart={() => {
            store.keepApart(duplicates[0]);
            if (duplicates.length === 1) closeSheet();
          }}
          onClose={closeSheet}
        />
      )}
      {same && (
        <Sheet title={same.name} onClose={() => setSame(null)}>
          <p className="pb-5 text-base text-slate-200">
            Change {same.ids.length === 1 ? '1 past payment' : `${same.ids.length} past payments`}{' '}
            to {categories.find((c) => c.id === same.categoryId)?.name} too?
          </p>
          <button
            type="button"
            onClick={() => {
              store.recategorize(same.ids, same.categoryId);
              setSame(null);
            }}
            className={primaryButton}
          >
            Change {same.ids.length === 1 ? 'it' : `all ${same.ids.length}`}
          </button>
          <button
            type="button"
            onClick={() => setSame(null)}
            className="mt-2 min-h-[48px] w-full text-base font-medium text-slate-300"
          >
            {same.leave}
          </button>
        </Sheet>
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
                  // Tapping History again clears its search and filters.
                  if (id === 'history' && tab === id) {
                    setScreens([...screens.slice(0, -1), newScreen(id)]);
                  } else {
                    openScreen(id);
                  }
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
