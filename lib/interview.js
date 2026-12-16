function normalize(input){
 if(!input||typeof input!=='object')throw Error()
 const result={}
 for(const [k,max] of Object.entries({place:120,host:70,guide:350,channel:22})){
  const v=input[k]??''
  if(typeof v!=='string'||v.trim().length>max)throw Error()
  result[k]=v.trim()
 }
 if(!result.place||!result.host||(result.channel&&!/^\d{15,22}$/.test(result.channel)))throw Error()
 const start=input.start, duration=input.duration
 if(!Number.isSafeInteger(start)||start<1577836800||start>4102444800||start%60||!Number.isInteger(duration)||duration<5||duration>240)throw Error()
 return {...result,start,duration}
}
module.exports={normalize}
