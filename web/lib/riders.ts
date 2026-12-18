type State=Record<string,any>;
export function riderView(state:State,user:string,owner:string){
 const profile=state.riders?.[user] || (user===owner?state:null);
 return {bookings:state.bookings.filter((b:State)=>(b.rider||owner)===user).map(({rider,...b}:State)=>b),blocks:[],profile:profile?.profile||{name:"",email:"",phone:"",demoCard:false},preferences:profile?.preferences||{drinks:[],snacks:[],ambience:"Sem preferência",notes:""},nextId:state.nextId,settings:{drinks:state.settings.drinks,snacks:state.settings.snacks}};
}
const stamp=(date:string,time:string)=>Date.parse(date+"T"+time+":00-03:00");
export function interval(b:State,buffer=0){
 const start=stamp(b.date,b.time);
 const min=b.type==="round"?1+(stamp(b.returnDate,b.returnTime)-start)/60000:b.type==="hourly"?Number(b.hours)*60:b.type==="wait"?Number(b.wait)+1:1;
 const duration=Math.max(min,Number(b.duration||0));
 return [start,start+(duration+Number(buffer))*60000];
}
export function available(s:State,b:State){
 const [start,end]=interval(b,s.settings.buffer);
 if(!(start>Date.now()&&end>start))return false;
 return !s.blocks.some((x:State)=>start<stamp(x.endDate,x.endTime)&&end>stamp(x.date,x.time))&&!s.bookings.some((x:State)=>{
 if(x.id===b.id||!["accepted","quoted","confirmed","way","arrived","intrip"].includes(x.status))return false;
 const [a,z]=interval(x,s.settings.buffer);return start<z&&end>a;
 });
}
export function mergeRider(current:State,input:State,user:string,owner:string){
 const s=structuredClone(current);
 const own=riderView(s,user,owner).bookings;
 if(input.bookings.length<own.length||input.bookings.length>own.length+1)return null;
 for(let i=0;i<own.length;i++){
 const b=s.bookings.find((v:State)=>v.id===own[i].id),n=input.bookings[i];
 if(n.id!==b.id)return null;
 if(b.liveId||["way","arrived","intrip","completed","declined","cancelled"].includes(b.status)){
 if(b.status!==n.status)return null;
 continue;
 }
 if(n.status==="cancelled"){
 b.status="cancelled";
 const p=b.payments?.at(-1);
 if(p?.status==="approved"){p.status="refunded";p.refundedAt=new Date().toISOString();p.refundAmountCents=p.amountCents;b.refund=true}
 else if(p?.status==="pending")p.status="cancelled";
 }else if(b.status==="quoted"&&["quoted","confirmed"].includes(n.status)){
 const p=n.payments?.at(-1);
 if(n.status==="confirmed"&&(!p||p.status!=="approved"||!available(s,b)))return null;
 if(p&&(!p.simulation||p.amountCents!==Math.round(b.price*100)))return null;
 b.payments=n.payments;b.status=n.status;b.paid=n.status==="confirmed";
 }else if(b.status!==n.status)return null;
 }
 if(input.bookings.length>own.length){
 const n=input.bookings.at(-1);
 if(n.id!==String(s.nextId).padStart(4,"0")||n.status!=="pending"||!n.name.trim()||!n.origin.trim()||!n.destination.trim()||!["one","round","wait","hourly"].includes(n.type)||!/^\d{4}-\d\d-\d\d$/.test(n.date)||!/^\d\d:\d\d$/.test(n.time))return null;
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.time)||!/^([1-4])$/.test(n.passengers)||!/^[0-4]$/.test(n.bags))return null;
 if(n.type==="round"&&!(stamp(n.returnDate,n.returnTime)>stamp(n.date,n.time)))return null;
 if(n.type==="hourly"&&![1,2,3,4,6,8,12].includes(Number(n.hours)))return null;
 if(n.type==="wait"&&![30,60,90,120,180,240,360].includes(Number(n.wait)))return null;
 if([n.name,n.origin,n.destination,n.notes,n.phone].some(v=>typeof v!=="string"||v.length>1000))return null;
 const b:State={rider:user,status:"pending",price:null,paid:false,refund:false,createdAt:new Date().toISOString()};
 for(const k of ["id","name","phone","type","origin","destination","date","time","returnDate","returnTime","wait","hours","passengers","bags","notes","prefs"])b[k]=n[k];
 if(!available(s,b)||s.bookings.length>=500)return null;
 s.bookings.push(b);s.nextId++;
 }
 s.riders={...s.riders,[user]:{profile:input.profile,preferences:input.preferences}};
 return s;
}
export function removePilotProfile(current:State,user:string,owner:string){
 const own=riderView(current,user,owner).bookings;
 if(own.some((b:State)=>b.liveId||!["completed","declined","cancelled"].includes(b.status)))return null;
 const next=structuredClone(current);
 next.bookings=next.bookings.filter((b:State)=>(b.rider||owner)!==user);
 if(next.riders)delete next.riders[user];
 if(user===owner){
 next.profile={name:"",email:"",phone:"",demoCard:false};
 next.preferences={drinks:[],snacks:[],ambience:"Sem preferência",notes:""};
 }
 return next;
}
