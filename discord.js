const idOK=x=>/^\d{15,22}$/.test(x)
const clean=v=>String(v||'—').replace(/[@*_~`|<>\[\]\\]/g,c=>String.fromCharCode(c.charCodeAt(0)+65248)).replace(/https?:/gi,'：').trim()||'—'
const field=(name,v,inline=true)=>({name,value:clean(v),inline})
const styles={
 Wawancara:[0x3498ff,'🎙️ Undangan wawancara','Kamu lolos ke tahap wawancara. Cek pesan admin di portal untuk detail pertemuan.'],
 Diterima:[0x25ce91,'✅ Lamaran diterima','**Selamat datang di tim Lembar Cerita Roleplay!** 🎉\nKami menantikan kontribusimu untuk kota ini.'],
 Ditolak:[0xff607b,'📩 Lamaran belum diterima','Terima kasih sudah meluangkan waktu untuk mengikuti seleksi kali ini.'],
 Menunggu:[0xf5bf55,'⏳ Lamaran ditinjau kembali','Tim sedang meninjau kembali lamaranmu.']
}
function payload(a,kind,origin,env){
 const d=a.data, ref='LC-'+String(a.id).padStart(4,'0'), pos=clean(d['Posisi yang dilamar']), icon=d.roleIcon||'💼'
 const base={username:'Lembar Cerita • Rekrutmen',avatar_url:origin+'/logo.png'}
 const embed={author:{name:'LEMBAR CERITA   /   '+(kind==='inbox'?'TIM REKRUTMEN':'HASIL SELEKSI'),icon_url:base.avatar_url},url:origin,thumbnail:{url:base.avatar_url},timestamp:new Date().toISOString(),footer:{text:'FIVEM   •   LEMBAR CERITA RP   /   '+ref}}
 if(kind==='inbox'){
 const roles=(env.ADMIN_ROLE_IDS||'').split(',').map(s=>s.trim()).filter(Boolean)
 const users=(env.ADMIN_USER_IDS||'').split(',').map(s=>s.trim()).filter(Boolean)
 if(![...roles,...users].length||roles.length+users.length>30||![...roles,...users].every(idOK))throw Error('ID admin belum valid')
 const tags=[...roles.map(x=>'<@&'+x+'>'),...users.map(x=>'<@'+x+'>')].join(' ')
 return {...base,content:tags+' • Ada lamaran baru untuk ditinjau.',allowed_mentions:{parse:[],roles,users},embeds:[{...embed,color:parseInt((d.roleColor||'#267aff').slice(1),16),title:icon+'  '+pos+'  •  Lamaran baru',description:'**'+ref+'**  ·  🟡 Menunggu peninjauan\n[Masuk ke panel admin]('+origin+') untuk meninjau jawaban.',fields:[
 field('👤 Pelamar',d['Nama panggilan']),field('🎭 Karakter',d['Nama karakter']),field('🗓 Usia',d.Usia+' tahun'),
 field('💬 Discord',d['Username Discord']),field('ID Discord',a.discord),field('🕘 Waktu aktif',d['Waktu aktif']),
 ...(d.custom?.length?[field('📑 Formulir khusus',d.custom.length+' jawaban tersedia di panel admin.',false)]:[]),field('01   Pengalaman',d['Pengalaman roleplay dan menjadi staff'],false),
 field('02   Motivasi',d['Mengapa ingin bergabung dengan tim kami?'],false),
 field('03   Studi kasus • laporan terhadap teman',d['Temanmu dilaporkan melanggar aturan. Apa langkahmu?'],false)
 ]}]}
 }
 if(!idOK(a.discord))throw Error('ID pelamar tidak valid')
 const [color,title,description]=styles[a.status]
 const m=a.status==='Wawancara'?a.meeting:null
 const fields=[field(icon+'  Posisi',pos),field('🔖  Nomor lamaran',ref),field('📋  Tahap',a.status)]
 if(!m&&a.status!=='Wawancara'){
 const next={Diterima:'Buka **Lamaran saya** untuk membaca informasi orientasi dan instruksi tim.',Ditolak:'Baca masukan dari tim di portal. Kamu dapat melamar kembali saat posisi yang cocok tersedia.',Menunggu:'Tidak perlu mengirim ulang formulir. Tim akan mengabari kamu saat ada keputusan.'}
 fields.push({name:'✦  Langkah berikutnya',value:next[a.status],inline:false})
 }
 if(m){
 const date=new Date(m.start*1000)
 const fmt=opt=>date.toLocaleString('id-ID',{...opt,timeZone:'Asia/Jakarta'})
 const day=fmt({weekday:'long',day:'numeric',month:'long',year:'numeric'})
 const time=new Date((m.start+25200)*1000).toISOString().slice(11,16)
 fields.push(field('📅 Hari & tanggal',day),field('🕒 Mulai',time+' WIB'),field('⏱ Durasi',m.duration+' menit'),
 {name:'🌏 Waktu di perangkatmu',value:'<t:'+m.start+':F>  •  <t:'+m.start+':R>',inline:false},
 {name:'📍 Tempat wawancara',value:clean(m.place)+(m.channel?'  •  <#'+m.channel+'>':''),inline:false},
 field('🎧 Pewawancara',m.host,false))
 if(m.guide)fields.push(field('📌 Persiapan',m.guide,false))
 }
 fields.push({name:'🔗 Portal pelamar',value:'[Buka portal rekrutmen  ↗]('+origin+')  •  Masuk dengan Discord lalu pilih **Lamaran saya**.',inline:false})
 return {...base,content:'<@'+a.discord+'> • '+(m?'Berikut jadwal wawancara terbarumu.':'Ada pembaruan hasil seleksi kamu.'),allowed_mentions:{parse:[],users:[a.discord]},embeds:[{...embed,color,title,description:m?'**Selamat, kamu lolos seleksi awal!**\nCatat waktu dan tempat pertemuan berikut.':description,fields}]}

}
async function deliver(q,id,rev,kind,origin){
 const col=kind==='inbox'?'notify_in':'notify_out'
 const lock=String(Date.now())
 let acquired=false, result='Gagal terhubung'
 try{
 const [a]=await q("UPDATE lc_apps SET "+col+"=$1 WHERE id=$2 AND (rev=$3 OR $4::boolean) AND ("+col+" IN ('pending','failed') OR (CASE WHEN "+col+" ~ '^[0-9]{13}$' THEN "+col+"::bigint ELSE NULL END)<$5::bigint) RETURNING id,discord,data,status,meeting",[lock,id,rev,kind==='inbox',Date.now()-60000])
 if(!a)return 'Sudah diproses atau data berubah'
 acquired=true
 const env=process.env
 const raw=kind==='inbox'?env.DISCORD_WEBHOOK_ADMIN:env.DISCORD_WEBHOOK_HASIL
 if(!raw)result='Webhook belum diatur'
 else{
 const url=new URL(raw)
 if(url.origin!=='https://discord.com'||!/^\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+\/?$/.test(url.pathname))throw Error()
 url.searchParams.set('wait','true')
 const body=payload(a,kind,origin,env)
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(5500)})
 result=response.ok?'Terkirim':'Discord HTTP '+response.status
 }
 }catch(e){if(e.message==='ID admin belum valid')result=e.message}
 if(acquired)try{await q('UPDATE lc_apps SET '+col+'=$1 WHERE id=$2 AND '+col+'=$3',[result==='Terkirim'?'sent':'failed',id,lock])}catch{return 'Status kirim belum tercatat. Cek kanal Discord.'}
 return result
}
module.exports={deliver,payload}
