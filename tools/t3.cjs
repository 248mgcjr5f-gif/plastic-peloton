const{open}=require('./play.cjs');(async()=>{const[m,mode]=process.argv.slice(2);const[b,p]=await open();await p.evaluate(([m,mode])=>{t.opts.map=m;t.opts.mode=mode;t.opts.level='normaal';t.begin()},[m,mode]);
const step=()=>p.evaluate(async()=>{ // advance until idle
 const flush=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0)});let S=t.S;const t0=performance.now();
 const idle=async()=>{for(let i=0;i<20000;i++){t.tick(1);await flush();if(!document.querySelector('#swap').hidden)document.querySelector('#swap button').click();if(!t.busy||S.winner!==null)return i}throw Error('stuck busy')};
 await idle();if(S.winner!==null){t.tick(120);return 'win '+S.winner+' r'+S.round}
 if(S.opts.mode==='cpu'&&S.turn)throw Error('cpu turn but idle');
 const G=t.G;for(const u of G.alive(S,S.turn)){if(u.dead||S.winner!==null)continue;t.select(u);
  const r=G.reach(S,u);const foes=G.alive(S,1-S.turn);const ks=[...r.keys()];let best=null;for(const k of ks){const q={x:k%14,y:k/14|0};const d=Math.min(...foes.map(f=>G.dist(f,q)));const v=-Math.abs(d-4)+Math.random();if(!best||v>best.v)best={v,q}}
  if(best&&u.role!=='sniper'){t.tap({u:null,tile:[best.q.x,best.q.y]});await idle();if(S.winner!==null)break}
  if(u.dead)continue;t.select(u);const sp=u.role;if(['order','x'].length&&['officer','scout','radio','medic'].includes(sp)&&!u.acted&&!u.cd&&Math.random()<.8){t.act1('special');let done=false;for(let y=0;y<10&&!done;y++)for(let x=0;x<14&&!done;x++)if(G.specialOk(S,u,x,y)&&(sp!=='radio'||foes.some(f=>!f.dead&&f.x===x&&f.y===y))){t.tap({u:G.unitAt(S,x,y)||null,tile:[x,y]});done=true}await idle();if(!done)t.act1('special')}
  if(S.winner!==null)break;if(!u.acted&&!u.dead){t.select(u);const e=G.canAttack(S,u)&&G.targets(S,u)[0];if(e){t.tap({u:e,tile:[e.x,e.y]});t.tap({u:e,tile:[e.x,e.y]})}else t.act1(Math.random()<.5?'def':'watch');await idle()}
  if(!u.dead&&!u.acted&&!(u.role==='bazooka'||u.role==='sniper'))console.log('unacted '+u.role)}
 if(S.winner!==null){t.tick(120);return 'win '+S.winner+' r'+S.round}
 const j=JSON.parse(localStorage.getItem('peloton.save'));if(!j||j.round!==S.round)throw Error('save');
 t.finishTurn();return 'r'+S.round+' '+G.alive(S,0).length+'v'+G.alive(S,1).length});
let r,i=0;do{r=await step();console.log(m,mode,r);if(++i===3){await p.evaluate(()=>t.tick(400));await p.shot(m+'_mid.jpg',4)}}while(!r.startsWith('win')&&i<60);
for(let k=0;k<8;k++){await p.evaluate(()=>t.tick(20));await p.waitForTimeout(20)}await p.shot(m+'_end.jpg',4);await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,500));process.exit(1)})
