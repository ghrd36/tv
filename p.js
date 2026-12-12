(function(){
'use strict';
TS.register({name:'Постеры и критики',version:'1.4',settings:true,description:'Rotten Tomatoes и Metacritic на главной и в карточке. Изменить ключ можно через «Открыть».'});
TS.ui.addStyle([
'#home-rows .home-card:not(.home-cat-tile) .torrent-poster{position:relative;overflow:hidden;border-radius:.72vw!important;box-shadow:0 .25vw .65vw #0007}',
'#home-rows .home-card.focused:not(.home-cat-tile) .torrent-poster{outline:.2vw solid #fff;outline-offset:-.2vw;box-shadow:0 0 0 .14vw #fff}',
'.ext-detail-block .tpcrit,.ext-detail-btn[data-ext-button="mdbkey"],#detail-cinema-ratings .tpinline.tpscore,.torrent-poster .tpcrit{display:none!important}',
'.tp14score img.tp14icon[alt="RT"]{width:2.43em!important;height:1.08em!important;border-radius:.2em!important}',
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
 list.forEach(function(k,i){if(i>=480 || Date.now()-cache[k].time>=86400000) delete cache[k];});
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
function scores(k){
 if(!k || !api)return Promise.resolve(null);
 if(cache[k] && Date.now()-cache[k].time<86400000)return Promise.resolve(cache[k].data);
 if(active[k])return active[k];
 if(Date.now()<paused)return Promise.resolve(null);
 var rev=revision;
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
 }).then(function(v){if(rev===revision)delete active[k];return v;});
 return active[k];
}
var rtIcon='data:image/png;base64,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';
function badges(r,full,key){
 if(!r)return '';
 var html='';
 function score(label,alt,path,value){
  var cls=full?'detail-cinema-rating tp14inline tp-'+key.replace('/','-')+' ':'';
  return '<span class="'+cls+'tp14score" title="'+label+'"><img class="tp14icon" alt="'+alt+'" src="'+path+'">'+value+'</span>';
 }
 if(r.tomatoes!=null)html+=score('Rotten Tomatoes','RT',rtIcon,r.tomatoes+'%');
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
  var count=r?Number(r.tomatoes!=null)+Number(r.metacritic!=null):0;
  if(prev.length!==count || prev.some(function(x){return x.cls.split(' ').indexOf('tp-'+k.replace('/','-'))<0;})){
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
 clearTimeout(repair);
 var g=++generation;
 clearTimeout(timer);
 timer=setTimeout(function(){scan(g).catch(function(){});},350);
}
async function scan(g){
 var screen=await TS.app.screen();
 if(g!==generation)return;
 if(screen==='detail'){
  var k=id(await TS.app.detail());
  if(g!==generation)return;
  var data=await scores(k);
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
 async function next(){
  while(g===generation && cards.length){
   var c=cards.shift();
   try{
    var key=id(await TS.app.item(c.h));
    var box=(await TS.dom.query('.torrent-poster',{root:c.h,limit:1,text:false}))[0];
    if(!box || g!==generation)continue;
    var old=await TS.dom.query('.tp14strip',{root:box.h,text:false});
    var label='tp-'+key.replace('/','-');
    if(old.length && api && cache[key] && Date.now()-cache[key].time<86400000 && old[0].cls.split(' ').indexOf(label)>=0)continue;
    for(var i=0;i<old.length;i++)if(old[i].own)await TS.dom.remove(old[i].h);
    if(!key || g!==generation)continue;
    var html=badges(await scores(key),false);
    if(!html || g!==generation || id(await TS.app.item(c.h))!==key || g!==generation)continue;
    await TS.dom.create(html.replace('class="tp14strip"','class="tp14strip '+label+'"'),{parent:box.h});
   }catch(ignore){}
  }
 }
 await Promise.all([next(),next()]);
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
