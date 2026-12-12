(function(){
'use strict';
TS.register({name:'Каталог 18+',version:'1.2',settings:true,description:'Справочник фильмов для взрослых. Верхнее меню → 18+ или боковое меню → Разделы → 18+. Поиск по названиям. Источник метаданных — Wikidata.'});
// Wikidata, CC0. Compact offline starter set, no artwork or media URLs.
var base=[
['Q133865067','Rest in Pieces',2024,'Harry Sparks'],
['Q130301615','The 66th Day',2024,'Michael Vegas, Siouxsie Q'],
['Q125591405','Influence: Vanna Bardot',2023,'Derek Dozer'],
['Q142022590','Deranged',2022,'Seth Gamble'],
['Q117591453','Under The Veil',2021,'Ricky Greenwood'],
['Q137823718','The Weight of Infidelity',2019,'Bree Mills, Craven Moorehead'],
['Q138296835','Forked',2017,'Kay Brandt'],
['Q60052937','An Inconvenient Mistress',2017,'Brad Armstrong'],
['Q16989033','Down on Abby',2014,'Gazzman'],
['Q1738630','Operation: Desert Stormy',2007,'Stormy Daniels'],
['Q141993295','House of Sin',2006,'Big Bad Onxxx'],
['Q142417220','Out Numbered 3',2005,'Erik Everhard']
];
var fav=TS.storage.get('saved',{}),catalog={},items=[],live=false,group=0,page=0,term='',genre='',notice='',busy=false,view='';
function merge(rows){
 rows.forEach(function(a){if(a && /^Q\d+$/.test(a[0]) && a[1] && a[2]>=1970 && a[2]<=new Date().getFullYear()){
 var old=catalog[a[0]];
 if(old){if(!old[3])old[3]=a[3];if(!old[4])old[4]=a[4];if(!old[5])old[5]=a[5];}
 else catalog[a[0]]=a;
 }});
 items=Object.keys(catalog).map(function(k){return catalog[k];}).sort(function(a,b){return b[2]-a[2]||a[1].localeCompare(b[1]);});
}
merge(base);merge(TS.storage.get('index',[]));merge(Object.keys(fav).map(function(k){return fav[k];}));
function norm(s){return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9\u00c0-\u024f]+/gi,' ').trim();}
var filters=['Все','2020+','2010–19','До 2010','Пародии','★ Избранное'];
function matches(a){
 var f=[true,a[2]>=2020,a[2]>=2010 && a[2]<2020,a[2]<2010,/parody|spoof|парод/i.test(a[1]+' '+(a[5]||'')),!!fav[a[0]]];
 return (!genre||a[5]===genre) && f[group] && norm(a.slice(1).join(' ')).indexOf(norm(term))>=0;
}
function query(){
 return 'SELECT DISTINCT ?f ?title ?year ?ru ?genre WHERE { VALUES ?kind { wd:Q185529 wd:Q22893848 } ?f wdt:P136 ?kind ; wdt:P31 wd:Q11424 ; wdt:P345 ?imdb ; wdt:P577 ?date ; rdfs:label ?title . FILTER(LANG(?title)="en") BIND(YEAR(?date) AS ?year) FILTER(?year>=1970 && ?year<=YEAR(NOW())) OPTIONAL { ?f rdfs:label ?ru . FILTER(LANG(?ru)="ru") } OPTIONAL { ?f wdt:P136 ?other . FILTER(?other NOT IN (wd:Q185529, wd:Q22893848)) ?other rdfs:label ?genre . FILTER(LANG(?genre)="en") } } ORDER BY DESC(?year) ?f LIMIT 1800';
}
function parse(d){
 return d.results.bindings.map(function(b){
 function val(k){return String((b[k]||{}).value||'').slice(0,160);}
 return [val('f').split('/').pop(),val('title'),Number(val('year')),'',val('ru'),val('genre')];
 });
}
function refresh(){
 if(busy)return;
 busy=true;notice='Обновление каталога…';message();
 TS.fetch('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(query()),{headers:{Accept:'application/sparql-results+json'}}).then(function(r){
 if(!r.ok)throw Error('HTTP '+r.status);return r.json();
 }).then(function(data){
 var rows=parse(data);if(!rows.length)throw Error('Нет записей');
 merge(rows);TS.storage.set('index',items.slice(0,1000));TS.storage.set('sync',Date.now());
 notice='Загружено фильмов — '+items.length;busy=false;
 if(live && view==='list')list();
 }).catch(function(){busy=false;notice='Wikidata недоступна. Сохранено фильмов — '+items.length;message();});
}
function el(p,t,c,v){
 var e=document.createElement(t);e.className=c||'';if(v!=null)e.textContent=v;p.appendChild(e);return e;
}
function btn(p,v,fn,c){var b=el(p,'button',c,v);b.onclick=fn;return b;}
function focus(e){TS.panel.focus(e);if(e.focus)e.focus();}
function message(){var m=document.getElementById('c-note');if(m)m.textContent=notice;}
function layout(name){
 view=name;document.body.innerHTML='';
 var root=el(document.body,'main','shelf');
 el(root,'style','', '.shelf{font:1.28vw/1.35 Inter,Arial,sans-serif;max-width:89vw;margin:auto;color:white}.shelf header,.bar{display:flex;align-items:center;gap:.45em;margin:.55em 0;flex-wrap:wrap}.shelf header{justify-content:space-between;color:#abc0d7;font-size:.94em}.shelf h2{margin:.4em 0;font-size:1.95em}.shelf button{padding:.52em .87em;margin:0;font:inherit;border-radius:.56em;color:#ecf2ff;background:#ffffff16}.shelf .on{background:#d6e7ff;color:#152239}.shelf .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:.7em;margin:.8em 0}.shelf .card{text-align:left;height:6.7em;background:linear-gradient(125deg,#243851,#19273b);border:1px solid #ffffff20}.shelf .card strong{display:-webkit-box;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:1.07em}.shelf small{display:block;color:#abc6e1;margin-bottom:.3em}.shelf .focused small{color:white}.shelf input{width:85%;background:#102037;color:white;font:inherit;border:2px solid #809bbb;border-radius:.55em;padding:.6em}.shelf p{color:#cbdded}.shelf button.focused{background:#d45a19!important}');
 var top=el(root,'header');el(top,'span','','18+   /   КАТАЛОГ ФИЛЬМОВ');el(top,'span','','Wikidata   ·   Сведения о фильмах');
 return root;
}
function list(selected){
 var root=layout('list'),bar=el(root,'div','bar'),first;
 filters.forEach(function(f,i){var b=btn(bar,f,function(){genre='';group=i;page=0;list();},i===group?'on':'');if(i===group)first=b;});
 btn(bar,genre||'Жанры',genres);btn(bar,'Поиск',search);btn(bar,'Обновить',refresh);
 var rows=items.filter(matches),pages=Math.max(1,Math.ceil(rows.length/12));page=Math.min(page,pages-1);
 var summary=el(root,'header');el(summary,'span','',(term?'«'+term+'»  ·  ':'')+'Найдено '+rows.length);el(summary,'span','',notice).id='c-note';
 if(term)btn(summary,'Сбросить поиск',function(){term='';page=0;list();});
 var box=el(root,'div','cards');
 rows.slice(page*12,page*12+12).forEach(function(a){
 var b=btn(box,'',function(){detail(a);},'card');
 el(b,'small','',a[2]+(fav[a[0]]?'  ★':'')+(a[5]?'   ·   '+a[5].slice(0,19):''));el(b,'strong','',a[4]||a[1]);if(a[0]===selected)first=b;
 });
 if(!rows.length)el(root,'p','',group===5?'Добавьте фильм в избранное из его карточки.':'Нет совпадений. Выберите «Все» или измените запрос.');
 var foot=el(root,'div','bar');
 if(page>0)btn(foot,'‹ Назад',function(){page--;list();});
 el(foot,'span','',(page+1)+' / '+pages);
 if(page+1<pages)btn(foot,'Далее ›',function(){page++;list();});
 btn(foot,'Закрыть',function(){TS.panel.close();});focus(first);
}
function genres(){
 var root=layout('genres'),genresMap=Object.create(null);
 items.forEach(function(a){if(a[5])genresMap[a[5]]=(genresMap[a[5]]||0)+1;});
 var sorted=Object.keys(genresMap).sort(function(a,b){return genresMap[b]-genresMap[a];});
 el(root,'h2','','Дополнительные жанры');
 var bar=el(root,'div','bar'),back=btn(bar,'‹ Каталог',function(){list();});
 if(!sorted.length)el(root,'p','','У стартовых карточек нет дополнительных жанров. Обновите каталог через Wikidata.');
 sorted.slice(0,40).forEach(function(tag){btn(bar,tag+' · '+genresMap[tag],function(){term='';genre=tag;page=group=0;list();});});
 focus(back);
}
function search(){
 var root=layout('search');el(root,'h2','','Поиск по каталогу');
 var field=el(root,'input');field.placeholder='Название, год, жанр или режиссёр';field.maxLength=80;field.value=term;
 function apply(){genre='';term=field.value.trim().slice(0,80);group=page=0;list();}
 field.onkeydown=function(e){if(e.keyCode===13||e.key==='Enter'){e.preventDefault();apply();}else if(e.keyCode===40){e.preventDefault();focus(find);}};
 var bar=el(root,'div','bar'),find=btn(bar,'Найти',apply,'on');
 btn(bar,'Ввод с телефона',function(){field.focus();});btn(bar,'Стереть',function(){field.value=field.value.slice(0,-1);});
 btn(bar,'Пробел',function(){field.value+=' ';});btn(bar,'Очистить',function(){field.value='';});btn(bar,'Отмена',function(){list();});
 var abc=el(root,'div','bar');abc.style.maxWidth='44em';
 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').forEach(function(c){var b=btn(abc,c,function(){if(field.value.length<80)field.value+=c;});b.style.width='3.9em';});
 focus(find);
}
function detail(a){
 var root=layout('film');el(root,'h2','',a[4]||a[1]);if(a[4]&&a[4]!==a[1])el(root,'p','',a[1]);
 el(root,'p','',[a[2],a[3],a[5]].filter(Boolean).join('   ·   '));
 el(root,'p','','Это карточка из Wikidata. Для поиска раздач откройте «Фильтры», смените «Глобальный поиск» на «Торренты» и введите название вручную. Наличие раздачи не гарантировано.');
 var bar=el(root,'div','bar'),back=btn(bar,'‹ Каталог',function(){list(a[0]);});
 btn(bar,fav[a[0]]?'★ Убрать':'☆ В избранное',function(){if(fav[a[0]])delete fav[a[0]];else fav[a[0]]=a;TS.storage.set('saved',fav);detail(a);});
 btn(bar,'Мои торренты',function(){go('#tab-torrents',a).catch(function(){});});
 btn(bar,'Открыть поиск TorrStream',function(){go('#tab-search',a).catch(function(){});});
 el(root,'p','',notice).id='c-note';focus(back);
}
async function go(sel,a){
 var h=(await TS.dom.query(sel,{limit:1}))[0];
 if(!h){notice='Откройте каталог из верхнего меню «Мои торренты».';message();return;}
 TS.panel.close();await TS.dom.click(h.h);
 if(sel==='#tab-search'){await showTitle(a);return;}
 if(!a)return;
 for(var i=0;i<5;i++){
  await new Promise(function(done){setTimeout(done,400);});
  if(live || await TS.app.screen()!=='torrents')return;
  var cards=await TS.dom.query('#torrents-grid .torrent-card',{limit:500});
  var found=cards.filter(function(c){return c.visible && [a[1],a[4]].some(function(t){return t && (' '+norm(c.text)+' ').indexOf(' '+norm(t)+' ')>=0;});});
  if(found.length){await TS.dom.focus(found[0].h);return;}
 }
}
var hint=0,hintTimer;
function clearHint(){
 if(hint){TS.dom.remove(hint).catch(function(){});hint=0;}
 clearTimeout(hintTimer);
}
async function showTitle(a){
 clearHint();
 var head=(await TS.dom.query('#search-overlay .search-screen-toolbar',{limit:1}))[0];
 if(!head || await TS.app.screen()!=='search')return;
 var title=a[1].replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 var item=await TS.dom.create('<div style="font-size:1.12vw;padding:.32em 1em;color:white;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none">Фильтры → Торренты · Введите вручную: <b>'+title+'</b></div>',{parent:head.h,where:'after'});
 hint=item.h;
 if(await TS.app.screen()!=='search')clearHint();else hintTimer=setTimeout(clearHint,60000);
}
function open(){
 release();
 if(live)return;
 live=true;genre=term='';page=group=0;
 TS.panel.open('18+');list();
 if(!TS.storage.get('sync',0)||Date.now()-TS.storage.get('sync',0)>86400000)refresh();
}
TS.on('settings',open);
TS.on('panel',function(e){
 if(!e.open){live=false;term='';document.body.innerHTML='';}
 else {var f=document.querySelector('.focused');if(f)focus(f);}
});
// The sidebar reads .home-nav-btn labels each time it opens.
var attaching=false;
async function attach(){
 if(attaching)return;
 attaching=true;
 try{
  if((await TS.dom.query('#ext-c18',{limit:1})).length)return;
  var anchor=(await TS.dom.query('#home-topbar #tab-torrents',{limit:1}))[0];
  if(!anchor)return;
  await TS.dom.create('<button id="ext-c18" class="home-nav-btn" title="Каталог 18+"><span class="home-nav-text">18+</span></button>',{parent:anchor.h,where:'after'});
 }catch(ignore){}finally{attaching=false;}
}
TS.dom.on('#ext-c18','click',open);
// Home uses a fixed list. Interpose one focus stop when crossing our entry.
var held=false,seq=0;
function release(){
 seq++;
 if(held){held=false;TS.keys.capture(false);}
}
async function stopAtButton(e){
 var ticket=++seq, el=(await TS.dom.query('#ext-c18',{limit:1}))[0];
 if(!el||!el.visible||live||ticket!==seq)return;
 var f=await TS.dom.focused();
 if(!f||f.id!==e.focused.id||live||ticket!==seq)return;
 await TS.dom.focus(el.h);
 if(live||ticket!==seq)return;
 held=true;
 TS.keys.capture(true,{keys:['left','right','enter','down']});
}
TS.on('nav',function(e){
 if(live)return;
 var id=e.focused && e.focused.id;
 if(e.key==='enter' && id==='ext-c18'){open();return;}
 if(held && id!=='ext-c18')release();
 if(e.screen==='home' && e.moved && ((e.key==='right'&&id==='tab-donate')||(e.key==='left'&&id==='tab-torrents')))
  stopAtButton(e).catch(release);
});
TS.on('key',function(dir){
 if(!held || live)return false;
 release();
 if(dir==='enter'){open();return true;}
 var selector=dir==='right'?'#tab-donate':'#tab-torrents';
 if(dir==='down')selector='#home-rows .catalog-row:not(.home-row-hidden) .home-card';
 TS.dom.query(selector,{limit:1}).then(function(b){if(b.length)return TS.dom.focus(b[0].h);}).catch(function(){});
 return true;
});
TS.on('screen',function(name){release();if(name!=='search')clearHint();attach();});
TS.on('home',attach);
attach();
setTimeout(attach,1200);
})();
