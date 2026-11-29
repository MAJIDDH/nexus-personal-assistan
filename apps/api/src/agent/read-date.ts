// Read-only date selectors. Write-command date parsing and approval payloads are untouched.
export type ReadDay={kind:'tomorrow'}|{kind:'jalali';year:number;month:number;day:number};
export const readDateError='کدام روز را می‌خواهید؟ «امروز»، «فردا» یا تاریخ کامل شمسی مانند ۱۴۰۵/۰۹/۰۱ را مشخص کنید؛ بازه سال پشتیبانی‌شده ۱۳۰۰ تا ۱۴۹۹ است. تاریخ نامعتبر یا چند روز هم‌زمان پذیرفته نمی‌شود. هیچ عملیاتی انجام نشد.';
const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const gregorian=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tehran',calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'numeric',day:'numeric'});
const persian=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',calendar:'persian',numberingSystem:'latn',year:'numeric',month:'numeric',day:'numeric'});
function parts(format:Intl.DateTimeFormat,time:number){const p=Object.fromEntries(format.formatToParts(time).map(v=>[v.type,v.value]));return {year:+p.year,month:+p.month,day:+p.day};}
const serial=(p:{year:number;month:number;day:number})=>p.year*10000+p.month*100+p.day;
function jalaliCivil(day:Extract<ReadDay,{kind:'jalali'}>){
 if(day.year<1300||day.year>1499||day.month<1||day.month>12||day.day<1||day.day>31)throw Error(readDateError);
 let low=Math.floor(Date.UTC(day.year+621,2,1)/86400000),high=Math.floor(Date.UTC(day.year+622,3,1)/86400000);
 const target=serial(day);
 while(low<high){const mid=Math.floor((low+high)/2);if(serial(parts(persian,mid*86400000))<target)low=mid+1;else high=mid;}
 if(serial(parts(persian,low*86400000))!==target)throw Error(readDateError);
 const d=new Date(low*86400000);return {year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate()};
}
// First instant of a Tehran civil date, including historical skipped/repeated midnight.
function boundary(civil:{year:number;month:number;day:number}){
 const guess=Date.UTC(civil.year,civil.month-1,civil.day),target=serial(civil);
 let low=guess-36*3600000,high=guess+36*3600000;
 while(low<high){const mid=Math.floor((low+high)/2);if(serial(parts(gregorian,mid))<target)low=mid+1;else high=mid;}
 return low;
}
export function readDayRange(day:ReadDay,now:Date){
 if(!Number.isFinite(+now))throw Error(readDateError);
 let civil=day.kind==='jalali'?jalaliCivil(day):parts(gregorian,+now);
 const date=new Date(Date.UTC(civil.year,civil.month-1,civil.day+(day.kind==='tomorrow'?1:0)));
 civil={year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate()};
 const next=new Date(Date.UTC(civil.year,civil.month-1,civil.day+1));
 return {start:boundary(civil),end:boundary({year:next.getUTCFullYear(),month:next.getUTCMonth()+1,day:next.getUTCDate()})};
}
export function readDayLabel(day:ReadDay){return day.kind==='tomorrow'?'فردا':`${day.year}/${day.month}/${day.day} شمسی`;}
export function readCommandParts(text:string){
 const split=text.search(/\||\s+و\s+(?=(?:جستجوی? (?:در )?)?حافظه\s*:)/);
 return {head:split<0?text:text.slice(0,split),tail:split<0?'':text.slice(split)};
}
/** Replace only a read/planning command's head; memory queries remain verbatim. */
export function selectReadDay(text:string):{text:string;day?:ReadDay}|{error:string}{
 const {head,tail}=readCommandParts(text);
 const normalized=head.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[∕⁄]/g,'/').replace(/[–−]/g,'-').replace(/(\d)\s*([/.-])\s*(?=\d)/g,'$1$2');
 const pattern=new RegExp(`(?:روز |تاریخ )?(?:[0-9]{1,4}[/.-][0-9]{1,2}[/.-][0-9]{1,4}|[0-9]{1,2} (?:${months.join('|')}) [0-9]{4})|(?:امروز|فردا)(?:مو|م)?(?= |$)`,'g');
 const found=[...normalized.matchAll(pattern)];
 if(!found.length)return /\d[/.-]\d/.test(normalized)||new RegExp(`\\d+ (?:${months.join('|')})(?: |$)`).test(normalized)?{error:readDateError}:{text};
 if(found.length!==1)return {error:readDateError};
 const match=found[0],token=match[0].replace(/^(?:روز|تاریخ) /,'');if(/^امروز/.test(token))return {text};
 let day:ReadDay;
 if(/^فردا/.test(token))day={kind:'tomorrow'};
 else{
  const numeric=token.match(/^(\d{4})([/.-])(\d{1,2})\2(\d{1,2})$/),named=token.match(new RegExp(`^(\\d{1,2}) (${months.join('|')}) (\\d{4})$`));
  if(!numeric&&!named)return {error:readDateError};
  day=numeric?{kind:'jalali',year:+numeric[1],month:+numeric[3],day:+numeric[4]}:{kind:'jalali',year:+named![3],month:months.indexOf(named![2])+1,day:+named![1]};
  try{jalaliCivil(day)}catch{return {error:readDateError}}
 }
 const replacement=token.startsWith('فردا')?token.replace('فردا','امروز'):'امروز';
 return {day,text:normalized.slice(0,match.index)+replacement+normalized.slice(match.index!+match[0].length)+tail};
}
