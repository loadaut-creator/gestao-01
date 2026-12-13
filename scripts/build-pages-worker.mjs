import {build} from 'vite';
import {resolve,relative} from 'node:path';
import {rename,rm,writeFile} from 'node:fs/promises';

const root=resolve(import.meta.dirname,'..');
const temporaryOutput=resolve(root,'out/__pages_worker_build');
const workerOutput=resolve(root,'out/_worker.js');
if(relative(root,temporaryOutput).startsWith('..')||relative(root,workerOutput).startsWith('..'))throw Error('Worker output outside project');
await build({
 configFile:false,
 root,
 resolve:{alias:{'@':root}},
 build:{
  outDir:temporaryOutput,emptyOutDir:true,copyPublicDir:false,target:'es2022',minify:true,
  lib:{entry:resolve(root,'scheduler/pages-worker.ts'),formats:['es'],fileName:'index'},
  rollupOptions:{output:{codeSplitting:false}},
 },
});
await rm(workerOutput,{recursive:true,force:true});
await rename(resolve(temporaryOutput,'index.js'),workerOutput);
await rm(temporaryOutput,{recursive:true,force:true});
await writeFile(resolve(root,'out/_routes.json'),JSON.stringify({version:1,include:['/api/*'],exclude:[]}));

