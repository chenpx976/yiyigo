import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export function buildPwa(){
  const dist=fileURLToPath(new URL('../dist/',import.meta.url));
  const files=['index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/apple-touch-icon.png',
    ...readdirSync(`${dist}/assets`).filter(name=>/\.(js|css|woff2?)$/.test(name)).map(name=>`assets/${name}`)].sort();
  const hash=createHash('sha256');for(const file of files)hash.update(file).update(readFileSync(`${dist}/${file}`));
  const template=readFileSync(new URL('./sw-template.js',import.meta.url),'utf8');
  hash.update(template);
  writeFileSync(`${dist}/sw.js`,template.replace('__VERSION__',JSON.stringify(hash.digest('hex').slice(0,16))).replace('__FILES__',JSON.stringify(files)));
}
