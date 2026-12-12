(function(){
'use strict';
TS.register({name:'Постеры и критики',version:'1.2',settings:true,description:'Rotten Tomatoes и Metacritic на главной и в карточке. Изменить ключ можно через «Открыть».'});
TS.ui.addStyle([
'#home-rows .home-card:not(.home-cat-tile) .torrent-poster{position:relative;overflow:hidden;border-radius:.72vw!important;box-shadow:0 .25vw .65vw #0007}',
'#home-rows .home-card.focused:not(.home-cat-tile) .torrent-poster{outline:.2vw solid #fff;outline-offset:-.2vw;box-shadow:0 0 0 .14vw #fff}',
'.tpcrit{display:flex;align-items:center;justify-content:center;gap:.32em;font:bold 1.05vw Arial,sans-serif;color:white;pointer-events:none}',
'.torrent-poster .tpcrit{position:absolute;z-index:8;left:0;right:0;bottom:0;padding:16% 0 7%;background:linear-gradient(transparent,rgba(5,9,16,.91));font-size:.87vw}',
'.tpcrit span{display:inline-block;background:#121721;color:white;padding:.26em .4em;border-radius:.36em;white-space:nowrap;line-height:1.15}',
'.tpcrit .tprt b{color:#ff8376}.tpcrit .tpmc b{color:#a7ec88}',
'.tpcrit .tpcredit{color:#bfc7d2;font-size:.8em}'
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
  if(res.status===401)showSetup(true);
  if(res.status===401 || res.status===403)throw Error('Проверь ключ MDBList');
  if(res.status===429)throw Error('Лимит MDBList. Повтори позже');
  if(!res.ok)throw Error('MDBList HTTP '+res.status);
  return res.json().then(function(d){
   if(rev!==revision)return null;
   if(!d || !Array.isArray(d.ratings))throw Error('Проверь ключ и ответ MDBList');
   showSetup(false);status='MDBList подключён';
   return put(k,parse(d.ratings));
  });
 }).catch(function(e){
  if(rev===revision){paused=Date.now()+60000;status=/^(Проверь|Лимит|MDBList)/.test(e.message)?e.message:'Нет связи с MDBList';}
  return null;
 }).then(function(v){if(rev===revision)delete active[k];return v;});
 return active[k];
}
function badges(r,full){
 var html='';
 if(r && r.tomatoes!=null)html+='<span class="tprt"><b>'+(full?'Rotten Tomatoes':'RT')+'</b> '+r.tomatoes+'%</span>';
 if(r && r.metacritic!=null)html+='<span class="tpmc"><b>'+(full?'Metacritic':'MC')+'</b> '+r.metacritic+(full?'/100':'')+'</span>';
 return html?'<span class="tpcrit">'+html+(full?'<span class="tpcredit">MDBList</span>':'')+'</span>':'';
}
var generation=0, last='';
function refresh(){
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
  if(last!==k){last=k;TS.ui.setDetailBlock('');}
  var data=await scores(k);
  if(g===generation && k && id(await TS.app.detail())===k && g===generation)
   TS.ui.setDetailBlock(badges(data,true));
  return;
 }
 last='';TS.ui.setDetailBlock('');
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
    var old=await TS.dom.query('.tpcrit',{root:box.h,text:false});
    var label='tp-'+key.replace('/','-');
    if(old.length && api && cache[key] && Date.now()-cache[key].time<86400000 && old[0].cls.split(' ').indexOf(label)>=0)continue;
    for(var i=0;i<old.length;i++)if(old[i].own)await TS.dom.remove(old[i].h);
    if(!key || g!==generation)continue;
    var html=badges(await scores(key),false);
    if(!html || g!==generation || id(await TS.app.item(c.h))!==key || g!==generation)continue;
    await TS.dom.create(html.replace('class="tpcrit"','class="tpcrit '+label+'"'),{parent:box.h});
   }catch(ignore){}
  }
 }
 await Promise.all([next(),next()]);
}
TS.on('nav',function(e){if(e.screen==='home')refresh();});
TS.on('screen',refresh);TS.on('home',refresh);TS.on('detail',refresh);
// The host handles OK on an extension tile before the settings panel.
var setupVisible=false;
function showSetup(visible){
 if(visible===setupVisible)return;
 setupVisible=visible;
 if(visible)TS.ui.addButton({id:'mdbkey',label:'Ключ MDBList',style:'wide',icon:'key',position:'end'});
 else TS.ui.removeButton('mdbkey');
}
showSetup(!api);
TS.on('button',function(e){if(e && e.id==='mdbkey')openKeyboard();});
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
  TS.panel.close();showSetup(!v);refresh();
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
