const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(file,mocks={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||(id.startsWith('@/')?load(id.slice(2)+'.ts',mocks):require(id)),console,Date,process,Intl,AbortSignal});return module.exports;}
const policy=load('lib/mia-meeting-policy.ts');
const past={id:'test',phase:'booked',offers:[],selected:{start:'2026-11-20T15:30:00Z',end:'2026-11-20T16:30:00Z'},updatedAt:'2026-11-01T00:00:00Z'};
function engine(){let changes=0;const sql=async(strings)=>strings.join('').includes("key='mia-meeting-scheduling-v1'")?[{value:JSON.stringify({enabled:true,organizerId:'72114681-27f9-4bb0-980a-1a880a8b6d80',location:'Oficina de prueba',weekdays:[1],startTime:'10:00',endTime:'20:00',duration:60,leadMinutes:60})}]:[];
 const api=load('lib/mia-meetings.ts',{'@/lib/db':{},'@/lib/mia-meeting-admin':{},'@/lib/mia-meeting-reconciliation':{},'@/lib/mia-learnings':{},'@/lib/whatsapp-turn-lock':{},'@/lib/database-pool':{getSharedDatabase:()=>sql,releaseSharedDatabase:async()=>{}},'@/lib/mia-meeting-change':{meetingChangeIntent:()=>false,recordMiaMeetingChange:async()=>changes++}});return api;}
test('booking date must be future and not disputed, independent of phase booked',()=>{
 const now=new Date('2026-12-10T23:00:00Z');assert(policy.miaMeetingNeedsDateReview(past,now));assert(policy.miaMeetingNeedsDateReview({...past,selected:undefined},now));
 const future={...past,selected:{start:'2026-12-11T15:30:00Z',end:'2026-12-11T16:30:00Z'}};assert(!policy.miaMeetingNeedsDateReview(future,now));assert(policy.miaMeetingNeedsDateReview({...future,dateDisputedAt:now.toISOString()},now));
});
test('screenshot replay: past meeting, correction, project question never claims a current booking',async()=>{
 const api=engine();let state=past;const messages=[];
 for(const text of ['Cuándo es la reunión?','Esa fecha ya pasó, estamos en diciembre']){messages.push({direction:'inbound',content:text});const r=await api.replyMiaMeeting('test',messages,{preview:true,state});assert(r);assert.doesNotMatch(r.reply,/Reunión confirmada|ya está coordinada|Feel Palermo/);state=r.state;messages.push({direction:'outbound',content:r.reply});}
 assert(state.dateDisputedAt);messages.push({direction:'inbound',content:'Dome Palermo quedan unidades?'});assert.equal(await api.replyMiaMeeting('test',messages,{preview:true,state}),null);assert.equal(await api.replyMiaMeeting('test',messages,{preview:true,state,offerOnly:true}),null);
});
test('accepting review requests rescheduling, without inventing a new booking',async()=>{const result=await engine().replyMiaMeeting('test',[{direction:'outbound',content:'¿Querés que revisemos un nuevo horario?'},{direction:'inbound',content:'Sí'}],{preview:true,state:past});assert.equal(result.state.changeRequest.kind,'reschedule');assert.match(result.reply,/no se modificó/);});
