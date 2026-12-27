import fs from 'fs';import {MeshoptSimplifier as S} from 'meshoptimizer';await S.ready;
const R='/root/ph/mod/';const want={rubber_duck_toy:[['duck',/./]],desk_lamp_arm_01:[['lamp',/./]],alarm_clock_01:[['clock',/./]],baseball_01:[['baseball',/./]],gamepad:[['gamepad',/./]],
stationery_supplies:[['cup',/pencilcup/],['eraser',/eraser/],['pencilA',/pencil_new_a/],['pencilB',/pencil_new_b/],['penR',/pen_red/],['penB',/pen_blue/]],small_plastic_torch:[['torch',/./]],dartboard:[['dart',/./]],food_apple_01:[['apple',/./]],throw_pillows_01:[['pillow',/pillow01/]],Ukulele_01:[['uke',/./]],painted_wooden_nightstand:[['stand',/./]],rubber_boots:[['bootL',/boots_l/],['bootR',/boots_r/]],dirty_football:[['ball',/./]],cardboard_box_01:[['box',/./]],office_notepads:[['pad',/yellow_pad/],['sticky',/sticky_stack/]],modern_wooden_cabinet:[['cabinet',/./]]};
const cap={lamp:6000,duck:3000,clock:3500,torch:3500,box:2500,cabinet:3000,gamepad:3500};
const mul=(a,b)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const loc=n=>{if(n.matrix)return n.matrix;const[x,y,z,w]=n.rotation||[0,0,0,1],s=n.scale||[1,1,1],t=n.translation||[0,0,0];return[(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,t[0],t[1],t[2],1]};
const out={},texs={};
for(const m in want){const j=JSON.parse(fs.readFileSync(R+m+'/'+m+'.gltf')),bufs=j.buffers.map(b=>fs.readFileSync(R+m+'/'+b.uri));
const acc=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],T={5126:[Float32Array,4],5125:[Uint32Array,4],5123:[Uint16Array,2],5121:[Uint8Array,1]}[a.componentType],b=bufs[v.buffer],o=(v.byteOffset||0)+(a.byteOffset||0),st=v.byteStride||n*T[1],r=new T[0](a.count*n);for(let i=0;i<a.count;i++)for(let k=0;k<n;k++){const q=o+i*st+k*T[1];r[i*n+k]=T[1]==4?(T[0]==Float32Array?b.readFloatLE(q):b.readUInt32LE(q)):T[1]==2?b.readUInt16LE(q):b[q]}return r};
const list=[];const walk=(i,M)=>{const n=j.nodes[i],W=mul(M,loc(n));if('mesh' in n)list.push([n.name,n.mesh,W]);(n.children||[]).forEach(c=>walk(c,W))};j.scenes[0].nodes.forEach(i=>walk(i,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
for(const[name,re]of want[m]){const by={};for(const[n,mi,W]of list)if(re.test(n))for(const p of j.meshes[mi].primitives){const g=by[p.material]??={P:[],N:[],U:[],I:[]},P=acc(p.attributes.POSITION),N=acc(p.attributes.NORMAL),U=acc(p.attributes.TEXCOORD_0),I=acc(p.indices),b=g.P.length/3;
for(let i=0;i<P.length;i+=3){const f=(v,w)=>[0,1,2].map(r=>W[r]*v[i]+W[4+r]*v[i+1]+W[8+r]*v[i+2]+w*W[12+r]);g.P.push(...f(P,1));const q=f(N,0),l=Math.hypot(...q);g.N.push(...q.map(x=>x/l))}g.U.push(...U);for(const i of I)g.I.push(i+b)}
let tot=0;for(const k in by)tot+=by[k].I.length/3;const c=cap[name]||2000;const parts=[];
let lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9];
for(const k in by){const g=by[k],P=new Float32Array(g.P),N=new Float32Array(g.N),U=new Float32Array(g.U);let I=new Uint32Array(g.I);const t=Math.min(1,c/tot)*I.length/3|0;
if(I.length/3>t){[I]=S.simplifyWithAttributes(I,P,3,N,3,[.5,.5,.5],null,t*3,.05)}
const map=new Map(),pp=[],nn=[],uu=[],ii=[];for(const i of I){if(!map.has(i)){map.set(i,map.size);for(let a=0;a<3;a++){pp.push(P[i*3+a]);nn.push(N[i*3+a]);lo[a]=Math.min(lo[a],P[i*3+a]);hi[a]=Math.max(hi[a],P[i*3+a])}uu.push(U[i*2],U[i*2+1])}ii.push(map.get(i))}
const mt=j.materials[k],tx=q=>q&&j.images[j.textures[q.index].source].uri,pb=mt.pbrMetallicRoughness||{};const T=[tx(pb.baseColorTexture),tx(mt.normalTexture),tx(pb.metallicRoughnessTexture)].map(x=>x?m+'/'+x:null);T.forEach(x=>x&&(texs[x]=1));
parts.push({P:pp,N:nn,U:uu,I:ii,T,al:mt.alphaMode||0})}
const b64=a=>Buffer.from(a.buffer).toString('base64');
out[name]={lo:lo.map(x=>+x.toFixed(5)),hi:hi.map(x=>+x.toFixed(5)),parts:parts.map(p=>({n:p.P.length/3,T:p.T,al:p.al,pos:b64(Uint16Array.from(p.P,(v,i)=>Math.round((v-lo[i%3])/((hi[i%3]-lo[i%3])||1)*65535))),nor:b64(Int8Array.from(p.N,v=>Math.round(v*127))),uv:b64(new Float32Array(p.U)),idx:b64(p.P.length/3>65535?1/0:new Uint16Array(p.I))}))};
console.log(name,tot|0,'->',parts.map(p=>p.I.length/3+'t '+p.P.length/3+'v').join(' '),hi.map((h,i)=>(h-lo[i]).toFixed(3)).join('x'),JSON.stringify(parts.map(p=>[p.T,p.al])))}}
fs.writeFileSync('props.json',JSON.stringify(out));fs.writeFileSync('texs.json',JSON.stringify(Object.keys(texs)));console.log(fs.statSync('props.json').size/1e6)
