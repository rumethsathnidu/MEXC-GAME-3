'use strict';
const $=id=>document.getElementById(id);
const cfg=globalThis.CAMPAIGN,profile=cfg.profile.replace(/^@/,'');
const practice=!cfg.postUrl || location.protocol==='file:' || globalThis.PRACTICE_ONLY;
const modal=$('modal'),motion=matchMedia('(prefers-reduced-motion: reduce)');
const profileUrl='https://x.com/'+profile;
$('profile').href=profileUrl;$('profile').querySelector('span').textContent='Follow @'+profile;
$('post').href=cfg.postUrl||profileUrl;
if(!cfg.postUrl)$('post').querySelector('span').textContent='Like & repost · Post coming soon';
$('note').textContent=practice?'Practice mode · Try both checkboxes to preview entry.':'Complete both tasks on X, then confirm below.';
$('privacy').textContent=practice?'Practice runs stay on this device. No campaign entry is submitted.':'Organizers receive your name, X username and confirmations when you finish. Your share link shows your display name only.';
const {treeCount,practiceLanes}=globalThis.COURSE;
const {validName,validHandle,validId,maxPhotoLength}=globalThis.ENTRY;
$('treeCount').textContent=treeCount;
$('dots').innerHTML='<i></i>'.repeat(treeCount);
let muted=false,ac, riding=false;
const music=$('music'),completion=$('completion');
music.volume=.34;
let completionBuffer,completionSource,decoding=false;
const tones=new Set();
// Decode during the ride so mobile browsers can play the clip on the unlocked context.
async function prepareCompletion(){
  if(muted||!ac||completionBuffer||decoding||completion.src.startsWith('file:'))return;
  decoding=true;
  try{
    const response=await fetch(completion.src);
    completionBuffer=await ac.decodeAudioData(await response.arrayBuffer());
  }catch{} // The audio element can still play the file directly.
  finally{decoding=false}
}
function playCompletion(){
  if(muted)return;
  if(completionBuffer&&ac.state==='running'){
    completionSource=ac.createBufferSource();
    completionSource.buffer=completionBuffer;
    completionSource.connect(ac.destination);
    completionSource.start();
  }else{
    completion.currentTime=0;
    completion.play().catch(()=>{});
  }
}
function soundtrack(play){
  riding=play;
  if(play&&!muted)music.play().catch(()=>{});
  else music.pause();
}
function tone(freq,duration=.25,delay=0){
  if(muted||!ac)return;
  const osc=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+delay;
  tones.add(osc);osc.onended=()=>tones.delete(osc);
  osc.type='sine';osc.frequency.value=freq;osc.connect(g);g.connect(ac.destination);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.075,t+.012);
  g.gain.exponentialRampToValueAtTime(.0001,t+duration);osc.start(t);osc.stop(t+duration+.01);
}
function sound(){
  if(!muted && window.AudioContext){
    try{ac??=new AudioContext();if(ac.state==='suspended')ac.resume().catch(()=>{})}catch{}
  }
}
$('audio').onclick=()=>{
  muted=!muted;
  $('audio').querySelector('use').setAttribute('href',muted?'#quiet':'#sound');
  $('audio').setAttribute('aria-label',muted?'Enable sound':'Mute sound');
  soundtrack(riding);
  completion.muted=muted;
  if(muted){
    // Suspending the context would replay pending notes on the next unmute.
    for(const osc of tones)osc.stop();
    completionSource?.stop();completionSource=null;completion.pause();
  }else{sound();if(riding)prepareCompletion();tone(781)}
};
const full=document.fullscreenEnabled;
$('expand').hidden=!full;
$('expand').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('expand').hidden=true}
};
document.onfullscreenchange=()=>$('expand').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen');
function snowfall(){
  const canvas=$('snow'),ctx=canvas.getContext('2d');
  let flakes=[],previous=0,frame;
  function sync(){
    cancelAnimationFrame(frame);
    canvas.hidden=motion.matches||$('home').hidden||document.hidden||modal.open;
    if(canvas.hidden)return;
    canvas.width=innerWidth;canvas.height=innerHeight;
    flakes=Array.from({length:Math.min(155,canvas.width*.115)},()=>[Math.random()*canvas.width,Math.random()*canvas.height,Math.random()*1.65+.4]);
    frame=requestAnimationFrame(draw);
  }
  function draw(t){
    frame=requestAnimationFrame(draw);
    if(t-previous<33)return;
    const dt=Math.min(t-previous,65)*.001;previous=t;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='#fff';
    for(const p of flakes){
      p[1]+=dt*(14+15*p[2]);p[0]+=dt*(6+Math.sin(t*.001+p[1]*.01)*10);
      if(p[1]>canvas.height)p[1]=-3;
      if(p[0]>canvas.width)p[0]=-2;
      ctx.globalAlpha=.32+p[2]*.21;
      ctx.beginPath();ctx.arc(...p,0,Math.PI*2);ctx.fill();
    }
  }
  sync();addEventListener('resize',sync);motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  return sync;
}
const syncSnow=snowfall();
let active,session,identity,run,photoURL,pending=false;
function panel(id,heading){
  active=id;
  for(const s of ['helpPanel','entry','breakPanel','finish'])$(s).hidden=s!==id;
  $('heading').textContent=heading;
  $('closePanel').hidden=id==='breakPanel'||pending;
  if(!modal.open)modal.showModal();
  syncSnow();
  modal.scrollTop=0;
}
function leave(){
  if(pending||active==='breakPanel')return;
  if(active==='finish')home();else{modal.close();active=null;syncSnow()}
}
modal.oncancel=e=>{e.preventDefault();leave()};
$('closePanel').onclick=leave;$('gotIt').onclick=leave;
$('instructions').onclick=()=>panel('helpPanel','How to play');
$('join').onclick=()=>{sound();tone(783);tone(1046,.3,.09);panel('entry','Join the sprint')};
function home(){
  completionSource?.stop();completionSource=null;completion.pause();
  soundtrack(false);Sprint.stop();modal.close();$('home').hidden=false;$('sky').hidden=false;
  $('hud').hidden=$('game').hidden=$('pauseGame').hidden=true;
  $('expand').hidden=!full;syncSnow();active=null;
  session=identity=run=photoURL=null;
  $('photo').removeAttribute('src');$('download').removeAttribute('href');$('manualLink').value='';
}
$('quit').onclick=home;
$('again').onclick=()=>{home();panel('entry','Join the sprint')};
const dots=$('dots').children;
let previousCount=0;
function progress(n){
  $('count').textContent=n+' / '+treeCount;
  for(let i=Math.min(n,previousCount);i<Math.max(n,previousCount);i++)dots[i].classList.toggle('on',i<n);
  previousCount=n;
}
async function api(action,body){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const res=await fetch('/api/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
    if(!res.ok)throw Object.assign(new Error('Request failed'),{status:res.status});
    return await res.json();
  }finally{clearTimeout(timer)}
}
async function loadArtwork(){
  let timer;
  try{
    await Promise.race([
      Sprint.ready($('hero'),$('titleArt'),$('logo')),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Artwork timeout')),15000)})
    ]);
  }finally{clearTimeout(timer)}
}
function resetField(e){e.target.setCustomValidity('')}
$('player').oninput=resetField;
$('entry').onsubmit=async e=>{
  e.preventDefault();if(pending)return;
  const name=$('player').value.trim().normalize('NFC'),handle=$('handle').value.replace(/^@/,'');
  const follow=$('follow').checked,repost=$('repost').checked;
  if(!follow||!repost||!validHandle(handle))return;
  if(!validName(name)){
    $('player').setCustomValidity('Use 1–32 characters without control characters.');$('player').reportValidity();return;
  }
  pending=true;$('error').textContent='';$('closePanel').hidden=true;
  for(const field of $('entry').elements)field.disabled=true;
  try{
    sound();prepareCompletion();music.currentTime=0;soundtrack(true);
    await loadArtwork();
    session=practice?{lanes:practiceLanes}:await api('begin',{});
    if(!practice&&session.campaign!==cfg.postUrl)throw Object.assign(new Error('Campaign changed'),{status:403});
    if(!Array.isArray(session.lanes)||session.lanes.length!==practiceLanes.length||
       session.lanes.some((row,i)=>!Array.isArray(row)||row.length!==practiceLanes[i].length||
         new Set(row).size!==row.length||row.some(l=>![-1,0,1].includes(l)))||(!practice&&!validId(session.token)))throw new Error('Invalid route');
    identity={name,handle,follow,repost};
    run={safe:[]};modal.close();active=null;
    $('home').hidden=$('sky').hidden=$('expand').hidden=true;
    $('hud').hidden=$('game').hidden=$('pauseGame').hidden=false;
    syncSnow();
    progress(0);$('hint').textContent=matchMedia('(pointer:coarse)').matches?'Swipe or tap the arrows':'Use ← and → to steer';
    tone(523);tone(659,.28,.11);tone(784,.36,.22);
    Sprint.start(session.lanes,{
      hit(n){soundtrack(false);tone(240,.4);tone(157,.38,.16);$('breakText').textContent='You’ve cleared '+n+' of '+treeCount+' trees. Steer into an open lane to clear this row.';$('resume').textContent='Retry this row';panel('breakPanel','Snowy detour!')},
      pause(){soundtrack(false);$('breakText').textContent='Your sleigh is waiting.';$('resume').textContent='Resume';panel('breakPanel','Sprint paused')},
      move(){$('hint').textContent='';tone(440,.1)},
      clear(n,lane){run.safe.push(lane);progress(n);tone(784,.21);tone(1046,.3,.09);if(n===treeCount)$('hint').textContent='Delivering the present…'},
      finish
    });
  }catch(err){
    soundtrack(false);
    if(!modal.open){home();panel('entry','Join the sprint')}
    $('error').textContent=err.status===403?'Campaign unavailable. Refresh this page to check for updates.':'Couldn’t start the sprint. Check the connection and try again.';
  }finally{
    pending=false;
    for(const field of $('entry').elements)field.disabled=false;
    $('closePanel').hidden=active==='breakPanel';
  }
};
$('pauseGame').onclick=Sprint.pause;
$('resume').onclick=()=>{modal.close();active=null;sound();soundtrack(true);Sprint.resume()};
$('goLeft').onclick=()=>Sprint.steer(-1);$('goRight').onclick=()=>Sprint.steer(1);
function makePhoto(){
  const cv=document.createElement('canvas');cv.width=1200;cv.height=630;
  const b=cv.getContext('2d'),sky=$('village');
  b.drawImage(sky,0,0,1200,630);
  const grad=b.createLinearGradient(0,0,820,0);
  grad.addColorStop(0,'#02114aee');grad.addColorStop(.64,'#02114aa1');grad.addColorStop(1,'#02114a00');
  b.fillStyle=grad;b.fillRect(0,0,1200,630);
  b.drawImage($('logo'),60,50,173,32);
  b.save();b.translate(867,327);b.rotate(-.11);b.drawImage($('hero'),-302,-201,604,402);b.restore();
  b.drawImage($('titleArt'),62,123,356,237);
  function line(label,size,y,color){
    do{b.font='900 '+size--+'px system-ui, sans-serif'}while(b.measureText(label).width>505&&size>18);
    b.fillStyle=color;b.fillText(label,62,y,510);
  }
  line(identity.name,56,443,'#ffdc56');
  line('Challenge completed!',36,500,'white');
  line(treeCount+' trees dodged. Present delivered.',25,548,'#d4ecff');
  if(practice)line('PRACTICE RUN',17,597,'#ffdc56');
  const prefix='data:image/jpeg;base64,';
  for(const quality of [.88,.75,.6]){
    const jpeg=cv.toDataURL('image/jpeg',quality);
    if(jpeg.startsWith(prefix)&&jpeg.length-prefix.length<=maxPhotoLength)return jpeg;
  }
  throw new Error('Could not export the completion card');
}
function xIntent(link){
  const url=new URL('https://twitter.com/intent/tweet');
  const message=[
    'Just completed MEXC Santa’s Sprint 🎅',
    treeCount+' trees dodged & Delivered the present 🎁',
    'Join the fun and grab your chance to win upto $100 in rewards by @'+profile,
    '#'+cfg.hashtag
  ].join('\n\n');
  // Keep the link on its own line directly below the hashtag.
  url.searchParams.set('text',link?message+'\n'+link:message);
  $('share').href=url.href;
}
async function save(){
  if(pending)return;
  pending=true;$('retrySave').hidden=$('again').hidden=$('closePanel').hidden=$('share').hidden=true;
  $('status').textContent='Preparing your photo…';
  try{
    if($('photo').hidden){
      $('photo').src=$('download').href=makePhoto();
      $('download').download='Santa-Sprint-'+identity.handle+'.jpg';
      $('photo').hidden=$('download').hidden=false;
    }
    if(practice){
      $('status').textContent='Practice complete. No campaign entry was sent.';
      $('shareHint').textContent='Save your photo and attach it to your post on X. Live photo links are available during the campaign.';
      return;
    }
    $('status').textContent='Saving your completion…';
    const {id}=await api('finish',{...identity,...run,token:session.token,image:$('photo').src.split(',')[1]});
    if(!validId(id))throw new Error('Invalid receipt');
    photoURL=location.origin+'/photo/'+id+'.jpg';
    xIntent(location.origin+'/s/'+id);$('status').textContent='Your campaign entry is saved.';
    $('copy').hidden=false;$('shareHint').textContent='Your X post includes a link to this card. You can also save and attach the photo.';
  }catch(err){
    const expired=err.status===409||err.status===403;
    const missing=$('photo').hidden;
    $('retrySave').hidden=expired;
    $('retrySave').textContent=missing?'Retry photo':'Retry submission';
    $('status').textContent=missing?'Couldn’t create your photo. Try again.':
      expired?'This run is no longer valid. Refresh the page to start again.':
      'Entry not confirmed. Retry before leaving this screen.';
    $('shareHint').textContent=missing?'':'Save your photo and attach it to your post.';
  }finally{
    $('share').hidden=$('again').hidden=$('closePanel').hidden=pending=false;
  }
}
function finish(){
  soundtrack(false);
  playCompletion();
  $('hint').textContent='';$('pauseGame').hidden=true;
  $('photo').hidden=$('download').hidden=$('retrySave').hidden=$('copy').hidden=$('manualLink').hidden=true;
  $('shareHint').textContent='';xIntent(cfg.postUrl);panel('finish','Present delivered!');
  save();
}
$('retrySave').onclick=save;
$('copy').onclick=async()=>{
  const link=photoURL;
  if(!link)return;
  try{
    await navigator.clipboard.writeText(link);
    if(photoURL!==link)return;
    $('manualLink').hidden=true;
    $('shareHint').textContent='Photo link copied!';
  }catch{
    if(photoURL!==link)return;
    $('shareHint').textContent='Copy the selected photo link above.';
    const field=$('manualLink');
    field.hidden=false;field.value=link;field.focus();field.select();
  }
};
