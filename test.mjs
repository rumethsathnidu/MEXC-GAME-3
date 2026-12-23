import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from './worker.mjs';
import {standaloneHTML} from './build.mjs';

const read=f=>readFileSync(f,'utf8');
const ids=Array.from(read('public/index.html').matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const ref of read('public/app.js').matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(ref[1]),ref[1]);
const demo=read('MEXC-Santas-Sprint.html');
assert.ok(demo===standaloneHTML(),'The standalone game is outdated. Run node build.mjs.');
assert.ok(demo.includes('globalThis.PRACTICE_ONLY=true;'));
assert.ok(!demo.includes('art/')&&!demo.includes('<script src='));
assert.ok(demo.includes('data:image/svg+xml;base64,'+readFileSync('public/art/gift.svg').toString('base64')));
const completion=readFileSync('game-completion.mp3');
assert.deepEqual(readFileSync('public/game-completion.mp3'),completion);
assert.ok(demo.includes('src="data:audio/mpeg;base64,'+completion.toString('base64')+'"'));
for(const m of demo.matchAll(/<script>(.*?)<\/script>/gs)) new vm.Script(m[1]);

// Drive the actual game loop with a virtual clock and no display.
const {treeCount,practiceLanes,arrival,deliveryTime}=globalThis.COURSE;
const positions=[-1,0,1];
function checkRows(rows){
  assert.equal(rows.length,15);
  assert.equal(rows.flat().length,treeCount);
  assert.deepEqual(rows[0],[0]);
  for(const [i,row] of rows.entries()){
    assert.equal(row.length,practiceLanes[i].length);
    assert.ok(row.length===1||row.length===2);
    assert.equal(new Set(row).size,row.length);
    assert.ok(row.every(l=>positions.includes(l)));
    if(row.length===2)assert.equal(rows[i-1].length,1);
  }
}
checkRows(practiceLanes);
assert.equal(treeCount,20);

// Sample the first crossing using intentionally uneven frames and input between frames.
function checkControls(){
  let now=0,frame;
  const renderer=new Proxy({},{get:(obj,key)=>obj[key]??(()=>({addColorStop(){}}))});
  const track={naturalWidth:1672,naturalHeight:941,getContext:()=>renderer,
    getBoundingClientRect:()=>({right:65,top:495}),setPointerCapture(){}};
  const ctx={COURSE:globalThis.COURSE,innerHeight:568,innerWidth:320,devicePixelRatio:2,
    Image:class{},document:{querySelector:()=>track,createElement:()=>track,addEventListener(){}},
    addEventListener(){},performance:{now:()=>now},requestAnimationFrame:f=>{
      assert.ok(!frame);frame=f;
    },cancelAnimationFrame:()=>{frame=null}};
  const game=vm.runInNewContext(read('public/game.js')+'\nSprint',ctx);
  const calls=[];
  function step(time){
    now=time;
    const callback=frame;frame=null;callback(now);
  }
  function start(){
    calls.length=0;now=0;
    game.start(practiceLanes,{
      clear:(n,l)=>calls.push(['clear',n,l]),move:()=>calls.push('move'),
      hit:n=>calls.push(['hit',n]),pause:()=>calls.push('pause')
    });
    for(let t=50;t<=2200;t+=50)step(t);
  }
  start();
  step(2260);game.steer(1);step(2320);
  assert.deepEqual(calls,['move',['hit',0]],'Moving far enough after the crossing is too late');
  assert.equal(frame,null);
  start();
  now=2250;game.steer(-1);step(2260);step(2320);
  assert.deepEqual(calls,['move',['hit',0]],'A turn cannot apply to the time before the input');
  start();
  const down={isPrimary:true,button:0,pointerId:7,clientX:200};
  track.onpointerdown(down);
  track.onpointermove({...down,pointerId:8,clientX:250});
  track.onpointerup({...down,clientX:140});
  step(2260);step(2320);
  assert.deepEqual(calls,['move',['clear',1,-1]],'A quick swipe may have only down and up events');
  start();
  track.onpointerdown(down);step(2260);step(2320);
  game.resume();track.onpointerup({...down,clientX:250});
  assert.deepEqual(calls,[['hit',0]],'Discard the previous swipe on retry');
  game.stop();
}
checkControls();

