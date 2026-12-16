const initial=[
 {name:'Helper',about:'Dampingi pemain baru dan jawab pertanyaan seputar kota.',icon:'🎧',color:'#36BCFF',open:true},
 {name:'Admin',about:'Tinjau laporan pemain dan jaga jalannya roleplay.',icon:'🛡️',color:'#987BFF',open:true}
]
function validate(items){
 if(!Array.isArray(items)||items.length>36)throw Error()
 const used=new Set()
 return items.map(r=>{
 if(typeof r.name!=='string'||typeof r.about!=='string'||typeof r.open!=='boolean'||typeof r.color!=='string'||!/^#[0-9a-f]{6}$/i.test(r.color)||!['🎧','🛡️','🎬','💻','🎨','📣','⭐','📋','🎮','🤝'].includes(r.icon))throw Error()
 const name=r.name.trim().replace(/\s+/g,' '),key=name.toLowerCase()
 if(!/^[\p{L}\p{N}][\p{L}\p{N} &+.'()-]{1,39}$/u.test(name)||used.has(key)||!r.about.trim()||r.about.length>150)throw Error()
 used.add(key)
 const quota=r.quota??0,questions=r.questions??[]
 if(!Number.isInteger(quota)||quota<0||quota>9999||!Array.isArray(questions)||questions.length>8||questions.some(x=>typeof x!=='string'||!x.trim()||x.length>150)||new Set(questions.map(x=>x.trim().toLowerCase())).size!==questions.length)throw Error()
 return {quota,questions:questions.map(x=>x.trim()),name,about:r.about.trim(),icon:r.icon,color:r.color,open:r.open}
 })
}
module.exports={initial,validate}
