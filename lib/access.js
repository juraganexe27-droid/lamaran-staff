function allowed(role,route,data){
 if(role==='Owner')return true
 if(!['Management','Interviewer'].includes(role))return false
 if(['list','access','jobs'].includes(route))return true
 if(role==='Management')return ['retry','review','saveJobs','logs','block','members'].includes(route)
 return route==='review'&&data.status==='Wawancara'
}
function answers(job,values){
 const questions=job.questions||[]
 if(!Array.isArray(values)||questions.length!==values.length)throw Error()
 return questions.map((q,i)=>{
 const x=values[i]
 if(x?.question!==q||typeof x.answer!=='string'||!x.answer.trim()||x.answer.length>600)throw Error()
 return {question:q,answer:x.answer.trim()}
 })
}
module.exports={allowed,answers}
