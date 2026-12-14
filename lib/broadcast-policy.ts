export function personalize(text:string,name:string){
 const clean=name.trim();
 return clean?text.replaceAll('{{nombre}}',()=>clean):text.replace(/,? *\{\{nombre\}\}/g,'').trim();
}
export function broadcastTemplate(id:string,text:string){
 return {key:'bb_'+id.replaceAll('-',''),text};
}
export function recipients(rows:any[],normalize:(phone:string,country:string)=>string){
 const seen=new Set<string>();
 return rows.flatMap(row=>{
  const number=normalize(row.phone,row.country_code);
  if(!number||seen.has(number))return [];
  seen.add(number);
  return [{...row,number}];
 });
}
