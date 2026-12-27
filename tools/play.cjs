const {chromium}=require('/opt/node22/lib/node_modules/playwright');const fs=require('fs');
exports.open=async(w=1280,h=720,extra={})=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const c=await b.newContext({viewport:{width:w,height:h},...extra});const p=await c.newPage();p.on('console',m=>{const t=m.text();if(!/GL Driver|googleapis|ERR_/.test(t))console.log('LOG',t.slice(0,400))});p.on('pageerror',e=>console.log('ERR',e.message,(e.stack||'').split('\n')[1]));

await p.addInitScript(()=>{window.__test=t=>{window.t=t};try{localStorage.setItem('peloton.seen','1')}catch{}});await p.goto('http://localhost:8123/game/index.html');await p.waitForFunction(()=>window.t,{timeout:90000});await p.waitForTimeout(800);
p.shot=async(o,n=2)=>{await p.evaluate(n=>{t.tick(n);t.frame(1/30)},n);await p.screenshot({path:o,type:'jpeg',quality:88})};return[b,p]};
