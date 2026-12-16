const {allowed,answers}=require('../lib/access')
const jobs=require('../lib/jobs')
const {deliver}=require('../lib/discord')
const {neon}=require('@neondatabase/serverless')
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto')
const rnd=()=>randomBytes(32).toString('hex')
const hash=s=>createHash('sha256').update(String(s)).digest('hex')
const env=process.env
let initialized
async function schema(q){
 await q("CREATE TABLE IF NOT EXISTS lc_brand(id INT PRIMARY KEY,config JSONB)")
 await q('CREATE TABLE IF NOT EXISTS lc_people(discord TEXT PRIMARY KEY,priv TEXT,blocked BOOLEAN DEFAULT false)')
 await q('CREATE TABLE IF NOT EXISTS lc_events(id BIGSERIAL PRIMARY KEY,at_time TIMESTAMPTZ DEFAULT now(),actor TEXT,action TEXT)')
 await q("CREATE TABLE IF NOT EXISTS lc_jobs(id INT PRIMARY KEY,items JSONB NOT NULL,rev INTEGER NOT NULL DEFAULT 0)")
 await q("INSERT INTO lc_jobs(id,items) VALUES(1,$1::jsonb) ON CONFLICT DO NOTHING",[JSON.stringify(jobs.initial)])
 await q("CREATE TABLE IF NOT EXISTS lc_sessions(k TEXT PRIMARY KEY,v JSONB,expires TIMESTAMPTZ NOT NULL)")
 await q("CREATE TABLE IF NOT EXISTS lc_apps(id SERIAL PRIMARY KEY,discord TEXT NOT NULL,code TEXT UNIQUE,data JSONB,created TIMESTAMPTZ DEFAULT now(),status TEXT DEFAULT 'Menunggu',note TEXT DEFAULT '',rev INT DEFAULT 0)")
 await q("ALTER TABLE lc_apps ADD COLUMN IF NOT EXISTS notify_in TEXT, ADD COLUMN IF NOT EXISTS notify_out TEXT, ADD COLUMN IF NOT EXISTS meeting JSONB, ADD COLUMN IF NOT EXISTS internal_note TEXT DEFAULT ''")
 await q("CREATE UNIQUE INDEX IF NOT EXISTS lc_active ON lc_apps(discord) WHERE status <> 'Ditolak'")
}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const send=(v,n=200)=>{res.statusCode=n;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}
 const err=(error,n=400)=>send({error},n)
 try{
 const origin=new URL(env.PUBLIC_URL||'https://'+env.VERCEL_PROJECT_PRODUCTION_URL).origin
 const {DISCORD_CLIENT_ID:id,DISCORD_CLIENT_SECRET:secret,ADMIN_PASSWORD:pass}=env
 const ready=!!(env.DATABASE_URL&&secret&&/^\d{15,22}$/.test(id)&&origin.startsWith('https://')&&origin!=='https://undefined')
 const url=new URL(req.url,origin),route=url.searchParams.get('route')
 if(!ready)return route==='me'?send({ready:false}):err('Konfigurasi Vercel belum lengkap.',503)
 if(req.method==='POST'&&(req.headers.origin!==origin||req.headers['content-type']!=='application/json'))return err('Gunakan domain utama dari PUBLIC_URL.',403)
 const sql=neon(env.DATABASE_URL),q=(stmt,params=[])=>sql.query(stmt,params)
 if(!initialized)initialized=schema(q).catch(e=>{initialized=null;throw e})
 await initialized
 const locked=async(stmt,params)=>(await sql.transaction([q('SELECT id FROM lc_jobs WHERE id=1 FOR UPDATE'),q(stmt,params)]))[1]
 async function openings(){
 const [j]=await q('SELECT items FROM lc_jobs WHERE id=1')
 const counts=await q("SELECT data->>'Posisi yang dilamar' AS name,count(*)::int AS used FROM lc_apps WHERE status<>'Ditolak' GROUP BY 1")
 return j.items.map(x=>({...x,used:counts.find(c=>c.name===x.name)?.used||0})).filter(x=>x.open&&(!x.quota||x.used<x.quota))
 }
 const read=name=>(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
 const set=(name,value,age)=>res.setHeader('Set-Cookie',name+'='+value+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age='+age)
 const go=to=>{res.writeHead(303,{Location:to});res.end()}
 const key=name=>name+':'+hash(read(name)||'')
 const get=async(name,consume=false)=>(await q(consume?'DELETE FROM lc_sessions WHERE k=$1 AND expires>now() RETURNING v':'SELECT v FROM lc_sessions WHERE k=$1 AND expires>now()',[key(name)]))[0]?.v
 async function issue(name,value,age){
 const token=rnd()
 await q("INSERT INTO lc_sessions VALUES($1,$2::jsonb,now()+$3::int*interval '1 second')",[name+':'+hash(token),JSON.stringify(value),age])
 set(name,token,age)
 }
 const redirect_uri=origin+'/api/staff?route=callback'
 if(req.method==='GET'&&route==='discord'){
 const state=rnd()
 await issue('lcflow',{state},300)
 return go('https://discord.com/oauth2/authorize?'+new URLSearchParams({client_id:id,redirect_uri,response_type:'code',scope:'identify',state}))
 }
 if(req.method==='GET'&&route==='callback'){
 const flow=await get('lcflow',true),code=url.searchParams.get('code')
 if(!flow||!code||flow.state!==url.searchParams.get('state'))return go('/?login=failed')
 try{
 const r=await fetch('https://discord.com/api/oauth2/token',{method:'POST',body:new URLSearchParams({client_id:id,client_secret:secret,grant_type:'authorization_code',code,redirect_uri}),signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw Error()
 const {access_token}=await r.json()
 if(!access_token)throw Error()
 const profile=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+access_token},signal:AbortSignal.timeout(10000)})
 if(!profile.ok)throw Error()
 const p=await profile.json()
 if(!/^\d{15,22}$/.test(p.id)||!p.username)throw Error()
 await issue('lcuser',{id:p.id,username:p.username,name:p.global_name||p.username,avatar:p.avatar?'https://cdn.discordapp.com/avatars/'+p.id+'/'+p.avatar+'.png?size=128':''},28800)
 return go('/')
 }catch{return go('/?login=failed')}
 }
 const user=read('lcuser')?await get('lcuser'):null
 if(req.method==='GET'&&route==='me')return send({version:'9.0.1',ready,user:user||null,jobs:await openings(),brand:(await q('SELECT config FROM lc_brand WHERE id=1'))[0]?.config})
 if(req.method!=='POST')return err('Permintaan tidak valid.',405)
 const d=req.body
 if(!d||typeof d!=='object'||Array.isArray(d)||JSON.stringify(d).length>90000)return err('Format tidak valid.')
 if(['daftar','cek','login'].includes(route)){
 const k='rate:'+route+hash(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown')+Math.floor(Date.now()/60000)
 const [limit]=await q("INSERT INTO lc_sessions VALUES($1,'1',now()+interval '1 minute') ON CONFLICT(k) DO UPDATE SET v=to_jsonb(lc_sessions.v::int+1) RETURNING v",[k])
 if(limit.v>(route==='cek'?60:10))return err('Coba lagi dalam satu menit.',429)
 if(limit.v===1)await q('DELETE FROM lc_sessions WHERE expires<now()')
 }
 if(route==='keluar'||route==='logout'){
 const name=route==='keluar'?'lcuser':'lcadmin'
 await get(name,true);set(name,'',0);return send({})
 }
 if(route==='login'){
 if(!pass||pass.length<14)return err('Atur ADMIN_PASSWORD minimal 14 karakter di Vercel.',503)
 if(typeof d.password!=='string'||!timingSafeEqual(Buffer.from(hash(pass)),Buffer.from(hash(d.password))))return err('Kata sandi salah.',401)
 await issue('lcadmin',{ok:true},3600);return send({})
 }
 if(route==='mine'||route==='daftar'){
 if(!user)return err('Silakan login ulang dengan Discord.',401)
 if(route==='mine')return send(await q('SELECT id,created,status,note,meeting,data->>\'Posisi yang dilamar\' AS position FROM lc_apps WHERE discord=$1 ORDER BY id DESC',[user.id]))
 if(d.account!==user.id)return err('Akun berubah. Muat ulang halaman.')
 delete d.account
 const custom=d.custom
 delete d.custom
const keys=['Nama panggilan','Usia','Nama karakter','Username Discord','Posisi yang dilamar','Waktu aktif','Pengalaman roleplay dan menjadi staff','Mengapa ingin bergabung dengan tim kami?','Temanmu dilaporkan melanggar aturan. Apa langkahmu?']
d[keys[3]]=user.username
if(Object.keys(d).length!==9||keys.some((k,i)=>typeof d[k]!=='string'||d[k].trim().length<(i<6?1:15)||d[k].length>(i<6?80:900))||!Number.isInteger(+d.Usia)||+d.Usia<1||+d.Usia>120)return err('Periksa kembali isian.')
 const code=rnd()
 const [catalog]=await q('SELECT items,rev FROM lc_jobs WHERE id=1')
 const job=catalog.items.find(j=>j.open&&j.name===d[keys[4]])
 if(!job)return err('Posisi ditutup. Muat ulang halaman.')
 try{d.custom=answers(job,custom||[])}catch{return err('Pertanyaan berubah atau jawaban belum lengkap. Muat ulang formulir.')}
 if((await q('SELECT blocked FROM lc_people WHERE discord=$1',[user.id]))[0]?.blocked)return err('Akun ini tidak dapat mengirim lamaran. Hubungi tim rekrutmen.',403)
 const saved=await locked(`INSERT INTO lc_apps(discord,code,data,notify_in)
 SELECT $1,$2,$3::jsonb || jsonb_build_object('roleIcon',item->>'icon','roleColor',item->>'color'),'pending'
 FROM lc_jobs CROSS JOIN LATERAL jsonb_array_elements(items) AS item
 WHERE lc_jobs.id=1 AND item->>'name'=$4 AND item->>'open'='true' AND lc_jobs.rev=$5
 AND (COALESCE((item->>'quota')::int,0)=0 OR (SELECT count(*) FROM lc_apps WHERE status<>'Ditolak' AND data->>'Posisi yang dilamar'=$4)<(item->>'quota')::int)
 ON CONFLICT DO NOTHING RETURNING id`,[user.id,hash(code),JSON.stringify({...d,'ID Discord':user.id,'Nama Discord':user.name}),d[keys[4]],catalog.rev])
 if(!saved.length){
 const [old]=await q("SELECT id FROM lc_apps WHERE discord=$1 AND status!='Ditolak'",[user.id])
 return err(old?'Lamaran aktif sudah ada. Buka Lamaran saya.':'Posisi sudah tidak tersedia. Muat ulang dan pilih posisi lain.',409)
 }
 await deliver(q,saved[0].id,0,'inbox',origin)
 return send({code})
 }
 if(route==='cek'){
 const [item]=await q('SELECT status,note,meeting FROM lc_apps WHERE code=$1',[hash(d.code)])
 return item?send(item):err('Kode tidak ditemukan.',404)
 }
 const owner=read('lcadmin')&&(await get('lcadmin'))?.ok
 const role=owner?'Owner':user?(await q('SELECT priv FROM lc_people WHERE discord=$1',[user.id]))[0]?.priv:null
 if(!role)return err('Silakan masuk sebagai admin.',401)
 if(!allowed(role,route,d))return err('Akses tidak diizinkan.',403)
 const actor=owner?'Owner • sandi':role+' • '+user.id
 async function audit(action){try{await q('INSERT INTO lc_events(actor,action) VALUES($1,$2)',[actor,action])}catch{console.error('Gagal menyimpan log')}}
 if(route==='brand'){
 const {logo,bg,accent,headline,copy}=d
 if(![logo,bg].every(x=>typeof x==='string'&&(!x||(/^https:\/\/[^\s"<>]+$/i.test(x)&&x.length<=800)))||typeof accent!=='string'||!/^#[0-9a-f]{6}$/i.test(accent)||typeof headline!=='string'||headline.length>18||typeof copy!=='string'||copy.length>160)return err('Periksa warna, panjang teks, dan URL HTTPS.')
 const config={logo,bg,accent,headline,copy}
 await q('INSERT INTO lc_brand VALUES(1,$1::jsonb) ON CONFLICT(id) DO UPDATE SET config=excluded.config',[JSON.stringify(config)])
 await audit('Mengubah tampilan portal');return send(config)
 }
 if(route==='access')return send({role})
 if(route==='logs')return send(await q('SELECT at_time,actor,action FROM lc_events ORDER BY id DESC LIMIT 100'))
 if(route==='members')return send(await q('SELECT * FROM lc_people WHERE blocked OR priv IS NOT NULL ORDER BY discord'))
 if(['grant','block'].includes(route)&&typeof d.discord==='string'&&/^\d{15,22}$/.test(d.discord)){
 if(route==='grant'&&['','Owner','Management','Interviewer'].includes(d.priv)){
 await q('INSERT INTO lc_people(discord,priv) VALUES($1,$2) ON CONFLICT(discord) DO UPDATE SET priv=excluded.priv',[d.discord,d.priv||null])
 await audit('Akses '+d.discord+' → '+(d.priv||'dicabut'));return send({})
 }
 if(route==='block'&&typeof d.blocked==='boolean'){
 await q('INSERT INTO lc_people(discord,blocked) VALUES($1,$2) ON CONFLICT(discord) DO UPDATE SET blocked=excluded.blocked',[d.discord,d.blocked])
 await audit((d.blocked?'Blokir ':'Buka blokir ')+d.discord);return send({})
 }
 }
 
 if(route==='jobs')return send((await q('SELECT items,rev FROM lc_jobs WHERE id=1'))[0])
 if(route==='saveJobs'&&Number.isInteger(d.rev)){
 let items
 try{items=jobs.validate(d.items)}catch{return err('Periksa nama unik 2–40 karakter, deskripsi, ikon dan warna. Maksimal 36 posisi.')}
 const [updated]=await q('UPDATE lc_jobs SET items=$1::jsonb,rev=rev+1 WHERE id=1 AND rev=$2 RETURNING items,rev',[JSON.stringify(items),d.rev])
 if(updated)await audit('Memperbarui lowongan dan formulir • revisi '+updated.rev)
 return updated?send(updated):err('Admin lain telah mengubah posisi. Tutup dan buka lagi menu posisi.',409)
 }
 if(route==='delete'&&Number.isInteger(d.id)&&Number.isInteger(d.rev)&&d.confirmation==='LC-'+String(d.id).padStart(4,'0')){
 const deleted=await q('DELETE FROM lc_apps WHERE id=$1 AND rev=$2 RETURNING id',[d.id,d.rev])
 if(deleted.length)await audit('Hapus lamaran #'+d.id)
 return deleted.length?send({deleted:true}):err('Data berubah. Perbarui daftar.',409)
 }
 if(route==='retry'&&Number.isInteger(d.id)&&Number.isInteger(d.rev)&&['inbox','result'].includes(d.kind))return send({notification:await deliver(q,d.id,d.rev,d.kind,origin)})
 if(route==='list')return send(await q('SELECT id,created,status,note,rev,data,notify_in,notify_out,meeting,internal_note FROM lc_apps ORDER BY id DESC'))
 if(route==='review'&&Number.isInteger(d.id)&&Number.isInteger(d.rev)&&['Wawancara','Diterima','Ditolak','Menunggu'].includes(d.status)&&typeof d.note==='string'&&d.note.length<=500){
 let meeting=null
 if(typeof d.internal!=='string'||d.internal.length>800)return err('Periksa catatan internal.')
 if(d.status==='Wawancara'){
 try{meeting=require('../lib/interview').normalize(d.meeting)}catch{return err('Lengkapi jadwal, lokasi, pewawancara dan ID kanal yang benar.')}
 }
 const value=meeting?JSON.stringify(meeting):null
 const changed=await locked(`UPDATE lc_apps SET status=$1,note=$2,rev=rev+1,meeting=$5::jsonb,internal_note=$6,
 notify_out=CASE WHEN status<>$1 OR meeting IS DISTINCT FROM $5::jsonb THEN 'pending' ELSE notify_out END
 WHERE id=$3 AND rev=$4 AND ($7::boolean OR status IN ('Menunggu','Wawancara'))
 AND (status<>'Ditolak' OR $1='Ditolak' OR NOT EXISTS(
 SELECT 1 FROM lc_jobs CROSS JOIN LATERAL jsonb_array_elements(items) item
 WHERE item->>'name'=lc_apps.data->>'Posisi yang dilamar' AND (item->>'quota')::int>0
 AND (SELECT count(*) FROM lc_apps active WHERE active.status<>'Ditolak' AND active.data->>'Posisi yang dilamar'=item->>'name')>=(item->>'quota')::int))
 AND ($5::jsonb IS NULL OR meeting=$5::jsonb OR ($5::jsonb->>'start')::bigint>extract(epoch from now()))
 RETURNING id,rev,notify_out`,[d.status,d.note,d.id,d.rev,value,d.internal,role!=='Interviewer'])
 if(!changed.length)return err('Perbarui daftar dan pastikan jadwal baru belum lewat.',409)
 await audit('Lamaran #'+d.id+' → '+d.status)
 const a=changed[0]
 return send({notification:a.notify_out==='pending'?await deliver(q,a.id,a.rev,'result',origin):'Status tetap, tanpa ping baru'})
 }
 return err('Permintaan tidak dikenal.')
 }catch(e){if(e.code==='23505')return err('Akun ini sudah mempunyai lamaran aktif.',409);console.error('LC error',e.code||e.name);return err('Periksa koneksi database dan konfigurasi Vercel.',503)}
}
