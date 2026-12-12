import {build} from 'vite';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';

const root=resolve(import.meta.dirname,'..');
await build({
 configFile:false,
 root,
 resolve:{alias:{'@':root}},
 build:{
  outDir:'out/_worker.js',emptyOutDir:true,target:'es2022',minify:true,
  lib:{entry:resolve(root,'scheduler/pages-worker.ts'),formats:['es'],fileName:'index'},
  rollupOptions:{output:{codeSplitting:false}},
 },
});
await writeFile(resolve(root,'out/_routes.json'),JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
