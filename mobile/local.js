async function localCall(opts){
 const key='volt-piloto1',owner='demo',record=JSON.parse(localStorage.getItem(key)||'null')||{revision:0,state:structuredClone(DEFAULT)};
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 if(opts.method!=='PUT')return reply({revision:record.revision,state:admin?record.state:riderView(record.state,owner,owner)});
 const incoming=JSON.parse(opts.body);
 if(incoming.revision!==record.revision)return reply({error:'Atualize a tela.'},409);
 const state=opts.headers['X-Volt-Operation']==='delete-profile'?removePilotProfile(record.state,owner,owner):admin?incoming.state:mergeRider(record.state,incoming.state,owner,owner);
 if(!state)return reply({error:'Confira as viagens em aberto e os horários indisponíveis.'},409);
 localStorage.setItem(key,JSON.stringify({revision:record.revision+1,state}));
 return reply({revision:record.revision+1});
}
