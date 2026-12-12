(function(){
'use strict';
TS.register({name:'Постеры и критики',version:'1.5',settings:true,description:'КП сохраняется после открытия фильма. Для RT и Metacritic добавьте ключ MDBList через «Открыть».'});
TS.ui.addStyle([
'#home-rows .home-card:not(.home-cat-tile) .torrent-poster{position:relative;overflow:hidden;border-radius:.72vw!important;box-shadow:0 .25vw .65vw #0007}',
'#home-rows .home-card.focused:not(.home-cat-tile) .torrent-poster{outline:.2vw solid #fff;outline-offset:-.2vw;box-shadow:0 0 0 .14vw #fff}',
'.ext-detail-block .tpcrit,.ext-detail-btn[data-ext-button="mdbkey"],#detail-cinema-ratings .tpinline.tpscore,.torrent-poster .tpcrit{display:none!important}',
'.torrent-poster .tp15kp{position:absolute;top:3.5%;right:2.5%;z-index:9;display:inline-flex;align-items:center;font:inherit;font-weight:700;font-size:1.04vw;line-height:1.2;color:#fff;background:rgba(14,17,25,.86);border-radius:.32em;padding:.19em .32em;pointer-events:none;white-space:nowrap}',
'.torrent-poster .tp15kp b{color:#ff763d;font-size:.81em;margin-right:.37em;font-weight:800}',
'.tp14strip{display:flex;align-items:center;justify-content:center;pointer-events:none;color:white;font-family:inherit;font-weight:700;line-height:1;text-shadow:0 1px 4px rgba(0,0,0,.7)}',
'.torrent-poster .tp14strip{position:absolute;z-index:8;left:0;right:0;bottom:0;padding:19% 0 7%;background:linear-gradient(transparent,rgba(5,9,16,.91));font-size:.98vw}',
'.tp14strip .tp14score{display:inline-flex;align-items:center;white-space:nowrap;margin:0 .24em}',
'.tp14score img.tp14icon{display:inline-block!important;position:static!important;width:1.2em!important;height:1.2em!important;object-fit:contain;flex:none;margin:0 .29em 0 0;filter:drop-shadow(0 1px 2px #0006)}',
'#detail-view.catalog-detail-mode.detail-cinema .detail-cinema-head #detail-cinema-ratings .detail-cinema-rating{margin:0 .65em 0 0;white-space:nowrap}',
'#detail-cinema-ratings .tp14score{font-family:inherit;pointer-events:none}',
'#detail-cinema-ratings .tp14score:last-child{margin-right:0!important}'
].join(''));
var api=TS.storage.get('mdb',''), cache=TS.storage.get('scores',{}), active={}, paused=0, status='', revision=0, timer, saveTimer;
function id(m){return m && /^\d+$/.test(m.tmdbId) ? (m.type==='tv'?'show':'movie')+'/'+m.tmdbId : '';}
function prune(){
 var list=Object.keys(cache).sort(function(a,b){return cache[b].time-cache[a].time;});
 list.forEach(function(k,i){if(i>=1400 || Date.now()-cache[k].time>=604800000) delete cache[k];});
 TS.storage.set('scores',cache);
}
prune();
function put(k,r){
 cache[k]={time:Date.now(),data:r};
 clearTimeout(saveTimer);saveTimer=setTimeout(prune,600);
 return r;
}
function parse(rows){
 var out={};
 rows.forEach(function(r){
  if(!r || !/^(tomatoes|metacritic)$/.test(r.source) || r.value==null || !/^\d{1,3}(\.\d+)?$/.test(String(r.value)) || +r.value>100)return;
  out[r.source]=Math.round(+r.value);
 });
 return out;
}
var kp=TS.storage.get('kp15',{}), kpTimer, inflight=0;
function known(k){
 return api && cache[k] && Date.now()-cache[k].time<604800000?cache[k].data:null;
}
async function rememberKP(g,k){
 if(!k || g!==generation)return;
 var ref=k.replace('show/','tv_').replace('movie/','movie_');
 var selector='#detail-cinema-score[data-key="'+ref+'"] #detail-cinema-ratings .is-kp';
 var badge=(await TS.dom.query(selector,{limit:1}))[0];
 if(!badge||!badge.visible||g!==generation)return;
 var m=/^КП\s*(\d{1,2}(?:[.,]\d+)?)$/.exec((badge.text||'').trim());
 if(!m)return;
 var v=Number(m[1].replace(',','.'));
 if(!(v>0 && v<=10) || id(await TS.app.detail())!==k || g!==generation)return;
 if(kp[k] && kp[k].v===v && Date.now()-kp[k].t<3600000)return;
 kp[k]={v:v,t:Date.now()};
 var list=Object.keys(kp).sort(function(a,b){return kp[b].t-kp[a].t;});
 list.slice(1500).forEach(function(n){delete kp[n];});
 TS.storage.set('kp15',kp);
}
function watchKP(g,k,step){
 if(g!==generation||!k)return;
 rememberKP(g,k).catch(function(){}).then(function(){
  if(g===generation && step<10)kpTimer=setTimeout(function(){watchKP(g,k,step+1);},[100,200,350,500,850,1200,1800,2500,3500,5000][step]);
 });
}
function scores(k){
 if(!k || !api)return Promise.resolve(null);
 if(cache[k] && Date.now()-cache[k].time<86400000)return Promise.resolve(cache[k].data);
 if(active[k])return active[k];
 if(Date.now()<paused)return Promise.resolve(null);
 var rev=revision;inflight++;
 active[k]=TS.fetch('https://api.mdblist.com/tmdb/'+k+'?apikey='+encodeURIComponent(api)).then(function(res){
  if(rev!==revision)return null;
  if(res.status===404)return put(k,{});
  if(res.status===401 || res.status===403)throw Error('Проверь ключ MDBList');
  if(res.status===429)throw Error('Лимит MDBList. Повтори позже');
  if(!res.ok)throw Error('MDBList HTTP '+res.status);
  return res.json().then(function(d){
   if(rev!==revision)return null;
   if(!d || !Array.isArray(d.ratings))throw Error('Проверь ключ и ответ MDBList');
   status='MDBList подключён';
   return put(k,parse(d.ratings));
  });
 }).catch(function(e){
  if(rev===revision){paused=Date.now()+60000;status=/^(Проверь|Лимит|MDBList)/.test(e.message)?e.message:'Нет связи с MDBList';}
  return null;
 }).then(function(v){inflight--;if(rev===revision)delete active[k];return v;});
 return active[k];
}

function badges(r,full,key){
 if(!r)return '';
 var html='';
 function score(label,alt,path,value){
  var cls=full?'detail-cinema-rating tp14inline tp-'+key.replace('/','-')+' ':'';
  return '<span class="'+cls+'tp14score" title="'+label+'"><img class="tp14icon" alt="'+alt+'" src="'+path+'">'+value+'</span>';
 }
 if(r.tomatoes!=null)html+=score('Rotten Tomatoes','RT','https://upload.wikimedia.org/wikipedia/commons/'+(r.tomatoes>=60?'5/5b/Rotten_Tomatoes.svg':'5/52/Rotten_Tomatoes_rotten.svg'),r.tomatoes+'%');
 if(r.metacritic!=null)html+=score('Metacritic','MC','https://upload.wikimedia.org/wikipedia/commons/2/20/Metacritic.svg',r.metacritic);
 return full?html:(html?'<span class="tp14strip">'+html+'</span>':'');
}
var generation=0, repair;
async function inlineRatings(g,k,r){
 if(g!==generation)return;
 var row=(await TS.dom.query('#detail-cinema-ratings',{limit:1,text:false}))[0];
 if(row && g===generation){
  var prev=(await TS.dom.query('.tp14inline',{root:row.h,text:false})).filter(function(x){return x.own;});
  var html=badges(r,true,k);
  var signature='ver-'+(r&&r.tomatoes)+'-'+(r&&r.metacritic);
  html=html.replace(/tp14inline /g,'tp14inline '+signature+' ');
  var count=r?Number(r.tomatoes!=null)+Number(r.metacritic!=null):0;
  if(prev.length!==count || prev.some(function(x){return x.cls.split(' ').indexOf(signature)<0 || x.cls.split(' ').indexOf('tp-'+k.replace('/','-'))<0;})){
   for(var i=0;i<prev.length && g===generation;i++)await TS.dom.remove(prev[i].h);
   if(html && g===generation && id(await TS.app.detail())===k && g===generation)
    await TS.dom.create(html,{parent:row.h});
  }
 }
}
// The app rebuilds this row after its own asynchronous rating requests.
function monitor(g,k,data,step){
 if(g!==generation || !data)return;
 repair=setTimeout(async function(){
  if(g!==generation)return;
  try{
   if(await TS.app.screen()!=='detail')return;
   if(id(await TS.app.detail())!==k){refresh();return;}
   await inlineRatings(g,k,data);
  }catch(ignore){}
  monitor(g,k,data,step+1);
 },step<3?500:3500);
}
function refresh(){
 clearTimeout(repair);clearTimeout(kpTimer);
 var g=++generation;
 clearTimeout(timer);
 timer=setTimeout(function(){scan(g).catch(function(){});},24);
}
async function scan(g){
 var screen=await TS.app.screen();
 if(g!==generation)return;
 if(screen==='detail'){
  var k=id(await TS.app.detail());
  if(g!==generation)return;
  watchKP(g,k,0);
  var cached=known(k);
  if(cached)await inlineRatings(g,k,cached);
  var data=await scores(k) || cached;
  if(g!==generation)return;
  monitor(g,k,data,0);
  await inlineRatings(g,k,data);
  return;
 }
 if(screen!=='home')return;
 var vp=(await TS.dom.query('body',{rect:true,text:false,limit:1}))[0];
 if(!vp || !vp.rect)return;
 var cards=await TS.dom.query('#home-rows .catalog-row-card.home-card:not(.home-cat-tile)',{rect:true,text:false,limit:400});
 cards=cards.filter(function(c){
  var r=c.rect;
  return c.visible && r && r.w>0 && r.h>0 && r.x+r.w>0 && r.y+r.h>0 && r.x<vp.rect.w && r.y<vp.rect.h;
 }).sort(function(a,b){return Number(b.focused)-Number(a.focused);}).slice(0,20);
 // Local paint is independent of every pending network request.
 async function paint(c,k,box,r){
  if(g!==generation)return;
  var top=kp[k] && Date.now()-kp[k].t<604800000?kp[k].v.toFixed(1):'';
  var tag='tp-'+k.replace('/','-')+'-k'+top.replace('.','_')+'-r'+(r&&r.tomatoes)+'-m'+(r&&r.metacritic);
  var old=(await TS.dom.query('.tp14strip,.tp15kp',{root:box.h,text:false})).filter(function(x){return x.own;});
  var html=badges(r,false);
  if(old.length===Number(!!top)+Number(!!html) && old.every(function(x){return x.cls.split(' ').indexOf(tag)>=0;}))return;
  if(g!==generation || id(await TS.app.item(c.h))!==k || g!==generation)return;
  for(var i=0;i<old.length && g===generation;i++)await TS.dom.remove(old[i].h);
  html=html.replace('class="tp14strip"','class="tp14strip '+tag+'"');
  if(top)html+='<span class="tp15kp '+tag+'" title="Кинопоиск"><b>КП</b>'+top+'</span>';
  if(html && g===generation)await TS.dom.create(html,{parent:box.h});
 }
 var jobs=await Promise.all(cards.map(async function(c){
  try{
   var pair=await Promise.all([TS.app.item(c.h),TS.dom.query('.torrent-poster',{root:c.h,limit:1,text:false})]);
   var k=id(pair[0]),box=pair[1][0];
   if(!box||g!==generation)return;
   await paint(c,k,box,known(k));
   if(k && api && (!cache[k] || Date.now()-cache[k].time>=86400000))return {c:c,k:k,box:box};
  }catch(ignore){}
 }));
 jobs=jobs.filter(Boolean);
 async function next(){
  while(g===generation && jobs.length){
   var j=jobs.shift();
   try{
    while(inflight>=4 && !active[j.k] && g===generation)await new Promise(function(done){setTimeout(done,60);});
    if(g!==generation)return;
    var result=await scores(j.k);
    if(result && g===generation)await paint(j.c,j.k,j.box,result);
   }catch(ignore){}
  }
 }
 await Promise.all([next(),next(),next(),next()]);
}
TS.on('nav',function(e){if(e.screen==='home')refresh();});
TS.on('screen',refresh);TS.on('home',refresh);TS.on('detail',refresh);
TS.on('settings',openKeyboard);
function focusKeyboard(){
 var el=document.querySelector('#keys .focused') || document.querySelector('#keys button');
 if(el && el.focus)el.focus();
}
TS.on('panel',function(e){
 if(e && e.open)focusKeyboard();
 else document.body.innerHTML='';
});
function openKeyboard(){
 var draft='',upper=false,saveButton,phoneButton;
 document.body.innerHTML='<div style="max-width:38em;margin:auto;padding:1em;font:1.45vw Arial;color:white"><h2>Ключ MDBList</h2><p>Выбери «Ввод с телефона», вставь ключ через VIDAA и нажми «Сохранить». Или набери ключ пультом.</p><input id="phone" type="text" placeholder="Ключ MDBList" maxlength="100" autocomplete="off" autocapitalize="off" spellcheck="false" autocorrect="off" style="box-sizing:border-box;width:96%;font:inherit;padding:.45em;background:#17233a;color:white;border:2px solid #7990bb;border-radius:.35em;-webkit-text-security:disc"><p id="info"></p><div id="keys"></div><p>RT — доля положительных рецензий критиков. MC — оценка из 100. Ключ хранится на устройстве. Идентификаторы видимых фильмов и сериалов передаются в MDBList.</p></div>';
 var info=document.getElementById('info'),keys=document.getElementById('keys');
 var input=document.getElementById('phone');
 function finish(){
  draft=input.value.trim();hint();
  var target=draft?saveButton:phoneButton;
  TS.panel.focus(target);target.focus();
 }
 input.oninput=function(){draft=input.value;hint();};
 input.onchange=input.oninput;
 input.onkeydown=function(e){
  var k=e.keyCode||e.which;
  if(k===13 || k===40 || e.key==='Enter'||e.key==='ArrowDown'){
   e.preventDefault();finish();
  }
 };
 input.onblur=function(){draft=input.value.trim();hint();};
 function hint(){if(input.value!==draft)input.value=draft;info.textContent=draft?'Введено символов — '+draft.length:(status || (api?'Ключ сохранён. Начни ввод, чтобы заменить.':'Ключ не введён')); }
 function button(text,fn){
  var b=document.createElement('button');b.textContent=text;
  b.style.cssText='font:inherit;color:white;background:#2c3548;border:0;border-radius:.35em;min-width:2.55em;padding:.43em;margin:.12em';
  b.onclick=fn;keys.appendChild(b);return b;
 }
 function save(v){
  revision++;active={};paused=0;status='';api=v;cache={};prune();
  if(v)TS.storage.set('mdb',v);else TS.storage.remove('mdb');
  TS.panel.close();refresh();
 }
 function draw(){
  keys.innerHTML='';
  phoneButton=button('Ввод с телефона',function(){input.focus();});
  saveButton=button('Сохранить',function(){
   draft=input.value.trim();
   if(!draft || /\s/.test(draft)){info.textContent='Введи ключ без пробелов';return;}
   save(draft);
  });
  keys.appendChild(document.createElement('br'));
  var chars='0123456789abcdefghijklmnopqrstuvwxyz-_.';
  if(upper)chars=chars.toUpperCase();
  chars.split('').forEach(function(ch,i){
   if(i && i%10===0)keys.appendChild(document.createElement('br'));
   button(ch,function(){if(draft.length<100)draft+=ch;hint();});
  });
  keys.appendChild(document.createElement('br'));
  button(upper?'abc':'ABC',function(){upper=!upper;draw();});
  button('Стереть',function(){draft=draft.slice(0,-1);hint();});

  button('Удалить ключ',function(){save('');});
  hint();TS.panel.focus(keys.firstChild);focusKeyboard();
 }
 TS.panel.open('MDBList');draw();
}
refresh();
})();
