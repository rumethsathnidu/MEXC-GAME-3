// Portable practice edition. All files including the original logo are embedded.
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const read=file=>readFileSync('public/'+file,'utf8');
const encode=file=>readFileSync('public/'+file).toString('base64');

export function standaloneHTML(){
  return read('index.html')
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
    .replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>'<script>globalThis.PRACTICE_ONLY=true;\n'+read(src)+'</script>')
    .replace(/art\/[\w-]+\.(webp|svg)/g,(file,ext)=>'data:image/'+(ext==='svg'?'svg+xml':ext)+';base64,'+encode(file))
    .replace(/src="([\w-]+\.mp3)"/g,(_,file)=>'src="data:audio/mpeg;base64,'+encode(file)+'"');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  copyFileSync('game-completion.mp3','public/game-completion.mp3');
  writeFileSync('MEXC-Santas-Sprint.html',standaloneHTML());
}
