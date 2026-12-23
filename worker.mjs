import './public/config.js';

const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const fail=(status=400)=>json({error:'Request rejected'},status);
function route(){
  const random=crypto.getRandomValues(new Uint8Array(9)),lanes=[0];
  for(const n of random)lanes.push([-1,0,1].filter(l=>l!==lanes.at(-1))[n%2]);
  return lanes;
}
// Only accept the bounded 1200 × 630 JPEG exported by the game's canvas.
function readPhoto(value){
  if(typeof value!=='string'||value.length>640000||!value.startsWith('/9j/'))return;
  let bin;
  try{bin=atob(value)}catch{return}
  const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
  if(bytes.length<2000||bytes.at(-2)!==255||bytes.at(-1)!==217)return;
  for(let i=2;i+10<bytes.length&&bytes[i]===255;){
    const marker=bytes[i+1],len=bytes[i+2]*256+bytes[i+3];
    if(len<2||i+2+len>bytes.length)return;
    if(marker===192||marker===194){
      if(bytes[i+5]*256+bytes[i+6]===630&&bytes[i+7]*256+bytes[i+8]===1200)return bytes.buffer;
      return;
    }
    i+=len+2;
  }
}
async function submit(data,db,campaign){
  if(!data||!idPattern.test(data.token)||data.follow!==true||data.repost!==true||
    typeof data.name!=='string'||!data.name.trim()||data.name.length>32||
    /[\x00-\x1F\x7f\u202A-\u202E\u2066-\u2069]/u.test(data.name)||
    typeof data.handle!=='string'||!/^\w{1,15}$/.test(data.handle))return fail();
  const existing=()=>db.prepare('SELECT id FROM completions WHERE token=?').bind(data.token).first();
  const prior=await existing();
  if(prior)return json(prior);
  const a=await db.prepare('SELECT * FROM attempts WHERE token=? AND campaign=?').bind(data.token,campaign).first();
  if(!a||Date.now()-a.start_ms<20500||Date.now()-a.start_ms>86400000)return fail(409);
  const lanes=JSON.parse(a.route);
  if(!Array.isArray(data.safe)||data.safe.length!==10||
    lanes.some((l,i)=>![-1,0,1].includes(data.safe[i])||data.safe[i]===l))return fail();
  const photo=readPhoto(data.image);
  if(!photo)return fail();
  await db.prepare('INSERT OR IGNORE INTO completions (id,token,campaign,display_name,x_username,followed,reposted,photo) VALUES(?,?,?,?,?,1,1,?)')
    .bind(crypto.randomUUID(),data.token,campaign,data.name.trim(),data.handle,photo).run();
  return json(await existing());
}
async function card(url,db){
  const image=url.pathname.startsWith('/photo/');
  const id=url.pathname.split('/')[2]?.replace(/\.jpg$/,'');
  if(!idPattern.test(id)||url.pathname!==(image?'/photo/'+id+'.jpg':'/s/'+id))return fail(404);
  const row=await db.prepare(image?'SELECT photo FROM completions WHERE id=?':'SELECT id FROM completions WHERE id=?').bind(id).first();
  if(!row)return fail(404);
  const headers={'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    'Cache-Control':'public, max-age=3600'};
  if(image)return new Response(new Uint8Array(row.photo),{headers:{...headers,'Content-Type':'image/jpeg'}});
  const src=url.origin+'/photo/'+id+'.jpg';
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MEXC Santa’s Sprint • Present delivered!</title>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${src}">
<meta property="og:image" content="${src}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:title" content="I completed MEXC Santa’s Sprint!">
<meta property="og:description" content="10 trees dodged. One present delivered. Take the reins and try it yourself.">
<style>body{margin:0;background:#021246;color:white;text-align:center;font:bold 18px system-ui}main{margin:8vh auto;width:min(92%,880px)}img{width:100%;border-radius:20px}a{color:white;display:inline-block;margin:16px 4px;padding:14px 20px;border-radius:36px;background:#0057ff;text-decoration:none}</style>
<main><img src="${src}" alt="Personalized MEXC Santa’s Sprint completion card"><a href="/">Play Santa’s Sprint</a><a download="Santa-Sprint.jpg" href="${src}">Save photo</a></main></html>`,
  {headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
export default {
  async fetch(request,env){
    const url=new URL(request.url),path=url.pathname,db=env.DB;
    if(path.startsWith('/photo/')||path.startsWith('/s/'))return card(url,db);
    if(!path.startsWith('/api/'))return env.ASSETS.fetch(request);
    const campaign=globalThis.CAMPAIGN.postUrl;
    if(!campaign)return fail(403);
    if(request.method!=='POST'||request.headers.get('Origin')!==url.origin||
       !request.headers.get('Content-Type')?.startsWith('application/json'))return fail(403);
    if(path==='/api/begin'){
      const token=crypto.randomUUID(),lanes=route();
      await db.prepare('DELETE FROM attempts WHERE start_ms<?').bind(Date.now()-86400000).run();
      await db.prepare('INSERT INTO attempts VALUES(?,?,?,?)').bind(token,Date.now(),JSON.stringify(lanes),campaign).run();
      return json({token,lanes});
    }
    if(path!=='/api/finish')return fail(404);
    if(Number(request.headers.get('Content-Length'))>650000)return fail(413);
    let body;
    try{
      const reader=request.body.getReader(),decoder=new TextDecoder();let size=0,raw='';
      for(;;){
        const {value,done}=await reader.read();if(done)break;
        size+=value.length;if(size>650000){await reader.cancel();return fail(413)}
        raw+=decoder.decode(value,{stream:true});
      }
      body=JSON.parse(raw+decoder.decode());
    }catch{return fail()}
    return submit(body,db,campaign);
  }
};
