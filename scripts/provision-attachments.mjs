// Operator-only provisioning. Run from an authorized server environment, never in browser or CI with public logs.
import {createClient} from '@supabase/supabase-js';
import {ATTACHMENT_BUCKET,MAX_ANALYSIS_BYTES} from '../server/attachments.js';
const allowed=['application/pdf','image/png','image/jpeg','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'];
const options={public:false,fileSizeLimit:MAX_ANALYSIS_BYTES,allowedMimeTypes:allowed};
function verify(b){
 if(b?.id!==ATTACHMENT_BUCKET||b.public!==false||Number(b.file_size_limit)!==MAX_ANALYSIS_BYTES||!Array.isArray(b.allowed_mime_types)||[...b.allowed_mime_types].sort().join(',')!==[...allowed].sort().join(','))throw Error('bucket_configuration_mismatch');
}
async function main(){
 if(process.env.ATTACHMENTS_PROVISION_CONFIRM!=='true')throw Error('explicit_provision_confirmation_required');
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(url!=='https://okyacdxtzhlxhldgfbez.supabase.co'||!key)throw Error('incorrect_target_or_missing_server_credentials');
 const a=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const list=await a.storage.listBuckets();if(list.error||!Array.isArray(list.data))throw Error('bucket_list_failed');
 const existing=list.data.find(b=>b.id===ATTACHMENT_BUCKET);
 if(existing){verify(existing);console.log('Existing private bucket verified.');return}
 const created=await a.storage.createBucket(ATTACHMENT_BUCKET,options);if(created.error)throw Error('bucket_create_failed');
 const checked=await a.storage.getBucket(ATTACHMENT_BUCKET);if(checked.error)throw Error('bucket_verify_failed');
 verify(checked.data);console.log('Private attachment bucket created and verified.');
}
main().catch(()=>{console.error('Attachment provisioning failed; inspect configuration securely.');process.exitCode=1});
