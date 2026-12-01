import { useEffect } from 'preact/hooks';
import { useRoute, go } from './lib/router.js';
import { useLive } from './lib/util.js';
import { getKV } from './lib/db.js';
import { Icon } from './components/icons.jsx';
import { GlobalLayer } from './components/ui.jsx';
import { Onboarding } from './screens/Onboarding.jsx';
import { Today } from './screens/Today.jsx';
import { Checkin } from './screens/Checkin.jsx';
import { FoodDiary, FoodAdd, FoodScan, FoodEditor, FoodPortion } from './screens/Food.jsx';
import { Train } from './screens/Train.jsx';
import { ExerciseEditor, ExerciseList, WorkoutEditor, SessionScreen, SessionDetail } from './screens/Strength.jsx';
import { StretchPlayer, RoutineEditor, StretchDetail } from './screens/Stretch.jsx';
import { RunEditor, RunDetail } from './screens/Runs.jsx';
import { Progress } from './screens/Progress.jsx';
import { More, ProfileSettings, Backup, About } from './screens/More.jsx';
import { Goals } from './screens/Goals.jsx';

const TABS = [
  { path: '/', icon: 'home', label: 'Heute' },
  { path: '/food', icon: 'food', label: 'Essen' },
  { path: '/train', icon: 'train', label: 'Training' },
  { path: '/progress', icon: 'chart', label: 'Fortschritt' },
  { path: '/more', icon: 'more', label: 'Mehr' }
];

function TabBar({ path }) {
  return (
    <nav class="tabbar">
      <div class="tabbar-in">
        {TABS.map((t) => (
          <button class={'tab' + (path === t.path ? ' on' : '')} onClick={() => go(t.path)} aria-label={t.label}>
            <Icon name={t.icon} size={24} stroke={path === t.path ? 2.4 : 2} />
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function route(r) {
  const [a, b, c] = r.parts;
  switch (a) {
    case undefined:
      return <Today />;
    case 'onboarding':
      return <Onboarding />;
    case 'checkin':
      return <Checkin date={r.q.get('d')} />;
    case 'food':
      if (!b) return <FoodDiary date={r.q.get('d')} />;
      if (b === 'add') return <FoodAdd date={r.q.get('d')} meal={r.q.get('meal')} />;
      if (b === 'scan') return <FoodScan date={r.q.get('d')} meal={r.q.get('meal')} />;
      if (b === 'edit') return <FoodEditor id={c} barcode={r.q.get('barcode')} date={r.q.get('d')} meal={r.q.get('meal')} />;
      if (b === 'item') return <FoodPortion id={c} date={r.q.get('d')} meal={r.q.get('meal')} entryId={r.q.get('entry')} />;
      break;
    case 'train':
      return <Train tab={r.q.get('tab') || 'kraft'} />;
    case 'exercise':
      return b ? <ExerciseEditor id={b} key={b} /> : <ExerciseList />;
    case 'workout':
      return <WorkoutEditor id={b} key={b} />;
    case 'session':
      return <SessionScreen id={b} key={b} />;
    case 'history':
      return <SessionDetail id={b} />;
    case 'stretch':
      if (b === 'play') return <StretchPlayer id={c} single={r.q.get('single')} />;
      if (b === 'routine') return <RoutineEditor id={c} />;
      if (b === 'info') return <StretchDetail id={c} />;
      break;
    case 'run':
      if (b === 'edit') return <RunEditor id={c} />;
      return <RunDetail id={b} />;
    case 'progress':
      return <Progress tab={r.q.get('tab') || 'gewicht'} />;
    case 'more':
      return <More />;
    case 'goals':
      return <Goals />;
    case 'profile':
      return <ProfileSettings />;
    case 'backup':
      return <Backup />;
    case 'about':
      return <About />;
  }
  return <Today />;
}

export function App() {
  const r = useRoute();
  const profile = useLive(() => getKV('profile', null), []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [r.path]);
  if (profile === undefined) return null;
  const needsOnboarding = !profile && r.path !== '/backup';
  const showTabs = !needsOnboarding && TABS.some((t) => t.path === r.path);
  return (
    <div class="app">
      {needsOnboarding ? <Onboarding /> : route(r)}
      {showTabs && <TabBar path={r.path} />}
      <GlobalLayer />
    </div>
  );
}