function simulate(width,height,lanes,hitLane){
  let now=0,frame,finished=false,n=0,lane=0,hits=0,paused=0;
  let sleighX,clearedAt,safeX,retrying=false,trees=[];
  let house,previousHouse,spriteBottom;
  const gift={naturalWidth:200,naturalHeight:224};
  let giftFrames=0,canvases=0,hooves=[],leftUp=false,rightUp=false;
  const renderer=new Proxy({
    translate(x,y){spriteBottom=y;if(y===height*.922)sleighX=x},
    drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh){
      if(img===gift){
        assert.equal(cleared,treeCount);
        assert.ok(sw>0&&sh>sw);
        giftFrames++;
      }
      if(sx===48&&sy===619)trees.push(dh);
      if(sx===627&&sy===619){
        house={size:dh,alpha:this.globalAlpha};
        const horizon=height*(width<height?.34:.32);
        const depth=dh/(Math.min(height,width*1.7)*.73);
        const road=horizon+(.735*height-horizon)*depth;
        const foundation=spriteBottom-38*dh/sh;
        assert.ok(Math.abs(foundation-road)<.5,'The stone foundation must stay on the road');
      }
      if(sx===143&&sy===516)hooves.push(dy);
    }
  },{get:(obj,key)=>obj[key]??(()=>({addColorStop(){}}))});
  const track={getContext:()=>renderer,getBoundingClientRect:()=>({right:0}),setPointerCapture(){}};
  const ctx={COURSE:globalThis.COURSE,innerHeight:height,innerWidth:width,devicePixelRatio:2,
    Image:class{naturalWidth=1672;width=1672;height=941},
    document:{querySelector:id=>id==='#gift'?gift:id==='#village'?{naturalWidth:1672,naturalHeight:941}:track,
      createElement(){canvases++;return {getContext:()=>renderer}},addEventListener(){}},
    addEventListener(){},performance:{now:()=>now},requestAnimationFrame:f=>{
      assert.ok(!frame,'Only one game loop may run');frame=f;
    },cancelAnimationFrame:()=>{frame=null}};
  const game=vm.runInNewContext(read('public/game.js')+'\nSprint',ctx);
  let cleared=0;
  const dodge=()=>{
    const open=positions.filter(l=>!lanes[n].includes(l));
    const goal=n===3&&hitLane!==undefined&&!hits?hitLane:
      open.sort((a,b)=>Math.abs(a-lane)-Math.abs(b-lane))[0];
    while(lane!==goal){const d=Math.sign(goal-lane);game.steer(d);lane+=d}
  };
  game.start(lanes,{
    clear(count,where){
      assert.ok(!lanes[n].includes(where));assert.equal(where,lane);
      cleared+=lanes[n].length;
      assert.equal(count,cleared);
      n++;
      if(n===lanes.length)clearedAt=now;
      else queueMove=true;
    },
    hit(count){
      assert.equal(lane,hitLane);assert.equal(count,3);assert.equal(n,3);hits++;
      assert.equal(trees.filter(h=>h===Math.max(...trees)).length,2);
    },
    pause(){paused++},move(){},finish(){finished=true}
  });
  let queueMove=false;
  dodge();
  for(let i=0;i<1200&&!finished;i++){
    if(i===40){game.pause();assert.equal(frame,null);game.resume();game.resume()}
    trees=[];house=undefined;hooves=[];
    now+=40;const f=frame;frame=null;f(now);
    assert.equal(hooves.length,4);
    leftUp ||= hooves[0]<hooves[1]-20;
    rightUp ||= hooves[1]<hooves[0]-20;
    if(previousHouse){
      assert.ok(house && house.size>=previousHouse.size && house.size<previousHouse.size*1.03,
        'The house should approach continuously, including as the last tree passes');
      assert.ok(house.alpha>=previousHouse.alpha && house.alpha-previousHouse.alpha<.09);
    }else if(house){
      assert.ok(n<lanes.length && house.alpha<.09,'Fade in the house before clearing the final tree');
    }
    previousHouse=house;
    if(retrying){
      assert.ok(trees.length&&Math.max(...trees)<height*.2,'Retry must not redraw the cleared tree');
      retrying=false;
    }
    if(n===lanes.length){
      if(now===clearedAt){
        assert.equal(house.alpha,1);
        safeX=sleighX;
        assert.equal(safeX,width/2+lane*Math.min(width*.258,height*.32));
      }
      if(now-clearedAt<560)assert.equal(sleighX,safeX,'Hold the safe lane while the last tree passes');
      if(now-clearedAt>=1040)assert.equal(sleighX,width/2,'Center the sleigh for delivery');
    }
    if(!frame&&!finished){retrying=true;game.resume();dodge()}
    if(queueMove){dodge();queueMove=false}
  }
  assert.ok(house.size>Math.min(width*1.7,height)*.39);
  assert.ok(giftFrames>25,'The gift should stay visible through the toss and landing');
  assert.equal(canvases,3,'Reuse the background, lamp and deer canvases throughout the run');
  assert.ok(leftUp&&rightUp,'Hind legs should alternate');
  assert.ok(hooves.every(y=>y===hooves[0]),'All four hind hooves settle at the house');
  assert.equal(cleared,treeCount);assert.ok(finished);assert.equal(paused,1);assert.equal(hits,Number(hitLane!==undefined));
  game.resume();assert.equal(frame,null);
  if(!hits){
    const duration=(arrival(lanes.length-1)+deliveryTime)*1000;
    assert.ok(now>=duration&&now<=duration+40);
  }
  console.log(width+' × '+height+' simulated in '+now/1000+'s, '+treeCount+' trees, '+hits+' retries, 1 pause');
}
simulate(1440,900,practiceLanes);
simulate(390,844,practiceLanes,0);
simulate(844,390,practiceLanes.with(-1,[1]),1);

