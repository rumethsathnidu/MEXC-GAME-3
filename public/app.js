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
$('dots').innerHTML='<i></i>'.repeat(10);
let muted=false,ac, riding=false;
const music=$('music'),completion=$('completion');
music.volume=.34;
let completionBuffer,completionSource;
// Decode during the ride so mobile browsers can play the clip on the unlocked context.
async function prepareCompletion(){
  if(!ac||completionBuffer||completion.src.startsWith('file:'))return;
  try{
    const response=await fetch(completion.src);
    completionBuffer=await ac.decodeAudioData(await response.arrayBuffer());
  }catch{} // The audio element can still play the file directly.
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
  if(muted)ac?.suspend();else{sound();tone(781)}
};
const full=document.fullscreenEnabled;
$('expand').hidden=!full;
$('expand').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('expand').hidden=true}
};
document.onfullscreenchange=()=>$('expand').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen');
let showSnow=true;
function snowfall(){
  const canvas=$('snow'),ctx=canvas.getContext('2d');
  let flakes=[],previous=0;
  function size(){
    canvas.width=innerWidth;canvas.height=innerHeight;
    flakes=Array.from({length:Math.min(155,innerWidth*.115)},()=>[Math.random()*innerWidth,Math.random()*innerHeight,Math.random()*1.65+.4]);
  }
  function draw(t){
    requestAnimationFrame(draw);
    if(!showSnow||motion.matches||t-previous<33)return;
    const dt=Math.min(t-previous,65)*.001;previous=t;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(const p of flakes){
      p[1]+=dt*(14+15*p[2]);p[0]+=dt*(6+Math.sin(t*.001+p[1]*.01)*10);
      if(p[1]>innerHeight)p[1]=-3;
      if(p[0]>innerWidth)p[0]=-2;
      ctx.fillStyle='rgba(255,255,255,'+(.32+p[2]*.21)+')';
      ctx.beginPath();ctx.arc(...p,0,Math.PI*2);ctx.fill();
    }
  }
  size();addEventListener('resize',size);requestAnimationFrame(draw);
}
snowfall();
let active,session,identity,run,photoURL,pending=false;
function panel(id,heading){
  active=id;
  for(const s of ['helpPanel','entry','breakPanel','finish'])$(s).hidden=s!==id;
  $('heading').textContent=heading;
  $('closePanel').hidden=id==='breakPanel'||pending;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function leave(){
  if(pending||active==='breakPanel')return;
  if(active==='finish')home();else modal.close();
}
modal.oncancel=e=>{e.preventDefault();leave()};
$('closePanel').onclick=leave;$('gotIt').onclick=leave;
$('instructions').onclick=()=>panel('helpPanel','How to play');
$('join').onclick=()=>{sound();tone(783);tone(1046,.3,.09);panel('entry','Join the sprint')};
function home(){
  completionSource?.stop();completionSource=null;completion.pause();
  soundtrack(false);Sprint.stop();modal.close();$('home').hidden=false;$('sky').hidden=false;
  $('hud').hidden=$('game').hidden=$('pauseGame').hidden=true;
  $('expand').hidden=!full;showSnow=true;active=null;
}
$('quit').onclick=home;
$('again').onclick=()=>{home();panel('entry','Join the sprint')};
function progress(n){
  $('count').textContent=n+' / 10';
  Array.from($('dots').children).forEach((dot,i)=>dot.classList.toggle('on',i<n));
}
async function api(action,body){
  const res=await fetch('/api/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw new Error('Request failed');
  return res.json();
}
function resetField(e){e.target.setCustomValidity('')}
$('player').oninput=resetField;
$('entry').onsubmit=async e=>{
  e.preventDefault();if(pending)return;
  const name=$('player').value.trim().normalize('NFC'),handle=$('handle').value.replace(/^@/,'');
  if(!$('follow').checked||!$('repost').checked||!/^\w{1,15}$/.test(handle))return;
  if(!name||/[\x00-\x1F\x7f\u202A-\u202E\u2066-\u2069]/u.test(name)){
    $('player').setCustomValidity('Please enter a display name without control characters.');$('player').reportValidity();return;
  }
  sound();prepareCompletion();music.currentTime=0;soundtrack(true);pending=true;$('error').textContent='';$('launch').disabled=true;$('closePanel').hidden=true;
  try{
    await Promise.all([Sprint.ready(),$('hero').decode(),$('titleArt').decode(),$('logo').decode()]);
    session=practice?{lanes:[0,1,-1,0,-1,1,0,1,-1,0]}:await api('begin',{});
    identity={name,handle,follow:$('follow').checked,repost:$('repost').checked};
    run={safe:[]};modal.close();active=null;
    $('home').hidden=$('sky').hidden=$('expand').hidden=true;
    $('hud').hidden=$('game').hidden=$('pauseGame').hidden=false;
    showSnow=false;$('snow').width=innerWidth;
    progress(0);$('hint').textContent=matchMedia('(pointer:coarse)').matches?'Swipe or tap the arrows':'Use ← and → to steer';
    tone(523);tone(659,.28,.11);tone(784,.36,.22);
    Sprint.start(session.lanes,{
      hit(n){soundtrack(false);tone(240,.4);tone(157,.38,.16);$('breakText').textContent='You’ve cleared '+n+' of 10 trees. Change lanes to get past this one.';$('resume').textContent='Retry this tree';panel('breakPanel','Snowy detour!')},
      pause(){soundtrack(false);$('breakText').textContent='Your sleigh is waiting.';$('resume').textContent='Resume';panel('breakPanel','Sprint paused')},
      move(){$('hint').textContent='';tone(440,.1)},
      clear(n,lane){run.safe.push(lane);progress(n);tone(784,.21);tone(1046,.3,.09);if(n===10)$('hint').textContent='Delivering the present…'},
      finish
    });
  }catch(err){soundtrack(false);console.error(err);$('error').textContent='Couldn’t start the sprint. Check the connection and try again.'}
  finally{pending=false;$('launch').disabled=false;$('closePanel').hidden=false}
};
$('pauseGame').onclick=Sprint.pause;
$('resume').onclick=()=>{modal.close();active=null;soundtrack(true);Sprint.resume()};
$('goLeft').onclick=()=>Sprint.steer(-1);$('goRight').onclick=()=>Sprint.steer(1);
async function makePhoto(){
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
  line('10 trees dodged. Present delivered.',25,548,'#d4ecff');
  if(practice)line('PRACTICE RUN',17,597,'#ffdc56');
  return cv.toDataURL('image/jpeg',.88);
}
function xIntent(link){
  const url=new URL('https://twitter.com/intent/tweet');
  url.searchParams.set('text','I completed MEXC Santa’s Sprint! 🎄 10 trees dodged and one present delivered. Can you make the delivery too? @'+profile+' #'+cfg.hashtag);
  if(link)url.searchParams.set('url',link);
  $('share').href=url.href;
}
async function save(){
  pending=true;$('retrySave').hidden=$('again').hidden=$('closePanel').hidden=true;
  $('status').textContent='Saving your completion…';
  try{
    const {id}=await api('finish',{...identity,...run,token:session.token,image:$('photo').src.split(',')[1]});
    if(!/^[0-9a-f-]{36}$/.test(id))throw new Error('Invalid receipt');
    photoURL=location.origin+'/photo/'+id+'.jpg';
    xIntent(location.origin+'/s/'+id);$('status').textContent='Your campaign entry is saved.';
    $('copy').hidden=false;$('shareHint').textContent='Your X post includes a link to this card. You can also save and attach the photo.';
  }catch{
    $('status').textContent='Entry not saved yet. Retry before leaving this screen.';$('retrySave').hidden=false;
    $('shareHint').textContent='Save your photo and attach it to your post.';
  }finally{
    $('share').hidden=$('again').hidden=$('closePanel').hidden=pending=false;
  }
}
async function finish(){
  soundtrack(false);
  playCompletion();
  $('hint').textContent='';$('pauseGame').hidden=true;
  $('photo').src=$('download').href=await makePhoto();$('download').download='Santa-Sprint-'+identity.handle+'.jpg';
  $('retrySave').hidden=$('copy').hidden=$('manualLink').hidden=true;
  $('shareHint').textContent='';xIntent(cfg.postUrl);panel('finish','Present delivered!');
  if(practice){
    $('status').textContent='Practice complete. No campaign entry was sent.';
    $('shareHint').textContent='Save your photo and attach it to your post on X. Live photo links are available during the campaign.';
  }else{$('share').hidden=true;await save()}
}
$('retrySave').onclick=save;
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(photoURL);$('shareHint').textContent='Photo link copied!'}
  catch{$('manualLink').hidden=false;$('manualLink').value=photoURL;$('manualLink').select()}
};
