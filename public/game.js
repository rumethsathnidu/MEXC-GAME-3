// All movement and collision tests use the same elapsed simulation time.
const Sprint = (() => {
  const track = document.querySelector('#game'), c = track.getContext('2d');
  const world = new Image(), pine = new Image(), sky = document.querySelector('#village');
  const gift=document.querySelector('#gift');
  world.src='art/world.webp'; pine.src='art/pine.webp';
  function decode(image){
    // A failed image stays broken until its URL is requested again.
    if(image.complete&&!image.naturalWidth)image.src=image.src;
    return image.decode();
  }
  const ready = (...extra) => Promise.all([world,pine,sky,gift,...extra].map(decode));
  const rects = {santa:[104,2,430,614],tree:[48,619,526,633],house:[627,619,599,631]};
  const {practiceLanes,arrival,deliveryTime}=globalThis.COURSE;
  const lastRow=practiceLanes.length-1,end=arrival(lastRow);
  const treeExit=.59, tossStart=.44;
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  let w,h,horizon,lane,scale,teamY,crossingY,elapsed,last,x,target,passed,cleared,route,mode='off',events,animation;
  let background,shade,finishLane,firstVisible;
  const sides=[-1,1];
  const snowOffsets=Array.from({length:135},(_,i)=>Math.sin(i*648.78)*1.4);
  const spray=Array.from({length:13},(_,j)=>.1+.12*Math.sin(j*23));
  const scenery=Array.from({length:Math.ceil((end+deliveryTime)*2.45)+27},(_,k)=>({
    offset:.20+.055*Math.sin(k*83.37),height:.76+.19*Math.cos(k*22.4)
  }));
  function resize(){
    w=Math.max(1,innerWidth);h=Math.max(1,innerHeight);
    const d=Math.min(2,devicePixelRatio,Math.sqrt(2600000/(w*h)));
    track.width=Math.round(w*d);track.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);
    lane=Math.min(w*.258,h*.32);scale=Math.min(h,w*1.7);
    horizon=h*(w<h ? .34 : .32);
    // Keep both outside lanes clear of the touch controls, including safe-area insets.
    const arrow=document.querySelector('#goLeft').getBoundingClientRect();
    const lift=arrow.right>w/2-lane-scale*.08?Math.max(0,h*.922+4-arrow.top):0;
    teamY=h*.922-lift;crossingY=h*.735-lift;
    if(!sky.naturalWidth) return;
    // Cache the static distant landscape and icy road at the current display resolution.
    background??=document.createElement('canvas');background.width=track.width;background.height=track.height;
    shade=c.createLinearGradient(0,0,0,h*.23);
    shade.addColorStop(0,'#001347d4');shade.addColorStop(.5,'#00134773');shade.addColorStop(1,'#00134700');
    const b=background.getContext('2d'); b.scale(d,d);
    const bw=Math.max(w,horizon*2.03),bh=bw*sky.naturalHeight/sky.naturalWidth;
    b.drawImage(sky,(w-bw)*.66,horizon-bh*.91,bw,bh);
    const grad=b.createLinearGradient(0,horizon,0,h);
    grad.addColorStop(0,'#9abaff');grad.addColorStop(.3,'#e4f6ff');grad.addColorStop(1,'#80b6fa');
    b.fillStyle=grad;b.fillRect(0,horizon,w,h-horizon);
    const side=b.createLinearGradient(0,horizon,0,h);side.addColorStop(0,'#cde8ff');side.addColorStop(1,'#5791e7');
    b.fillStyle=side;
    const stretch=(h-horizon)/(crossingY-horizon);
    function band(a,z,fill){
      b.beginPath();b.moveTo(w/2,horizon);b.lineTo(w/2+lane*a*stretch,h);b.lineTo(w/2+lane*z*stretch,h);
      b.fillStyle=fill;b.fill();
    }
    for(let sign of [-1,1]){
      band(sign*1.5,sign*20,side);
      band(sign*1.48,sign*1.55,'#fff9');
      band(sign*.49,sign*.51,'#fff9');
    }
    for(let i=-1;i<=1;i++) for(const j of [-.195,.195])band(i+j-.015,i+j+.015,'#518ad82b');
    if(mode!=='off') draw();
  }
  function ellipse(px,py,rx,ry,color){
    c.beginPath();c.ellipse(px,py,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function sprite(key,px,py,height){
    const r=rects[key],width=height*r[2]/r[3];
    c.save();c.translate(px,py);
    c.drawImage(world,...r,-width/2,-height,width,height);c.restore();
  }
  function sparkle(px,py,r){
    c.fillStyle='#fff';c.beginPath();
    for(let i=0;i<8;i++){const t=i*Math.PI/4,d=i%2?.22*r:r;c.lineTo(px+Math.cos(t)*d,py+Math.sin(t)*d)}
    c.fill();
  }
  // Draw the lamp and its glow once, then scale the cached sprite with distance.
  let lamp;
  function prepareLamp(){
    lamp=document.createElement('canvas');lamp.width=280;lamp.height=380;
    const c=lamp.getContext('2d');
    c.setTransform(200,0,0,200,140,360);
    function oval(y,rx,ry,color){
      c.beginPath();c.ellipse(0,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
    }
    oval(0,.19,.05,'#34559966');
    c.fillStyle='#142e68';c.fillRect(-.04,-1,.08,1);c.fillRect(-.085,-.16,.17,.16);
    c.fillRect(-.11,-.06,.22,.06);c.fillStyle='#7499d7';c.fillRect(-.025,-.91,.021,.76);
    c.fillStyle='#142e68';
    c.fillRect(-.16,-1.34,.32,.44);c.fillRect(-.2,-1.38,.4,.07);
    c.fillStyle='#ffdf74';c.fillRect(-.115,-1.29,.23,.31);
    c.fillStyle='#fff7be';c.fillRect(-.09,-1.26,.14,.25);
    c.fillStyle='#523623';c.fillRect(-.012,-1.31,.024,.39);
    oval(-1.4,.215,.11,'#fbfeff');
    oval(-.9,.175,.04,'#11275c');
    const glow=c.createRadialGradient(0,-1.1,0,0,-1.1,.65);
    glow.addColorStop(0,'#fffcd8');glow.addColorStop(.35,'#ffca5759');glow.addColorStop(1,'#ffb10900');
    c.fillStyle=glow;c.fillRect(-1,-2,2,2);
  }
  const yAt=f=>horizon+(crossingY-horizon)*f;
  const perspective=distance=>1/(1+.97*distance);
  const viewDistance=4.5;
  const visibility=distance=>clamp((viewDistance-distance)*2,0,1);
  function drawForest(time,remaining){
    // Near objects rush by faster. A second row fills the outer edges on wide screens.
    const distance=time*2.45,whole=Math.floor(distance),phase=distance-whole;
    for(let i=19;i>=0;i--){
      const depth=(i+1-phase)*.37-.55,f=1/(1+depth);
      if(f>1.95)continue;
      const py=yAt(f);
      for(const s of sides){
        const k=i+whole+(s===1?7:0);
        const {offset,height}=scenery[k];
        const tx=w*.5+s*f*(lane*1.73+scale*offset);
        const th=scale*f*height;
        for(let row=w>h?2:1;row>=0;row--){
          const px=tx+s*f*scale*.32*row,ht=th*(1+row*.44);
          if(px+ht*.38<0||px-ht*.38>w)continue;
          c.drawImage(pine,px-ht*.334,py-ht,ht*.668,ht);
          if(!row){
            ellipse(px,py,ht*.138,ht*.022,'#739ae6');
            ellipse(px,py-ht*.013,ht*.12,ht*.029,'#d2eaff');
          }
        }
        // Leave the last stretch clear so lamps can't poke out under the house.
        if(k%3===0 && depth<remaining*2.45*.37+.3){
          const x=w*.5+s*f*lane*1.64,u=Math.min(scale*.177,lane*.58)*f;
          if(x+.7*u<0||x-.7*u>w)continue;
          if(!lamp)prepareLamp();
          c.drawImage(lamp,x-.7*u,py-1.8*u,1.4*u,1.9*u);
        }
      }
    }
    for(let i=0;i<snowOffsets.length;i++){
      const f=.16+1.6*((i*.754877+time*.45)%1)**2;
      const px=w*.5+lane*f*snowOffsets[i],py=yAt(f);
      if(py>h+8||px < -8||px>w+8)continue;
      if(i%13===0)sparkle(px,py,4*f);
      else ellipse(px,py,4*f,1.25*f,'#fff9');
    }
  }
  // Isolate the body and one bent leg once, using the original sprite sheet.
  let deer;
  function prepareDeer(){
    deer=document.createElement('canvas');deer.width=348;deer.height=616;
    const b=deer.getContext('2d');
    b.translate(-767,0);
    b.beginPath();
    b.moveTo(767,0);b.lineTo(1115,0);b.lineTo(1115,392);b.lineTo(1023,392);
    b.quadraticCurveTo(1010,460,948,419);b.lineTo(916,426);
    b.quadraticCurveTo(854,448,846,365);b.lineTo(767,365);b.closePath();
    b.moveTo(927,465);b.quadraticCurveTo(953,417,987,456);
    b.lineTo(988,616);b.lineTo(910,616);b.lineTo(910,533);
    b.lineTo(924,514);b.closePath();
    b.clip();b.drawImage(world,0,0);
  }
  function hoofLift(step){
    if(step<=.38)return 0;
    return Math.sin((step-.38)*Math.PI/.62)**2;
  }
  function drawDeer(dx,ground,unit,side,phase,speed){
    if(!deer)prepareDeer();
    const z=unit*.70/616,angle=(phase-.19)*Math.PI*2;
    const bob=11*speed*Math.cos(2*angle),sway=7*speed*Math.cos(angle);
    const other=(phase+.5)%1,extension=speed*Math.sin(angle);
    const left=speed*hoofLift(other),right=speed*hoofLift(phase);
    c.save();c.translate(dx,ground);c.scale(side*z,z);c.translate(0,-600);
    ellipse(0,554,123,46,'#2954a95c');
    // A diagonal pair lands together. The hoof moves back with the snow
    // for 38% of the stride, then folds up under the body for recovery.
    for(const leg of sides){
      const lift=leg===1?right:left,reach=leg*extension;
      const fx=sway+leg*54;
      ellipse(fx,597+27*reach,37-12*lift,9-3*lift,'#203c807d');
      const kick=((leg===1?phase:other)-.34)*3;
      if(kick>0&&kick<1){
        const r=11*(1-kick)*speed;
        ellipse(fx+leg*40*kick,623+54*kick,r,r,'#fff');
        ellipse(fx-leg*21*kick,623+82*kick,r*.7,r*.7,'#e5f6ff');
      }
      // Foreleg on the opposite side, behind the chest.
      c.save();c.translate(sway-leg*71,334+bob);c.scale(-leg,1);
      c.drawImage(deer,143,438,78,178,-32,0,64,174+25*reach-45*lift-bob);
      c.restore();
    }
    c.drawImage(deer,0,0,348,430,-174+sway,bob,348,430);
    for(const leg of sides){
      const lift=leg===1?right:left,reach=leg*extension;
      const hock=396+bob+18*reach-16*lift;
      const length=600+27*reach-64*lift-hock;
      c.save();c.translate(sway+leg*45,hock);c.scale(leg,1);
      // Keep the hoof at its original size as the hock bends.
      c.rotate(-.10-.12*lift);
      c.drawImage(deer,143,438,78,79,-51,0,78,length-98);
      c.drawImage(deer,143,516,78,100,-51,length-100,78,100);
      c.restore();
    }
    c.restore();
  }
  function drawTeam(px,py,travel,speed){
    const unit=scale*.218, sway=Math.sin(travel*12)*speed,lean=clamp(target-x,-1,1);
    const front=px+lean*unit*.14,ground=py-unit*.88;
    ellipse(px,py,unit*.43,unit*.064,'#2954a972');
    c.lineWidth=unit*.016;
    for(const s of sides){
      const dx=front+s*unit*.25,phase=(travel*2.15+(s===1?.18:0))%1;
      c.beginPath();c.moveTo(px+s*unit*.27,py-unit*.46);c.quadraticCurveTo(dx+s*.15*unit,ground+.31*unit,dx,ground-.27*unit);
      c.strokeStyle='#613426';c.stroke();
      drawDeer(dx,ground,unit,s,phase,speed);
      for(let j=0;j<spray.length;j++){
        const p=(travel*2.8+j*.231)%1;
        ellipse(px+s*unit*(.31+p*spray[j]),py+unit*(.5*p-.02),unit*.024*(1-p)*speed,unit*.04*(1-p)*speed,'#ffffffdc');
      }
    }
    c.save();c.translate(px,py);c.rotate(lean*.11);
    sprite('santa',0,unit*(-.01+.012*sway),unit);c.restore();
  }
  function draw(){
    c.drawImage(background,0,0,w,h);
    const t=elapsed,finish=clamp((t-end)/deliveryTime,0,1);
    const travel=t-deliveryTime*.5*finish*finish;
    // The sleigh coasts half the delivery interval before stopping short of the door.
    const remaining=end+deliveryTime*.5-travel;
    drawForest(travel,remaining);
    c.fillStyle=shade;c.fillRect(0,0,w,h*.23);
    const px=w/2+x*lane,py=teamY;
    const houseDistance=remaining+.85;
    if(houseDistance<viewDistance){
      const f=perspective(houseDistance),sz=scale*.73*f,ground=yAt(f);
      // The foundation ends 38 source pixels above the crop bottom. The step
      // extends another 27 pixels toward Santa, with its own contact shadow.
      const u=sz/rects.house[3],door=ground+38*u;
      c.globalAlpha=visibility(houseDistance);
      ellipse(w/2,ground,271*u,15*u,'#23498675');
      ellipse(w/2,ground+24*u,97*u,10*u,'#18336391');
      sprite('house',w/2,door,sz);
      // Let the snow overlap the bottom course of stones at both corners.
      for(const s of sides){
        const edge=w/2+s*238*u;
        ellipse(edge,ground+3*u,70*u,13*u,'#9fc5f3');
        ellipse(edge,ground,68*u,11*u,'#e3f3ff');
        ellipse(edge+s*18*u,ground-4*u,39*u,13*u,'#f8fcff');
      }
      c.globalAlpha=1;
      const p=clamp((finish-tossStart)/.47,0,1);
      if(p>0){
        const gh=scale*(.115-p*.034),gw=gh*gift.naturalWidth/gift.naturalHeight;
        const launch=py-scale*.16,landing=ground+18*u-gh/2;
        c.save();c.translate(px+(w/2-px)*p,launch+(landing-launch)*p-Math.sin(p*Math.PI)*h*.32);
        c.rotate(.27*Math.sin(p*Math.PI*2));
        c.drawImage(gift,-gw/2,-gh/2,gw,gh);c.restore();
        if(p>.93)for(let j=0;j<14;j++)sparkle(w/2+Math.cos(j*2.7)*sz*.36,door-sz*(.35+Math.sin(j*2.7)*.35),scale*.012);
      }
    }
    for(let j=Math.min(lastRow,passed+2);j>=Math.max(firstVisible,passed-1);j--){
      const dt=arrival(j)-t;
      if(dt < -treeExit||dt>viewDistance) continue;
      const f=perspective(dt),ty=yAt(f);
      const sz=Math.min(scale*.37,lane*1.28)*f;
      c.globalAlpha=clamp((dt+treeExit)*4,0,1)*visibility(dt);
      for(const blocked of route[j]){
        // Sweep the final center tree away from Santa's lane as he passes.
        const parallax=j===lastRow&&blocked===0 ? x*Math.max(0,f-.9)*.8 : 0;
        const tx=w/2+lane*(blocked*f-parallax);
        ellipse(tx,ty,sz*.41,sz*.065,'#234cac72');sprite('tree',tx,ty,sz);
        sparkle(tx,ty-sz*.89,sz*(.052+.018*Math.sin(t*10)));
      }
      c.globalAlpha=1;
    }
    drawTeam(px,py,travel,1-finish);
  }
  function moveTo(time){
    const step=(time-elapsed)*6.6;
    elapsed=time;
    if(passed===route.length){
      // Stay in the safe lane until the last tree is gone, then ease in for the toss.
      const p=clamp((elapsed-end-treeExit)/(deliveryTime*tossStart-treeExit),0,1);
      target=finishLane*(1-p*p*(3-2*p));
    }
    x+=clamp(target-x,-step,step);
  }
  function advance(now){
    // An input event can run just before a frame with an older timestamp.
    if(now<=last)return;
    const time=Math.min(end+deliveryTime,elapsed+Math.min((now-last)/1000,.06));
    last=now;
    if(passed<route.length && time>=arrival(passed)){
      // Sample the crossing itself, even when the frame ends well beyond it.
      moveTo(arrival(passed));
      const row=route[passed];
      if(row.some(blocked=>Math.abs(blocked-x)<.55)){
        press=undefined;mode='hit';cancelAnimationFrame(animation);
        draw();events.hit(cleared);return;
      }
      passed++;cleared+=row.length;
      events.clear(cleared,Math.round(x));
      if(passed===route.length)target=finishLane=Math.round(x);
    }
    moveTo(time);
  }
  function tick(now){
    if(mode!=='run')return;
    advance(now);
    if(mode!=='run')return;
    draw();
    if(elapsed>=end+deliveryTime){mode='done';events.finish();return}
    animation=requestAnimationFrame(tick);
  }
  function resume(){
    if(mode!=='hit'&&mode!=='paused')return;
    if(mode==='hit'){
      elapsed=arrival(passed)-1.65;
      firstVisible=passed;
    }
    mode='run';last=performance.now();animation=requestAnimationFrame(tick);
    if(document.hidden)pause();
  }
  function pause(){
    if(mode!=='run')return;
    press=undefined;mode='paused';cancelAnimationFrame(animation);events.pause();
  }
  function steer(n){
    if(mode!=='run'||passed===route.length)return;
    advance(performance.now());
    if(mode!=='run'||passed===route.length)return;
    const next=clamp(target+n,-1,1);
    if(next===target)return;
    target=next;events.move();
  }
  function start(lanes,callbacks){
    stop();
    route=lanes;events=callbacks;elapsed=0;x=target=passed=cleared=firstVisible=0;
    mode='paused';resize();resume();
  }
  function stop(){cancelAnimationFrame(animation);press=undefined;mode='off'}
  addEventListener('resize',()=>{if(mode!=='off')resize()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  addEventListener('keydown',e=>{
    if(mode!=='run'||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    const key=e.key.toLowerCase();
    if(['arrowleft','a','arrowright','d','escape','p',' '].includes(key)){
      e.preventDefault();
      if(['escape','p',' '].includes(key))pause();else steer(['a','arrowleft'].includes(key)?-1:1);
    }
  });
  let press;
  track.onpointerdown=e=>{
    if(mode!=='run'||!e.isPrimary||e.button!==0)return;
    press={id:e.pointerId,x:e.clientX};track.setPointerCapture(e.pointerId);
  };
  function swipe(e){
    if(!press||e.pointerId!==press.id||Math.abs(e.clientX-press.x)<24)return;
    const direction=Math.sign(e.clientX-press.x);
    press=undefined;steer(direction);
  }
  track.onpointermove=swipe;
  track.onpointerup=e=>{
    swipe(e);
    if(press?.id===e.pointerId)press=undefined;
  };
  track.onlostpointercapture=track.onpointercancel=e=>{if(press?.id===e.pointerId)press=undefined};
  return {start,ready,pause,resume,steer,stop};
})();