// Run Worker requests against SQLite using the D1 method names.
const db=new DatabaseSync(':memory:');db.exec(read('schema.sql'));
db.exec(read('schema.sql')); // Safe to initialize again on an existing deployment.
const env={DB:{
  batch:statements=>statements.map(s=>s.run()),
  prepare(sql){
    return {bind(...args){
      args=args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a);
      const q=db.prepare(sql);
      return {first:()=>q.get(...args),run:()=>q.run(...args)};
    }};
  }
}};
const origin='https://example.test';
const post=(path,data={})=>worker.fetch(new Request(origin+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
const get=path=>worker.fetch(new Request(origin+path),env);
globalThis.CAMPAIGN.postUrl='';
assert.equal((await post('begin')).status,403);
globalThis.CAMPAIGN.postUrl='https://x.com/example/status/123';
const {token,lanes,campaign}=await (await post('begin')).json();
assert.equal(campaign,globalThis.CAMPAIGN.postUrl);
checkRows(lanes);
simulate(390,844,lanes);
// Structural fixture for the header checks. Optionally exercise a real browser export.
const photo=process.argv[2]?readFileSync(process.argv[2]):Buffer.concat([
  Buffer.from([255,216,255,192,0,17,8,2,118,4,176,3,1,34,0,2,17,1,3,17,1]),
  Buffer.from([255,218,0,12,3,1,0,2,17,3,17,0,63,0]),Buffer.alloc(2090),Buffer.from([255,217])
]);
const data={token,name:'Test Player',handle:'test_player',follow:true,repost:true,safe:lanes.map(row=>positions.find(l=>!row.includes(l))),image:photo.toString('base64')};
assert.equal((await post('finish',data)).status,409);
db.exec('UPDATE attempts SET start_ms=start_ms-22000');
assert.equal((await post('finish',data)).status,409);
// A clean run must be accepted as soon as the gift lands.
const finishMs=Math.ceil((arrival(lanes.length-1)+deliveryTime)*1000);
db.prepare('UPDATE attempts SET start_ms=?').run(Date.now()-finishMs);
const badScan=Buffer.from(photo);
let marker=2;
while(marker<badScan.length-4&&badScan[marker+1]!==218)marker+=2+badScan.readUInt16BE(marker+2);
assert.equal(badScan[marker+1],218);
badScan[marker+4]=0;
for(const blocked of lanes[3]){
  const unsafe=data.safe.with(3,blocked);
  assert.equal((await post('finish',{...data,safe:unsafe})).status,400);
}
for(const invalid of [{follow:false},{repost:false},{handle:'!bad'},{safe:lanes},{safe:[1]},{name:''},
  {name:' \u200B '},{name:'bad\u2028name'},{name:'\uD800'},{name:'a\u0085b'},
  {name:'a'.repeat(33)},{token:[token]},{image:'abc'},{image:badScan.toString('base64')},
  {image:photo.subarray(0,-2).toString('base64')}])
  assert.equal((await post('finish',{...data,...invalid})).status,400);
const [one,two]=await Promise.all([post('finish',data),post('finish',data)]);
assert.equal(one.status,200);assert.equal(two.status,200);
const receipt=await one.json();assert.ok(receipt.id);
assert.deepEqual(await two.json(),receipt);
assert.deepEqual(await (await post('finish',data)).json(),receipt);
assert.equal(db.prepare('SELECT COUNT(*) n FROM participants').get().n,1);
assert.equal(db.prepare('SELECT x_username FROM participants').get().x_username,data.handle);
const shared=await (await get('/s/'+receipt.id)).text();
assert.ok(shared.includes('/photo/'+receipt.id+'.jpg')&&!shared.includes(data.handle));
const jpeg=await get('/photo/'+receipt.id+'.jpg');
assert.equal(jpeg.headers.get('content-type'),'image/jpeg');
assert.deepEqual(Buffer.from(await jpeg.arrayBuffer()),photo);
for(const path of ['/photo/'+receipt.id+'.jpg','/s/'+receipt.id,'/s/missing']){
  const head=await worker.fetch(new Request(origin+path,{method:'HEAD'}),env);
  assert.equal(head.status,path==='/s/missing'?404:200);
  assert.equal(head.body,null);
}
assert.equal(globalThis.ENTRY.validName('🎄 Test'),true);
assert.equal(globalThis.ENTRY.validId('-'.repeat(36)),false);
assert.equal((await get('/s/'+token)).status,404);
assert.equal((await post('finish',{...data,image:'a'.repeat(650001)})).status,413);
assert.equal((await post('missing')).status,404);
assert.equal((await get('/api/begin')).status,403);
const old=await (await post('begin')).json();
db.exec('UPDATE attempts SET start_ms=0');
assert.equal((await post('finish',{...data,token:old.token})).status,409);
await post('begin');
assert.equal(db.prepare('SELECT COUNT(*) n FROM attempts').get().n,1);
assert.deepEqual(await (await post('finish',data)).json(),receipt);
globalThis.CAMPAIGN.postUrl='https://x.com/example/status/456';
assert.equal((await post('finish',data)).status,409);
globalThis.CAMPAIGN.postUrl='';
assert.equal((await get('/photo/'+receipt.id+'.jpg')).status,200);
console.log('Practice gate, input checks, completion records, retry deduplication, share pages and image retrieval passed.');
