import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from './worker.mjs';

const read=f=>readFileSync(f,'utf8');
const ids=Array.from(read('public/index.html').matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const ref of read('public/app.js').matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(ref[1]),ref[1]);
const demo=read('MEXC-Santas-Sprint.html');
assert.ok(!demo.includes('art/')&&!demo.includes('<script src='));
const completion=readFileSync('game-completion.mp3');
assert.deepEqual(readFileSync('public/game-completion.mp3'),completion);
assert.ok(demo.includes('src="data:audio/mpeg;base64,'+completion.toString('base64')+'"'));
for(const m of demo.matchAll(/<script>(.*?)<\/script>/gs)) new vm.Script(m[1]);

// Drive the actual game loop with a virtual clock and no display.
function simulate(width,height,withHit){
  let now=0,frame,finished=false,n=0,lane=0,hits=0,paused=0;
  let sleighX,clearedAt,safeX;
  const renderer=new Proxy({
    translate(x,y){if(y===height*.922)sleighX=x}
  },{get:(obj,key)=>obj[key]??(()=>({addColorStop(){}}))});
  const track={getContext:()=>renderer};
  const ctx={innerHeight:height,innerWidth:width,devicePixelRatio:2,
    Image:class{naturalWidth=1672;width=1672;height=941},
    document:{querySelector:id=>id==='#village'?{naturalWidth:1672,naturalHeight:941}:track,createElement:()=>track,addEventListener(){}},
    addEventListener(){},performance:{now:()=>now},requestAnimationFrame:f=>{frame=f},cancelAnimationFrame:()=>{frame=null}};
  const game=vm.runInNewContext(read('public/game.js')+'\nSprint',ctx);
  const lanes=[0,1,-1,0,-1,1,0,1,-1,0];
  const dodge=()=>{
    if(lane===lanes[n]){const d=lane===1?-1:1;game.steer(d);lane+=d}
  };
  game.start(lanes,{
    clear(count,where){
      assert.equal(count,++n);assert.notEqual(where,lanes[n-1]);assert.equal(where,lane);
      if(n===10)clearedAt=now;
      if(n<10&&(!withHit||n!==3))queueMove=true;
    },
    hit(count){assert.ok(withHit);assert.equal(count,3);hits++},
    pause(){paused++},move(){},finish(){finished=true}
  });
  let queueMove=false;
  dodge();
  for(let i=0;i<800&&!finished;i++){
    if(i===40){game.pause();assert.equal(frame,null);game.resume()}
    now+=40;const f=frame;frame=null;f(now);
    if(n===10){
      if(now===clearedAt){safeX=sleighX;assert.notEqual(safeX,width/2)}
      if(now-clearedAt<560)assert.equal(sleighX,safeX,'Hold the safe lane while the last tree passes');
      if(now-clearedAt>=1040)assert.equal(sleighX,width/2,'Center the sleigh for delivery');
    }
    if(!frame&&!finished){game.resume();dodge()}
    if(queueMove){dodge();queueMove=false}
  }
  assert.equal(n,10);assert.ok(finished);assert.equal(paused,1);assert.equal(hits,+withHit);
  if(!withHit)assert.ok(now>=21000&&now<21100);
  console.log(width+' × '+height+' simulated in '+now/1000+'s, 10 trees, '+hits+' retries, 1 pause');
}
simulate(1440,900,false);simulate(390,844,true);

// Run Worker requests against SQLite using the D1 method names.
const db=new DatabaseSync(':memory:');db.exec(read('schema.sql'));
const env={DB:{prepare(sql){return{bind(...args){args=args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a);const q=db.prepare(sql);return{first:()=>q.get(...args),run:()=>q.run(...args)}}}}}};
const origin='https://example.test';
const post=(path,data={})=>worker.fetch(new Request(origin+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
const get=path=>worker.fetch(new Request(origin+path),env);
globalThis.CAMPAIGN.postUrl='';
assert.equal((await post('begin')).status,403);
globalThis.CAMPAIGN.postUrl='https://x.com/example/status/123';
const {token,lanes}=await (await post('begin')).json();
assert.equal(lanes.length,10);assert.equal(lanes[0],0);
const photo=process.argv[2]?readFileSync(process.argv[2]):Buffer.concat([Buffer.from([255,216,255,192,0,17,8,2,118,4,176]),Buffer.alloc(2090),Buffer.from([255,217])]);
const data={token,name:'Test Player',handle:'test_player',follow:true,repost:true,safe:lanes.map(l=>l===0?1:0),image:photo.toString('base64')};
assert.equal((await post('finish',data)).status,409);
db.exec('UPDATE attempts SET start_ms=start_ms-22000');
for(const invalid of [{follow:false},{repost:false},{handle:'!bad'},{safe:lanes},{safe:[1]},{name:''},{image:'abc'}])
  assert.equal((await post('finish',{...data,...invalid})).status,400);
const receipt=await (await post('finish',data)).json();assert.ok(receipt.id);
assert.deepEqual(await (await post('finish',data)).json(),receipt);
assert.equal(db.prepare('SELECT COUNT(*) n FROM participants').get().n,1);
assert.equal(db.prepare('SELECT x_username FROM participants').get().x_username,data.handle);
const shared=await (await get('/s/'+receipt.id)).text();
assert.ok(shared.includes('/photo/'+receipt.id+'.jpg')&&!shared.includes(data.handle));
const jpeg=await get('/photo/'+receipt.id+'.jpg');
assert.equal(jpeg.headers.get('content-type'),'image/jpeg');
assert.deepEqual(Buffer.from(await jpeg.arrayBuffer()),photo);
assert.equal((await get('/s/'+token)).status,404);
console.log('Practice gate, input checks, completion records, retry deduplication, share pages and image retrieval passed.');
