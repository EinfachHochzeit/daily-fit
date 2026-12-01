import { Header, Seg } from '../components/ui.jsx';
import { replace } from '../lib/router.js';
import { KraftTab } from './Strength.jsx';
import { DehnenTab } from './Stretch.jsx';
import { LaufenTab } from './Runs.jsx';

export function Train({ tab }) {
  return (
    <div class="page">
      <Header big title="Training" />
      <Seg
        options={[
          { value: 'kraft', label: 'Kraft' },
          { value: 'dehnen', label: 'Dehnen' },
          { value: 'laufen', label: 'Laufen' }
        ]}
        value={tab}
        onChange={(v) => replace('/train?tab=' + v)}
      />
      <div class="mt">
        {tab === 'kraft' && <KraftTab />}
        {tab === 'dehnen' && <DehnenTab />}
        {tab === 'laufen' && <LaufenTab />}
      </div>
    </div>
  );
}
