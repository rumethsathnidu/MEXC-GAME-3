// Portable practice edition. All files including the original logo are embedded.
import {readFileSync,writeFileSync} from 'node:fs';
const read=f=>readFileSync('public/'+f,'utf8');
let html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>'<script>globalThis.PRACTICE_ONLY=true;\n'+read(src)+'</script>');
html=html.replace(/art\/[\w-]+\.(webp|svg)/g,(file,ext)=>'data:image/'+(ext==='svg'?'svg+xml':ext)+';base64,'+readFileSync('public/'+file).toString('base64'));
html=html.replace('src="music.mp3"',()=> 'src="data:audio/mpeg;base64,'+readFileSync('public/music.mp3').toString('base64')+'"');
writeFileSync('MEXC-Santas-Sprint.html',html);
