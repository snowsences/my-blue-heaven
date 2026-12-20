/* Pure planner for the private, additive ChatGPT trip inbox. */
(function (root) {
  'use strict';
  const key = v => String(v || '').trim().normalize('NFC').toLowerCase();
  const fileId = name => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/.test(name) ? name.slice(0,-5) : null;
  function str(value, label, max, optional=false) {
    if (optional && (value === undefined || value === '')) return '';
    if (typeof value !== 'string' || !value.trim() || value.length > max) throw Error('Invalid '+label);
    return value.trim();
  }
  function day(v, month=false) {
    if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return v;
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v+'T00:00:00Z')) || new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v) throw Error('Invalid date');
    return v;
  }
  function range(t) {
    const start=day(t.startDate,true);
    if (start.length===7) {
      if(t.endDate) throw Error('Month-only trip cannot have an end date');
      return [start+'-01',start+'-31'];
    }
    const end=t.endDate ? day(t.endDate) : start;
    if(end<start) throw Error('End date precedes start');
    return [start,end];
  }
  function within(v,t) { const d=day(v), [a,b]=range(t); if(d<a||d>b)throw Error('Date outside trip: '+d); return d; }
  function array(v,label,max=200) { if(v===undefined)return []; if(!Array.isArray(v)||v.length>max)throw Error('Invalid '+label); return v; }
  function planTrip(input, filename, rows) {
    const command=fileId(filename);
    if (!command || !input || input.version!==1 || !['create','append'].includes(input.action)) throw Error('Invalid trip command');
    if(rows.some(t=>(t.inboxCommands||[]).includes(command)||t.id==='inbox_trip_'+command)) return null;
    let prior, draft;
    if(input.action==='create'){
      const name=str(input.name,'trip name',80), startDate=day(input.startDate,true), endDate=input.endDate?day(input.endDate):'';
      if(rows.some(t=>key(t.name)===key(name)&&t.startDate===startDate))throw Error('Trip already exists; use append');
      draft={id:'inbox_trip_'+command,name,startDate,endDate,places:[],activities:[],notes:[],dayTitles:{},assign:{},photos:[],order:{},stopGeo:{}};
    }else{
      const target=input.target;
      if(!target || typeof target!=='object')throw Error('Trip target required');
      const matches=target.id?rows.filter(t=>t.id===target.id):rows.filter(t=>key(t.name)===key(str(target.name,'target name',80))&&t.startDate===day(target.startDate,true));
      if(matches.length!==1)throw Error('Trip target missing or ambiguous');
      prior=matches[0];
      draft=JSON.parse(JSON.stringify(prior));
    }
    range(draft);
    draft.places ||= []; draft.activities ||= []; draft.notes ||= []; draft.dayTitles ||= {}; draft.assign ||= {};
    for(const [i,p] of array(input.places,'places').entries()){
      const name=str(p?.name,'place name',200), days=[...new Set(array(p.days,'place dates',366).map(d=>within(d,draft)))].sort();
      const same=draft.places.filter(q=>key(q.name)===key(name));
      const existing=same.find(q=>JSON.stringify((q.days||[]).slice().sort())===JSON.stringify(days));
      if(existing)continue;
      if(input.action==='append'&&same.length===1 && (days.length===0 || !(same[0].days||[]).length)){
        same[0].days=[...new Set([...(same[0].days||[]),...days])].sort();continue;
      }
      draft.places.push({id:'inbox_place_'+command+'_'+i,name,days});
    }
    const titles=input.dayTitles;
    if(titles!==undefined){
      if(!titles||typeof titles!=='object'||Array.isArray(titles)||Object.keys(titles).length>366)throw Error('Invalid day titles');
      for(const [date,title] of Object.entries(titles)){within(date,draft); const v=str(title,'day title',120); if(!draft.dayTitles[date]) draft.dayTitles[date]=v;}
    }
    for(const [i,a] of array(input.activities,'activities').entries()){
      const name=str(a?.name,'activity name',80), date=within(a.date,draft), description=str(a.description,'description',140,true);
      if(draft.activities.some(x=>key(x.name)===key(name)&&x.date===date))continue;
      const id='inbox_activity_'+command+'_'+i;
      if(a.place){
        const matches=draft.places.filter(p=>key(p.name)===key(a.place));
        const dated=matches.filter(p=>(p.days||[]).includes(date));
        const selected=dated.length===1?dated[0]:matches.length===1?matches[0]:null;
        if(!selected)throw Error('Unknown or ambiguous activity place: '+a.place);
        draft.assign['a:'+id]=selected.id;
      }
      draft.activities.push({id,name,date,description,photos:[],coverPhoto:''});
    }
    for(const [i,n] of array(input.notes,'notes').entries()){
      const text=str(n?.text,'note',10000), anchor=n.date?{type:'day',date:within(n.date,draft)}:{type:'trip',id:''};
      if(draft.notes.some(x=>x.text===text&&x.anchor?.type===anchor.type&&x.anchor?.date===anchor.date))continue;
      draft.notes.push({id:'inbox_note_'+command+'_'+i,text,anchor,createdAt:new Date().toISOString()});
    }
    draft.inboxCommands=[...new Set([...(draft.inboxCommands||[]),command])];
    return {priorId:prior?.id||null,trip:draft,command};
  }
  const api={planTrip,fileId};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.TwoTopTripInbox=api;
})(globalThis);
