import { render } from 'preact';
import { Figure } from '../src/components/Figure.jsx';
import { STRETCHES } from '../src/data/stretches.js';
render(<div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:'8px'}}>
 {STRETCHES.map(s=>[0,1].map(t=><div style={{background:'#161a21',borderRadius:'10px'}}><div style={{color:'#fff',fontSize:'12px',padding:'4px'}}>{s.name} {t?'B':'A'}</div><div style={{aspectRatio:1}}><Figure stretch={s} fixedT={t} animate={false}/></div></div>))}
</div>, document.getElementById('g'));
