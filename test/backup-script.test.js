import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readdirSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../scripts/encrypted-db-backup.sh',import.meta.url));
test('backup script parses and fails closed without configuration',()=>{
 assert.equal(spawnSync('bash',['-n',script]).status,0);
 const result=spawnSync('bash',[script],{env:{PATH:process.env.PATH},encoding:'utf8'});
 assert.notEqual(result.status,0);assert.match(result.stderr,/Database URL/);
});
test('synthetic backup flow never publishes plaintext; failed encryption cleans staging',()=>{
 const root=mkdtempSync(join(tmpdir(),'yuristim-backup-test-'));
 try{
  const bin=join(root,'bin'),out=join(root,'out'),work=join(root,'work');
  for(const d of [bin,out,work])mkdirSync(d);
  writeFileSync(join(bin,'supabase'),'#!/bin/bash\nwhile [ "$#" -gt 0 ]; do if [ "$1" = -f ]; then printf "synthetic fixture" >"$2"; exit 0; fi; shift; done; exit 1\n',{mode:0o700});
  // A mock encryptor verifies pipeline/cleanup only; no claim of cryptographic validation.
  writeFileSync(join(bin,'age'),'#!/bin/bash\nwhile [ "$#" -gt 0 ]; do if [ "$1" = -o ]; then out="$2"; shift; fi; shift; done; cat >/dev/null; if [ "$FAIL_ENCRYPT" = yes ]; then exit 1; fi; printf "mock ciphertext" >"$out"\n',{mode:0o700});
  const env={...process.env,PATH:bin+':'+process.env.PATH,YURISTIM_DB_URL:'synthetic',YURISTIM_BACKUP_DIR:out,YURISTIM_BACKUP_WORKDIR:work,YURISTIM_AGE_RECIPIENT:'synthetic',YURISTIM_ENCRYPTED_WORKDIR_CONFIRMED:'yes',FAIL_ENCRYPT:'yes'};
  let result=spawnSync('bash',[script],{env,encoding:'utf8'});assert.notEqual(result.status,0);assert.deepEqual(readdirSync(out),[]);assert.deepEqual(readdirSync(work),[]);
  result=spawnSync('bash',[script],{env:{...env,FAIL_ENCRYPT:'no'},encoding:'utf8'});assert.equal(result.status,0,result.stderr);const files=readdirSync(out);assert.equal(files.length,2);const archive=files.find(x=>x.endsWith('.age'));assert.ok(archive);assert.equal(readFileSync(join(out,archive),'utf8'),'mock ciphertext');assert.ok(files.includes(archive+'.sha256'));assert.deepEqual(readdirSync(work),[]);
 }finally{rmSync(root,{recursive:true,force:true})}
});
