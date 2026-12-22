'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const backup=require('./backup.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ll-backup-')),data=path.join(root,'Data');fs.mkdirSync(data);
const id=crypto.randomUUID(),original=path.join(root,'ref.pdf');fs.writeFileSync(original,'original must be preserved');
const pdf={id,file:original,relative:'ref.pdf'},zim={id:crypto.randomUUID(),file:path.join(root,'book.zim'),relative:'book.zim'},map={id:crypto.randomUUID(),file:path.join(root,'map.pmtiles'),relative:'map.pmtiles'},model={file:path.join(root,'AI','model.gguf'),relative:path.join('AI','model.gguf')};
function put(name,value){fs.writeFileSync(path.join(data,name),JSON.stringify(value));}
function corrupt(b,change){const copy=JSON.parse(JSON.stringify(b));change(copy.payload);copy.sha256=crypto.createHash('sha256').update(JSON.stringify(copy.payload),'utf8').digest('hex');return JSON.stringify(copy);}
try{
 const initial=backup.capture(data,[]);assert.deepEqual(initial.payload.catalogs,{pdfs:[],zims:[],maps:[],model:null});
 put('linked-pdfs.json',[pdf]);put('linked-zims.json',[zim]);put('linked-maps.json',[map]);put('ai-model.json',model);
 const state=backup.capture(data,[['ll-profile','battery'],['ll-bookmark','page 17']]);
 const counts=backup.summary(state);assert.deepEqual([counts.pdfs,counts.zims,counts.maps,counts.model,counts.settings],[1,1,1,true,2]);
 const file=path.join(root,'portable.llbackup.json');backup.saveBackup(file,state);
 assert.deepEqual(backup.readBackup(file),state);assert.throws(()=>backup.saveBackup(file,initial),/EEXIST/);assert.deepEqual(backup.readBackup(file),state);
 const tampered=JSON.parse(JSON.stringify(state));tampered.payload.storage[0][1]='tampered';assert.throws(()=>backup.parseBackup(JSON.stringify(tampered)),/checksum/);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.version=99;})),/format/);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.catalogs.pdfs[0].relative='../ref.pdf';})),/invalid pdfs/i);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.catalogs.pdfs.push(p.catalogs.pdfs[0]);})),/invalid pdfs/i);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.catalogs.model.file='relative.gguf';})),/model link/);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.storage.push(['ll-profile','duplicate']);})),/saved settings/);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.storage.push(['huge','a'.repeat(4200000)]);})),/backup limit/);
 assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.catalogs.pdfs[0].relative='folder\\..\\bad.pdf';})),/invalid pdfs/i);
 if(process.platform==='win32')assert.throws(()=>backup.parseBackup(corrupt(state,p=>{p.catalogs.pdfs[0].file='\\\\server\\share\\file.pdf';})),/invalid pdfs/i);
 // Emulate interruption halfway through catalog recovery. A valid pending
 // journal can be replayed repeatedly, then completed after storage restore.
 put('linked-pdfs.json',[]);put('linked-zims.json',[]);put('linked-maps.json',[]);fs.unlinkSync(path.join(data,'ai-model.json'));
 const prior=backup.capture(data,[['ll-profile','balanced']]);const safety=backup.stageRestore(data,state,prior);
 assert.deepEqual(backup.readBackup(safety),prior);
 const journal=backup.pending(data);assert.deepEqual(journal,state);
 put('linked-pdfs.json',[pdf]); // first metadata write succeeded before interruption
 const restored=backup.applyCatalogs(data,journal);assert.deepEqual(restored,state.payload.catalogs);
 assert.deepEqual(backup.applyCatalogs(data,backup.pending(data)),restored);
 assert.deepEqual(backup.capture(data,state.payload.storage).payload.catalogs,state.payload.catalogs);
 backup.finishRestore(data);assert.equal(backup.pending(data),null);
 // Removing a model link never deletes the external original or references.
 const safety2=backup.stageRestore(data,prior,state);assert(fs.existsSync(safety2));backup.applyCatalogs(data,backup.pending(data));backup.finishRestore(data);
 assert(!fs.existsSync(path.join(data,'ai-model.json')));assert.equal(fs.readFileSync(original,'utf8'),'original must be preserved');
 console.log('Backup: format/checksum validation, local path constraints, exclusive export, rollback, journal replay and preserved originals passed');
}finally{fs.rmSync(root,{recursive:true,force:true});}
