import { MotionConfig, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { addDays } from '../core/dates';
import type { TaskCore } from '../core/core';
import { MESSAGES } from '../i18n';
import { hapticSuccess, hapticTap, isNative, minimizeApp, onShortcut, onBackButton, onResume } from '../platform/device';
import { backupName, saveBackup } from '../platform/backup';
import { notifications } from '../platform/notifications';
import { updateWidget } from '../platform/widget';
import { widgetSnapshot } from '../core/widget';
import { CategoryEditor } from './components/CategoryEditor';
import { Dialog, Sheet, Toast, type DialogState, type ToastState } from './components/Overlays';
import { TaskEditor } from './components/TaskEditor';
import { refreshUpdate } from './components/UpdateBanner';
import { AppContext, type AppContextValue, type ConfirmOption, type EditorRequest, type Route } from './context';
import { confetti, sparkBurst } from './effects';
import { Icon, type IconName } from './icons';
import { Categories } from './screens/Categories';
import { Dashboard } from './screens/Dashboard';
import { ListScreen } from './screens/ListScreen';
import { Search } from './screens/Search';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { Upcoming } from './screens/Upcoming';

const TABS: { route: Route['name']; icon: IconName; label: 'dashboard' | 'upcoming' | 'categories' | 'settings' }[] = [
  { route: 'dashboard', icon: 'home', label: 'dashboard' },
  { route: 'upcoming', icon: 'calendar', label: 'upcoming' },
  { route: 'categories', icon: 'grid', label: 'categories' },
  { route: 'settings', icon: 'gear', label: 'settings' },
];

/** How long the app must have been away before it opens on Today again. */
const HOME_AFTER_MS = 60_000;

export function App({ core }: { core: TaskCore }) {
  const version = useSyncExternalStore(core.subscribe, () => core.version);
  const [minute, setMinute] = useState(0);
  const [resumes, setResumes] = useState(0);
  const reduceMotion = useReducedMotion() ?? false;
  const lang = core.settings.language;
  const t = MESSAGES[lang];
  const dir = lang === 'fa' ? 'rtl' : 'ltr';

  const [stack, setStack] = useState<Route[]>([{ name: 'dashboard' }]);
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const [catEditor, setCatEditor] = useState<string | null | undefined>(undefined);
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const route = stack[stack.length - 1];
  const toastTimer = useRef<number | undefined>(undefined);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = t.appName;
  }, [lang, dir, t]);

  // Keep "today" fresh while the app stays open, and after it returns from the background.
  useEffect(() => {
    const id = window.setInterval(() => setMinute((m) => m + 1), 30000);
    onResume((away) => {
      setMinute((m) => m + 1);
      setResumes((r) => r + 1);
      // Coming back after a while, the app opens on Today, where the day is spent, unless something is being edited.
      const l = layers.current;
      const limit = (window as unknown as { __homeAfterMs?: number }).__homeAfterMs ?? HOME_AFTER_MS;
      if (away >= limit && !l.editor && l.catEditor === undefined && !l.dialog && !(l.stack.length === 1 && l.stack[0].name === 'dashboard')) {
        setStack([{ name: 'dashboard' }]);
        window.scrollTo(0, 0);
      }
    });
    return () => window.clearInterval(id);
  }, []);

  // Once a day, while the app is in use, save a backup file (and try again the next day if that fails).
  const backingUp = useRef(false);
  const backupFailedOn = useRef<string | null>(null);
  useEffect(() => {
    const today = core.today();
    const { autoBackup, lastBackup } = core.settings;
    if (!autoBackup || lastBackup === today || backupFailedOn.current === today || backingUp.current) return;
    backingUp.current = true;
    saveBackup(backupName(today), core.exportBackup())
      .then((r) => (r.saved ? core.updateSettings({ lastBackup: today }) : (backupFailedOn.current = today)))
      .catch(() => (backupFailedOn.current = today))
      .finally(() => (backingUp.current = false));
  }, [core, version, minute, resumes]);

  // The home screen widget shows today's tasks: keep its snapshot current as data and the day change.
  useEffect(() => {
    const id = window.setTimeout(() => updateWidget(widgetSnapshot(core)), 300);
    return () => window.clearTimeout(id);
  }, [core, version, minute, resumes]);

  // Every change to the data re-plans the scheduled notifications.
  useEffect(() => {
    const id = window.setTimeout(() => notifications.apply(core.notificationPlan(), { done: t.actionDone, later: t.actionLater, hour: t.actionHour }), 250);
    return () => window.clearTimeout(id);
  }, [core, version, resumes, t]);

  const transition = useCallback(
    (fn: () => void) => {
      const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
      if (!reduceMotion && doc.startViewTransition) doc.startViewTransition(() => flushSync(fn));
      else fn();
    },
    [reduceMotion],
  );

  const navigate = useCallback(
    (r: Route) => {
      const isTab = TABS.some((x) => x.route === r.name);
      transition(() => setStack((s) => (isTab ? (r.name === 'dashboard' ? [r] : [{ name: 'dashboard' }, r]) : [...s, r])));
      window.scrollTo({ top: 0 });
    },
    [transition],
  );

  const back = useCallback(() => {
    transition(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)));
  }, [transition]);

  const toast = useCallback((message: string, withUndo = false) => {
    window.clearTimeout(toastTimer.current);
    setToastState({ id: Date.now(), message, undo: withUndo });
    toastTimer.current = window.setTimeout(() => setToastState(null), 4500);
  }, []);

  const highlight = useCallback((id: string) => {
    window.clearTimeout(highlightTimer.current);
    setHighlightId(id);
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 3500);
  }, []);

  const ask = useCallback(
    (title: string, body: string, options: ConfirmOption[]) =>
      new Promise<string | null>((resolve) => {
        setDialog({ title, body, options, resolve: (v) => (setDialog(null), resolve(v)) });
      }),
    [],
  );

  const complete = useCallback(
    (taskId: string, done: boolean, origin?: DOMRect) => {
      const before = core.dashboard().progress;
      core.setDone(taskId, done);
      if (!done) return;
      hapticTap();
      if (!reduceMotion && origin) sparkBurst(origin);
      toast(t.done, true);
      const after = core.dashboard().progress;
      if (after.total > 0 && after.done === after.total && before.done < before.total) {
        hapticSuccess();
        if (!reduceMotion) confetti();
      }
    },
    [core, reduceMotion, toast, t],
  );

  const handleLink = useCallback(
    (link: string, action = 'tap') => {
      // The buttons on a reminder: mark the task done, or ring again in 15 or 60 minutes, then go back to what you were doing.
      if (link.startsWith('task:') && (action === 'done' || action === 'later' || action === 'hour') && core.task(link.slice(5))) {
        if (action === 'done') {
          core.setDone(link.slice(5), true);
          hapticSuccess();
        } else core.snoozeReminder(link.slice(5), action === 'hour' ? 60 : 15);
        minimizeApp();
        return;
      }
      setEditor(null);
      if (link === 'add') {
        setStack([{ name: 'dashboard' }]);
        setEditor({ defaults: { due: core.today() } });
      } else if (link === 'search') {
        setStack([{ name: 'dashboard' }, { name: 'search' }]);
      } else if (link === 'tomorrow') {
        setStack([{ name: 'dashboard' }]);
        window.setTimeout(() => {
          const el = document.getElementById('tomorrow');
          if (!el) return;
          el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
          el.classList.remove('flash');
          void el.offsetWidth;
          el.classList.add('flash');
        }, 350);
      } else if (link === 'backup') {
        setStack([{ name: 'dashboard' }, { name: 'settings' }]);
      } else if (link.startsWith('task:') && core.task(link.slice(5))) {
        setEditor({ taskId: link.slice(5) });
      }
    },
    [core, reduceMotion],
  );

  // Deep links: notification taps, and `#tomorrow` in the address (used by tests).
  const linkRef = useRef(handleLink);
  linkRef.current = handleLink;
  useEffect(() => {
    onShortcut(link => linkRef.current(link));
    notifications.onOpen((l, action) => linkRef.current(l, action));
    // End-to-end tests press notification buttons through this in the browser.
    if (!isNative) (window as unknown as { __notificationAction: (link: string, action: string) => void }).__notificationAction = (l, a) => linkRef.current(l, a);
    // The bedtime summary is on by default, so ask for notification permission on first launch.
    // Exact alarms are asked for later, with the first task reminder.
    if (core.settings.bedtimeEnabled) notifications.ensurePermission(false);
    if (location.hash.length > 1) linkRef.current(decodeURIComponent(location.hash.slice(1)));
    if (!navigator.webdriver) refreshUpdate();
  }, [core]);

  // Android back button: close the top layer first.
  const layers = useRef({ dialog, editor, catEditor, stack });
  layers.current = { dialog, editor, catEditor, stack };
  useEffect(() => {
    onBackButton(() => {
      const l = layers.current;
      if (l.dialog) return l.dialog.resolve(null), true;
      if (l.editor) return setEditor(null), true;
      if (l.catEditor !== undefined) return setCatEditor(undefined), true;
      if (l.stack.length > 1) return back(), true;
      return false;
    });
  }, [back]);

  const tick = version * 1_000_000 + minute;
  const ctx = useMemo<AppContextValue>(
    () => ({ core, lang, t, dir, tick, route, navigate, back, openEditor: setEditor, toast, ask, complete, reduceMotion, highlightId, highlight }),
    [core, lang, t, dir, tick, route, navigate, back, toast, ask, complete, reduceMotion, highlightId, highlight],
  );

  const fabDefaults = (): EditorRequest => {
    const today = core.today();
    // New tasks default to today so they show up among today's tasks; the date can be changed or cleared.
    if (route.name === 'upcoming') return { defaults: { due: addDays(today, 1) } };
    // A category kept off the daily dashboard starts its tasks undated; «+ امروز» brings one to today.
    if (route.name === 'list') return { defaults: { due: core.isDaily(route.categoryId) ? today : null, categoryId: route.categoryId } };
    return { defaults: { due: today } };
  };

  let screen;
  switch (route.name) {
    case 'dashboard':
      screen = <Dashboard />;
      break;
    case 'upcoming':
      screen = <Upcoming />;
      break;
    case 'categories':
      screen = <Categories onEdit={setCatEditor} />;
      break;
    case 'list':
      screen = <ListScreen key={String(route.categoryId)} categoryId={route.categoryId} />;
      break;
    case 'search':
      screen = <Search />;
      break;
    case 'settings':
      screen = <Settings />;
      break;
    case 'stats':
      screen = <Stats />;
      break;
  }

  const activeTab = route.name === 'list' || route.name === 'search' || route.name === 'stats' ? (stack.find((r) => r.name !== 'dashboard')?.name ?? 'dashboard') : route.name;

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider value={ctx}>
        {screen}
        <nav className="nav" aria-label={t.appName}>
          {TABS.slice(0, 2).map((tab) => (
            <button key={tab.route} aria-current={activeTab === tab.route ? 'page' : undefined} onClick={() => navigate({ name: tab.route } as Route)}>
              <span className="ic">
                <Icon name={tab.icon} />
              </span>
              {t[tab.label]}
            </button>
          ))}
          <button className="fab" aria-label={t.newTask} data-testid="fab" onClick={() => setEditor(fabDefaults())}>
            <Icon name="plus" />
          </button>
          {TABS.slice(2).map((tab) => (
            <button key={tab.route} aria-current={activeTab === tab.route ? 'page' : undefined} onClick={() => navigate({ name: tab.route } as Route)}>
              <span className="ic">
                <Icon name={tab.icon} />
              </span>
              {t[tab.label]}
            </button>
          ))}
        </nav>
        <Sheet open={editor !== null} onClose={() => setEditor(null)} label={t.editTask}>
          {editor && <TaskEditor key={editor.taskId ?? 'new'} request={editor} onClose={() => setEditor(null)} />}
        </Sheet>
        <Sheet open={catEditor !== undefined} onClose={() => setCatEditor(undefined)} label={t.editCategory}>
          {catEditor !== undefined && <CategoryEditor key={catEditor ?? 'new'} categoryId={catEditor} onClose={() => setCatEditor(undefined)} />}
        </Sheet>
        <Toast
          toast={toastState}
          undoLabel={t.undo}
          onUndo={() => {
            core.undo();
            setToastState(null);
          }}
        />
        <Dialog state={dialog} cancelLabel={t.cancel} />
      </AppContext.Provider>
    </MotionConfig>
  );
}
