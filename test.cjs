const assert=require('node:assert/strict'),path=process.cwd()
const {allowed,answers}=require(path+'/lib/access'),{validate,initial}=require(path+'/lib/jobs')
for(const role of ['Owner','Management','Interviewer']){
 assert(allowed(role,'list'));assert(allowed(role,'review',{status:'Wawancara'}))
 assert.equal(allowed(role,'grant'),role==='Owner')
 assert.equal(allowed(role,'delete'),role==='Owner')
 assert.equal(allowed(role,'review',{status:'Diterima'}),role!=='Interviewer')
 assert.equal(allowed(role,'saveJobs'),role!=='Interviewer')
}
assert(!allowed('guest','list'))
assert.deepEqual(answers(initial[0],[]),[])
const j=validate([{...initial[0],quota:5,questions:['Test?']}])[0]
assert.equal(answers(j,[{question:'Test?',answer:'Ya'}])[0].answer,'Ya')
for(const bad of [[],[{question:'Test?',answer:' '}],[{question:'Other',answer:'Hello'}]])assert.throws(()=>answers(j,bad))
for(const bad of [{quota:-1},{quota:1.2},{questions:['a','A']},{questions:Array(9).fill('test')}])assert.throws(()=>validate([{...j,...bad}]))
const mockCalls=[]
const admin='123456789012345678'
let role='Interviewer',account={id:admin,username:'tester'}
async function query(sql,params){
 mockCalls.push(sql)
 if(sql.includes('SELECT priv'))return [{priv:role}]
 if(sql.includes('SELECT v FROM'))return [{v:account}]
 if(sql.startsWith('SELECT blocked'))return []
 if(sql.includes('SELECT items,rev'))return [{items:[j],rev:1}]
 if(sql.includes('ON CONFLICT(k)'))return [{v:1}]
 if(sql.startsWith('SELECT id FROM lc_apps'))return []
 return []
}
const neon=()=>({query,transaction:async args=>Promise.all(args)})
const fs=require('fs'),code=fs.readFileSync('api/staff.js','utf8')
const handler=new Function('require','module',code+';return module.exports')(key=>key.startsWith('@')?{neon}:key.startsWith('../')?require(path+key.slice(2)):require(key),{})
Object.assign(process.env,{PUBLIC_URL:'https://example.test',DATABASE_URL:'mock',DISCORD_CLIENT_ID:admin,DISCORD_CLIENT_SECRET:'example'})
async function go(route,body,status){
 const res={setHeader(){},end(v){this.out=JSON.parse(v)}}
 await handler({url:'/api/staff?route='+route,method:'POST',body,headers:{cookie:'lcuser=mock',origin:process.env.PUBLIC_URL,'content-type':'application/json'}},res)
 assert.equal(res.statusCode,status,route+JSON.stringify(res.out))
}
;(async()=>{
 await go('delete',{},403);await go('grant',{},403);await go('access',{},200);await go('review',{status:'Diterima'},403)
 role='Management';await go('grant',{},403);await go('list',{},200)
 role='Owner';await go('grant',{discord:admin,priv:'Interviewer'},200)
 const keys=eval(code.split('const keys=')[1].split('\n')[0])
 const data=Object.fromEntries(keys.map(k=>[k,'contoh jawaban benar']))
 data.Usia='20';data[keys[4]]='Helper'
 await go('daftar',{...data,account:admin,custom:[]},400)
 await go('daftar',{...data,account:admin,custom:[{question:'Test?',answer:'Ya'}]},409)
 assert(mockCalls.some(s=>s.includes('FOR UPDATE')))
 console.log('PASS')
})()
