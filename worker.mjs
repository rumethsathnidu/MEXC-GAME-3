import './public/config.js';
const {practiceLanes,arrival,deliveryTime}=globalThis.COURSE;

const {validName,validHandle,validId,maxPhotoLength}=globalThis.ENTRY;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const fail=(status=400)=>json({error:'Request rejected'},status);
const attemptLifetime=86400000;
function route(){
  const random=crypto.getRandomValues(new Uint8Array(practiceLanes.length));
  const positions=[-1,0,1],lanes=[[0]];
  let lastOpening;
  for(let i=1;i<practiceLanes.length;i++){
    if(practiceLanes[i].length===2){
      // Vary the opening between pairs, with a single row in between.
      const choices=positions.filter(l=>l!==lastOpening);
      lastOpening=choices[random[i]%choices.length];
      lanes.push(positions.filter(l=>l!==lastOpening));
    }else{
      const choices=positions.filter(l=>!lanes.at(-1).includes(l));
      lanes.push([choices[random[i]%choices.length]]);
    }
  }
  return lanes;
}
// Bound the upload and check JPEG frame and scan headers. The pixels are user-supplied.
function readPhoto(value){
  if(typeof value!=='string'||value.length>maxPhotoLength||!value.startsWith('/9j/'))return;
  let bytes;
  try{
    if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(value);
    else{
      const bin=atob(value);
      bytes=new Uint8Array(bin.length);
      for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    }
  }catch{return}
  if(bytes.length<2000||bytes.at(-2)!==255||bytes.at(-1)!==217)return;
  let frame=false;
  for(let i=2;i+10<bytes.length&&bytes[i]===255;){
    const marker=bytes[i+1],len=bytes[i+2]*256+bytes[i+3];
    if(len<2||i+2+len>bytes.length)return;
    if(marker===192||marker===194){
      if(frame||len!==17||bytes[i+4]!==8||bytes[i+9]!==3||
        bytes[i+5]*256+bytes[i+6]!==630||bytes[i+7]*256+bytes[i+8]!==1200)return;
      frame=true;
    }else if(marker===218){
      const components=bytes[i+4];
      if(frame&&components>=1&&components<=3&&len===6+2*components&&i+2+len<bytes.length-2)return bytes.buffer;
      return;
    }
    i+=len+2;
  }
}
async function submit(data,db,campaign){
  if(!data||!validId(data.token)||data.follow!==true||data.repost!==true||
    !validName(data.name)||!validHandle(data.handle))return fail();
  // A lost response can be retried even after the original attempt was pruned.
  const a=await db.prepare(`
    SELECT id, NULL AS start_ms, NULL AS route FROM completions WHERE token=? AND campaign=?
    UNION ALL
    SELECT NULL, start_ms, route FROM attempts WHERE token=? AND campaign=?
    LIMIT 1`).bind(data.token,campaign,data.token,campaign).first();
  if(a?.id)return json({id:a.id});
  const age=a?Date.now()-a.start_ms:Infinity;
  if(age>attemptLifetime)return fail(409);
  // Use the issued route so a run already in progress can still finish after an update.
  // Older attempts stored one lane number per row.
  const lanes=JSON.parse(a.route).map(row=>Array.isArray(row)?row:[row]);
  const duration=arrival(lanes.length-1)+deliveryTime;
  if(age<duration*1000-500)return fail(409);
  if(!Array.isArray(data.safe)||data.safe.length!==lanes.length||
    lanes.some((row,i)=>![-1,0,1].includes(data.safe[i])||row.includes(data.safe[i])))return fail();
  const photo=readPhoto(data.image);
  if(!photo)return fail();
  const receipt=await db.prepare(`
    INSERT INTO completions (id,token,campaign,display_name,x_username,followed,reposted,photo)
    VALUES(?,?,?,?,?,1,1,?) ON CONFLICT(token) DO NOTHING RETURNING id`)
    .bind(crypto.randomUUID(),data.token,campaign,data.name.trim(),data.handle,photo).first();
  if(receipt)return json(receipt);
  // A simultaneous request won the insert.
  const prior=await db.prepare('SELECT id FROM completions WHERE token=? AND campaign=?').bind(data.token,campaign).first();
  return prior?json(prior):fail(409);
}
async function card(url,db,head){
  const image=url.pathname.startsWith('/photo/');
  const id=url.pathname.split('/')[2]?.replace(/\.jpg$/,'');
  if(!validId(id)||url.pathname!==(image?'/photo/'+id+'.jpg':'/s/'+id))return fail(404);
  const row=await db.prepare(image&&!head?'SELECT photo FROM completions WHERE id=?':'SELECT id FROM completions WHERE id=?').bind(id).first();
  if(!row)return fail(404);
  const headers={'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    'Cache-Control':'public, max-age=3600'};
  if(image)return new Response(head?null:new Uint8Array(row.photo),{headers:{...headers,'Content-Type':'image/jpeg'}});
  const src=url.origin+'/photo/'+id+'.jpg';
  return new Response(head?null:`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MEXC Santa’s Sprint • Present delivered!</title>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${src}">
<meta property="og:image" content="${src}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:title" content="I completed MEXC Santa’s Sprint!">
<meta property="og:description" content="Trees dodged. Present delivered. Take the reins and try it yourself.">
<style>body{margin:0;background:#021246;color:white;text-align:center;font:bold 18px system-ui}main{margin:8vh auto;width:min(92%,880px)}img{width:100%;border-radius:20px}a{color:white;display:inline-block;margin:16px 4px;padding:14px 20px;border-radius:36px;background:#0057ff;text-decoration:none}</style>
<main><img src="${src}" alt="Personalized MEXC Santa’s Sprint completion card"><a href="/">Play Santa’s Sprint</a><a download="Santa-Sprint.jpg" href="${src}">Save photo</a></main></html>`,
  {headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
async function handle(request,env){
  const url=new URL(request.url),path=url.pathname,db=env.DB;
  if(path.startsWith('/photo/')||path.startsWith('/s/')){
    if(!['GET','HEAD'].includes(request.method))return fail(405);
    return card(url,db,request.method==='HEAD');
  }
  if(!path.startsWith('/api/'))return env.ASSETS.fetch(request);
  const campaign=globalThis.CAMPAIGN.postUrl;
  if(!campaign)return fail(403);
  const type=request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if(request.method!=='POST'||request.headers.get('Origin')!==url.origin||type!=='application/json')return fail(403);
  if(path==='/api/begin'){
    const token=crypto.randomUUID(),lanes=route(),now=Date.now();
    // Bound cleanup work after a long idle period. The age check also runs on submission.
    await db.batch([
      db.prepare(`DELETE FROM attempts WHERE rowid IN (
        SELECT rowid FROM attempts WHERE start_ms<? ORDER BY start_ms LIMIT 100
      )`).bind(now-attemptLifetime),
      db.prepare('INSERT INTO attempts (token,start_ms,route,campaign) VALUES(?,?,?,?)')
        .bind(token,now,JSON.stringify(lanes),campaign)
    ]);
    return json({token,lanes,campaign});
  }
  if(path!=='/api/finish')return fail(404);
  const maxBytes=maxPhotoLength+10000;
  if(Number(request.headers.get('Content-Length'))>maxBytes)return fail(413);
  let body;
  try{
    const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,raw='';
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>maxBytes){await reader.cancel();return fail(413)}
      raw+=decoder.decode(value,{stream:true});
    }
    body=JSON.parse(raw+decoder.decode());
  }catch{return fail()}
  return submit(body,db,campaign);
}
export default {
  async fetch(request,env){
    let response;
    try{response=await handle(request,env)}
    catch(error){
      console.error('Game service failed',error.name);
      response=fail(503);
    }
    return request.method==='HEAD'&&response.body ? new Response(null,response) : response;
  }
};
