/* Рейтинги • TorrStream / TS v2. Self-contained TV extension.
 * No accounts are built in. Local data stays in TS.storage for this install.
 * Home cards: native data first, optional PoiskKino batches and MDBList.
 *
 * Установка: Настройки → Расширения → Добавить. Отключите «Постеры и
 * критики» 1.x. «Боковое меню главной» можно оставить включенным.
 * Настройки → Расширения → Рейтинги → Открыть.
 * Личные ключи: https://poiskkino.dev/ и https://mdblist.com/preferences/#api
 * Работа без ключей: на главной показываются доступные оценки TMDB и
 * запомненные после открытия карточек КП и IMDb. RT и MC требуют MDBList.
 * Ключи никогда не вставляйте в текст расширения.
 */
(function () {
'use strict';
TS.register({name:'Рейтинги', version:'2.0', settings:true,
 description:'КП и IMDb из открытых карточек. Для загрузки заранее — ключ ПоискКино. Для RT и Metacritic — MDBList. Откройте настройки для выбора значков.'});

var DAY=86400000, db=TS.storage.get('ratings',{}), saveTimer;
var cfg=TS.storage.get('view',{kp:true, imdb:true, rt:true, mc:true, tm:true, size:1, layout:0, mode:0});
var tokens={pk:TS.storage.get('pk',''), md:TS.storage.get('md','')};
var states={}, serial=0, generation=0, timer, repair, live=null, panel=false;
var providers=['pk','md'];
function reset(p){
 states[p]={busy:0, queue:[], active:{}, until:0, status:tokens[p]?'Ключ сохранён':'Нет ключа', fail:0};
}
providers.forEach(reset);
function noop(){}
function key(m){
 return m && /^[1-9]\d{0,9}$/.test(String(m.tmdbId)) && /^(tv|movie)$/.test(m.type) ? m.type+'_'+m.tmdbId : '';
}
function val(v,max){
 if(v==null || !/^\d{1,3}([.,]\d+)?$/.test(String(v)))return null;
 var n=Number(String(v).replace(',','.'));
 if(n>max || (max===10 && !n))return null;
 return max===10 ? n.toFixed(1) : Math.round(n);
}
function fresh(r,age){return !!r && r.t<=Date.now()+60000 && Date.now()-r.t<age;}
function flush(){
 clearTimeout(saveTimer);
 var age={};
 Object.keys(db).forEach(function(k){
  var a=db[k],t=0;
  ['tv','md','pk'].forEach(function(p){
   if(!fresh(a[p],7*DAY))delete a[p];else t=Math.max(t,a[p].t);
  });
  if(!t)delete db[k];else age[k]=t;
 });
 Object.keys(age).sort(function(a,b){return age[b]-age[a];}).slice(1500).forEach(function(k){delete db[k];});
 TS.storage.set('ratings',db);
}
function put(k,p,o){
 o.t=Date.now();
 (db[k]||(db[k]={}))[p]=o;
 clearTimeout(saveTimer);saveTimer=setTimeout(flush,450);
}
flush();
function get(k,vote){
 var a=db[k]||{},tv=fresh(a.tv,7*DAY)?a.tv:{};
 var pk=tokens.pk && fresh(a.pk,7*DAY)?a.pk:{}, md=tokens.md && fresh(a.md,7*DAY)?a.md:{};
 var first=pk.t>(tv.t||0)?pk:tv, second=first===tv?pk:tv;
 return {kp:first.kp||second.kp,imdb:first.imdb||second.imdb||md.imdb,rt:md.rt,mc:md.mc,tm:val(vote,10)};
}
function readMDB(d,k){
 if(!d || !Array.isArray(d.ratings))throw Error('format');
 if(d.ids && d.ids.tmdb!=null && String(d.ids.tmdb)!==k.split('_')[1])throw Error('format');
 var o={};
 d.ratings.forEach(function(r){
  if(!r)return;
  if(r.source==='tomatoes')o.rt=val(r.value,100);
  if(r.source==='metacritic')o.mc=val(r.value,100);
  if(r.source==='imdb')o.imdb=val(r.value,10);
 });
 put(k,'md',o);
}
function readPK(d,group){
 if(!d || !Array.isArray(d.docs))throw Error('format');
 var found={}, duplicates={};
 d.docs.forEach(function(x){
  if(!x || !x.externalId || !x.rating || typeof x.isSeries!=='boolean')return;
  var k=key({type:x.isSeries?'tv':'movie',tmdbId:x.externalId.tmdb});
  if(group.indexOf(k)<0)return;
  if(found[k])duplicates[k]=true;
  found[k]={kp:val(x.rating.kp,10),imdb:val(x.rating.imdb,10)};
 });
 if(d.docs.length && !Object.keys(found).length && !d.docs.some(function(x){
  return x && x.externalId && typeof x.isSeries==='boolean' && group.some(function(k){return k.split('_')[1]===String(x.externalId.tmdb);});
 }))throw Error('match');
 group.forEach(function(k){if(!duplicates[k] && found[k])put(k,'pk',found[k]);else put(k,'pk',{});});
}
function request(p,group){
 var k=group[0],url,opts={};
 if(p==='pk'){
  var nums=[];
  group.forEach(function(s){var n=s.split('_')[1];if(nums.indexOf(n)===-1)nums.push(n);});
  url='https://api.poiskkino.dev/v1.5/movie?limit=50&selectFields=externalId&selectFields=isSeries&selectFields=rating&externalId.tmdb='+nums.join('&externalId.tmdb=');
  opts.headers={'X-API-KEY':tokens.pk};
 }else{
  url='https://api.mdblist.com/tmdb/'+k.replace('tv_','show/').replace('movie_','movie/')+'?apikey='+encodeURIComponent(tokens.md);
 }
 return TS.fetch(url,opts).then(function(res){
  if(p==='md' && res.status===404)return {ratings:[]};
  if(!res.ok)throw Error(String(res.status));
  return res.json();
 });
}
function needed(p,k){
 if(!tokens[p] || !k)return false;
 var a=db[k]||{}, old=a[p];
 if(fresh(old,old && (old.kp||old.imdb||old.rt!=null||old.mc!=null)?2*DAY:6*3600000))return false;
 var wantIMDb=cfg.imdb && !(fresh(a.tv,2*DAY) && a.tv.imdb) &&
  !(fresh(a.md,2*DAY) && a.md.imdb) && !(fresh(a.pk,2*DAY) && a.pk.imdb);
 // Prefer the batch endpoint for IMDb alone. If critics are enabled the
 // same score comes for free with the MDBList response.
 var critics=tokens.md && (cfg.rt || cfg.mc);
 if(p==='pk')return !!((cfg.kp && !(fresh(a.tv,2*DAY)&&a.tv.kp)) ||
    (wantIMDb && (!critics || states.md.until>Date.now())));
 return !!(critics || (wantIMDb && (!tokens.pk || states.pk.until>Date.now())));
}
function pump(p){
 var st=states[p],limit=p==='pk'?1:2;
 if(panel || !live || Date.now()<st.until || st.busy>=limit || !st.queue.length)return;
 var group=st.queue.splice(0,p==='pk'?16:1);
 group.forEach(function(k){st.active[k]=true;});
 st.busy++;
 request(p,group).then(function(d){
  if(states[p]!==st)return;
  if(p==='pk')readPK(d,group);else readMDB(d,group[0]);
  if(!st.until){st.status='На связи';st.fail=0;}
 }).catch(function(err){
  if(states[p]!==st)return;
  var code=err.message,delay=30000;
  st.fail++;
  if(code==='401'||code==='403'){st.status='Проверьте ключ';delay=3600000;}
  else if(code==='429'){st.status='Лимит запросов';delay=3600000;}
  else if(code==='match'){st.status='Нет совпадений';delay=60000;}
  else if(code==='format'||err.name==='SyntaxError'){st.status='Неизвестный ответ';delay=120000;}
  else {st.status=/^\d{3}$/.test(code)?'Ошибка '+code:'Нет связи';delay=Math.min(300000,delay*st.fail);}
  st.until=Date.now()+delay;st.queue=[];
 }).then(function(){
  if(states[p]!==st)return;
  st.busy--;group.forEach(function(k){delete st.active[k];});
  if(live && !panel)live.redraw(group);
  showStatus();pump(p);
 });
 pump(p);
}
function queue(keys){
 providers.forEach(function(p){
  var st=states[p];
  if(Date.now()>=st.until)st.until=0;
  st.queue=keys.filter(function(k,i){return k && keys.indexOf(k)===i && !st.active[k] && needed(p,k);});
  pump(p);
 });
}

// Small local canvas glyphs. No third-party image requests while scrolling.
function glyph(kind){
 try{
  var c=document.createElement('canvas');c.width=c.height=72;
  var x=c.getContext('2d');x.scale(3,3);
  function circle(a,b,r,color){x.fillStyle=color;x.beginPath();x.arc(a,b,r,0,Math.PI*2);x.fill();}
  if(kind==='fresh'){
   x.fillStyle='#ff3835';x.beginPath();x.moveTo(12,5);
   x.bezierCurveTo(28,0,26,25,12,23);x.bezierCurveTo(-2,25,-4,0,12,5);x.fill();
   x.fillStyle='#80df48';x.beginPath();
   [[12,4],[14,0],[16,1],[14,4],[21,3],[16,6],[19,9],[13,7],[10,11],[10,7],[4,9],[8,6],[4,2]].forEach(function(a){x.lineTo(a[0],a[1]);});x.fill();
   x.strokeStyle='#ffb7a4';x.lineWidth=1.6;x.lineCap='round';x.beginPath();x.moveTo(5,11);x.quadraticCurveTo(3.8,14,6,16);x.stroke();
  }else if(kind==='splat'){
   var green='#38df71';circle(12,12,6,green);
   x.translate(12,12);x.fillStyle=green;
   for(var i=0;i<7;i++){x.rotate(Math.PI*2/7);var h=i%2?7.4:9.5;circle(0,h,2.1,green);
    x.beginPath();x.moveTo(-3,3);x.lineTo(-1.6,h);x.lineTo(1.6,h);x.lineTo(3,3);x.fill();}
   circle(-9,-5,1.3,green);circle(7,-8,1,green);
  }else{
   circle(12,12,11.8,'#ffce42');circle(12,12,10,'#16191d');
   x.translate(12,12);x.rotate(-.74);x.fillStyle='white';x.textAlign='center';x.font='bold 17px Arial,sans-serif';x.fillText('m',0,4.4,15);
  }
  return c.toDataURL('image/png');
 }catch(e){return '';}
}
var icons={fresh:glyph('fresh'),splat:glyph('splat'),mc:glyph('mc')};
var shared=[
 '.r2layer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:7;color:white;font:inherit;line-height:1;font-weight:700;text-align:left}',
 '.r2layer .r2chip,.r2layer .r2pair{position:absolute;display:flex;align-items:center;background:rgba(9,12,20,.86);color:#fff;padding:.25em .38em;border-radius:.42em;white-space:nowrap;box-shadow:0 1px 5px rgba(0,0,0,.21)}',
 '.r2layer .r2chip{top:5%}.r2layer .r2left{left:3%}.r2layer .r2right{right:3%}',
 '.r2layer .r2chip b{font:inherit;font-weight:800;font-size:.73em;padding:.2em .29em;line-height:1;border-radius:.23em;margin-right:.42em;text-shadow:none}',
 '.r2kp b{color:#fff;background:#f55a16}.r2imdb b{color:#141519;background:#f6c91e}.r2tm b{color:#06283b;background:#57d3ef}',
 '.r2layer .r2pair{left:50%;bottom:7%;transform:translateX(-50%);padding:.26em .5em}',
 '.r2layer .r2pair.r2corner{left:3%;transform:none}',
 '.r2pair .r2num{display:inline-flex;align-items:center}',
 '.r2pair .r2num+.r2num{border-left:1px solid rgba(255,255,255,.28);margin-left:.5em;padding-left:.5em}',
 'img.r2icon.r2mark{display:inline-block!important;position:static!important;object-fit:contain!important;width:1.16em!important;height:1.16em!important;max-width:none!important;margin:0 .31em 0 0!important;transform:none!important;opacity:1!important;flex:none}',
 '.r2num small{margin-left:.06em;font-size:.77em}'
].join('');
TS.ui.addStyle(shared+[
 '#home-rows .home-card:not(.home-cat-tile) .torrent-poster{position:relative;overflow:hidden;border-radius:.64vw}',
 '#home-rows .home-card .torrent-poster .r2layer~.ext-rate{display:none!important}',
 '#home-rows .home-card .home-card-progress{z-index:8}',
 '#detail-view.catalog-detail-mode.detail-cinema .detail-cinema-head #detail-cinema-ratings{flex-wrap:wrap;align-items:center}',
 '#detail-view.catalog-detail-mode.detail-cinema .detail-cinema-head #detail-cinema-ratings .detail-cinema-rating{white-space:nowrap;margin-right:.63em}',
 '#detail-cinema-ratings .r2extra{pointer-events:none;display:inline-flex;align-items:center;color:#fff;font-family:inherit;font-weight:700}',
 '#detail-cinema-ratings .r2extra small{font-size:.77em}'
].join(''));
function piece(source,v,full){
 var label={kp:'КП',imdb:'IMDb',rt:'RT',mc:'MC',tm:'TMDB'}[source];
 var title={kp:'Кинопоиск',imdb:'IMDb',rt:'Rotten Tomatoes',mc:'Metacritic',tm:'TMDB'}[source];
 var pic=source==='rt'?(v>=60?'fresh':'splat'):source==='mc'?'mc':'';
 var head=pic && icons[pic]?'<img class="r2icon r2mark" src="'+icons[pic]+'" alt="'+label+'">':'<b>'+label+'</b>';
 return '<span title="'+title+'" class="r2'+source+' '+(full?'detail-cinema-rating r2extra ':pic?'r2num ':'r2chip ')+
  (full||pic?'':(source==='imdb')!==(cfg.layout===1)?'r2left':'r2right')+'">'+head+v+(source==='rt'?'<small>%</small>':'')+'</span>';
}
function compose(v,full,skip){
 var out='',bottom='';skip=skip||{};
 if(cfg.imdb && v.imdb && !skip.imdb)out+=piece('imdb',v.imdb,full);
 if(cfg.kp && v.kp && !skip.kp)out+=piece('kp',v.kp,full);
 else if(!full && cfg.tm && v.tm)out+=piece('tm',v.tm,false);
 if(cfg.rt && v.rt!=null)bottom+=piece('rt',v.rt,full);
 if(cfg.mc && v.mc!=null)bottom+=piece('mc',v.mc,full);
 if(full || !bottom)return out+bottom;
 return out+'<span class="r2pair'+(cfg.layout===2?' r2corner':'')+'">'+bottom+'</span>';
}

// Paint cached scores right away. Re-check the app's item before modifying
// a poster. A new navigation discards queued work, never a finished cache hit.
function syncPoster(c,g){
 if(g!==generation)return;
 c.serial=(c.serial||Promise.resolve()).then(function(){
  if(g!==generation)return;
  var v=get(c.k,c.vote),size=Math.round(c.width*[.048,.057,.066][cfg.size]*10)/10;
  var sig=[c.k,size,cfg.layout,serial,v.kp,v.imdb,v.rt,v.mc,v.tm].join('-');
  return Promise.all([TS.dom.query('.r2layer',{root:c.box,text:false}),TS.app.item(c.h)]).then(function(pair){
   var old=pair[0].filter(function(x){return x.own;});
   if(g!==generation || key(pair[1])!==c.k)return;
   if(old.length===1 && old[0].attrs['data-tag']===sig)return;
   var html=compose(v,false);
   var props={html:html,attrs:{'data-tag':sig},style:{'font-size':size+'px'}};
   if(old.length)return Promise.all([TS.dom.update(old[0].h,props)].concat(old.slice(1).map(function(x){return TS.dom.remove(x.h);})));
   return TS.dom.create('<span class="r2layer" style="font-size:'+size+'px" data-tag="'+sig+'">'+html+'</span>',{parent:c.box,where:'prepend'});
  });
 }).catch(noop);
}
function visitHome(g,settled){
 var list='#home-rows .catalog-row:not(.home-row-hidden) .home-card.catalog-row-card:not(.home-cat-tile)';
 return Promise.all([TS.dom.query('body',{limit:1,rect:true,text:false}),TS.dom.query(list,{limit:500,rect:true,text:false})]).then(function(r){
  if(g!==generation || !r[0].length)return;
  var view=r[0][0].rect;
  var cards=r[1].filter(function(c){
   var b=c.rect;
   return c.visible && b && b.w>0 && b.h>0 && b.x+b.w>0 && b.x<view.w && b.y+b.h>0 && b.y<view.h;
  }).sort(function(a,b){return Number(b.focused)-Number(a.focused);}).slice(0,20);
  return Promise.all(cards.map(function(c){
   return Promise.all([TS.app.item(c.h),TS.dom.query('.torrent-poster',{root:c.h,limit:1,rect:true,text:false})]).then(function(pair){
    var box=pair[1][0],m=pair[0],k=key(m);
    if(!box || !box.rect || !box.rect.w || !k || g!==generation)return null;
    var row={box:box.h,h:c.h,k:k,vote:m.vote,width:Math.min(box.rect.w,c.rect.w),focused:c.focused};
    syncPoster(row,g);
    return row;
   }).catch(noop);
  })).then(function(rows){
   if(g!==generation)return;
   rows=rows.filter(Boolean);
   live={redraw:function(ids){rows.forEach(function(c){if(ids.indexOf(c.k)>=0)syncPoster(c,g);});}};
   if(settled){
    queue(rows.filter(function(c){return cfg.mode===0 || (cfg.mode===1 && c.focused);}).map(function(c){return c.k;}));
   }else{
    // Wait until the horizontal animation has settled before spending quota.
    repair=setTimeout(function(){if(g===generation)visitHome(g,true).catch(noop);},rows.length?250:500);
   }
  });
 });
}
function readNative(nodes){
 var r={};
 nodes.forEach(function(el){
  if(el.own || !el.visible)return;
  var m=/^(КП|IMDb)\s*(\d{1,2}(?:[.,]\d+)?)$/i.exec(el.text);
  if(!m)return;
  var value=val(m[2],10);
  if(value)r[m[1].toLowerCase()==='imdb'?'imdb':'kp']=value;
 });
 return r;
}
function visitDetail(g){
 return TS.app.detail().then(function(m){
  var k=key(m);if(!k || g!==generation)return;
  var pending=Promise.resolve(),step=0;
  function refreshRow(){
   pending=pending.then(function(){
    if(g!==generation)return;
    var selector='#detail-cinema-score[data-key="'+k+'"] #detail-cinema-ratings';
    return TS.dom.query(selector,{limit:1,text:false}).then(function(rows){
     if(!rows.length || !rows[0].visible || g!==generation)return;
     var row=rows[0].h;
     return Promise.all([TS.dom.query('.is-kp,.is-imdb,.r2extra',{root:row}),TS.app.detail()]).then(function(pair){
      if(g!==generation || key(pair[1])!==k)return;
      var native=readNative(pair[0]),prior=(db[k]||{}).tv;
      if(native.imdb || native.kp){
       if(!fresh(prior,3600000) || (native.kp && native.kp!==prior.kp) || (native.imdb && native.imdb!==prior.imdb)){
        put(k,'tv',native);
       }
      }
      var v=get(k),html=compose(v,true,native);
      var tag=[k,serial,v.kp,v.imdb,v.rt,v.mc,native.kp,native.imdb].join('-');
      var old=pair[0].filter(function(n){return n.own;});
      var n=(html.match(/r2extra/g)||[]).length;
      if(n===old.length && old.every(function(x){return x.attrs['data-tag']===tag;}))return;
      return Promise.all(old.map(function(x){return TS.dom.remove(x.h);})).then(function(){
       if(!html || g!==generation)return;
       // Use the keyed selector, not a row handle that could be reused for another title.
       return TS.dom.create(html.replace(/<span title=/g,'<span data-tag="'+tag+'" title='),{parent:selector});
      });
     });
    });
   }).catch(noop);
   return pending;
  }
  function tick(){
   if(g!==generation)return;
   refreshRow().then(function(){
    if(g!==generation)return;
    var delays=[160,330,650,1100,1800,3000];
    repair=setTimeout(tick,delays[step++]||5000);
   });
  }
  live={redraw:function(group){if(group.indexOf(k)>=0)refreshRow();}};
  tick();
  // Allow native KP / IMDb to arrive before fetching an overlapping pair.
  if(!tokens.pk)queue([k]);
  if(tokens.pk)timer=setTimeout(function(){if(g===generation)queue([k]);},800);
 });
}
function restart(){
 clearTimeout(timer);clearTimeout(repair);
 var g=++generation;live=null;
 providers.forEach(function(p){states[p].queue=[];});
 if(panel)return;
 timer=setTimeout(function(){
  TS.app.screen().then(function(s){
   if(g!==generation)return;
   if(s==='home')return visitHome(g,false);
   if(s==='detail')return visitDetail(g);
  }).catch(noop);
 },24);
}
TS.on('nav',function(e){if(e.screen==='home')restart();});
TS.on('home',restart);TS.on('screen',restart);TS.on('detail',restart);

// All settings live in the extension iframe. Only constant labels and validated
// scores go into HTML. No credentials in the outer DOM, toasts or logs.
var skin=document.createElement('style');
skin.textContent=shared+[
 'html{background:#10141d;color:#f5f7fb;font-family:Arial,sans-serif;font-size:1.35vw}',
 'body{margin:0;padding:0;background:radial-gradient(ellipse at 82% 9%,#232d41 0%,#111722 50%,#0d111a 100%);min-height:100vh;font-size:1.35vw}',
 '*{box-sizing:border-box}main{width:88vw;margin:auto;padding:2.55vw 0}h1{font-size:2.45vw;letter-spacing:-.04em;margin:0 0 1.55vw;font-weight:700}',
 '.cols{display:flex;justify-content:space-between}.controls{width:47vw}.aside{width:35vw}',
 '.r2label{font-size:1vw;letter-spacing:.11em;font-weight:700;color:#9daec6;margin:1.6vw 0 .7vw;text-transform:uppercase}.r2label:first-child{margin-top:0}',
 '.line{display:flex;align-items:stretch;margin-bottom:.65vw}.line button:last-child{margin-right:0}',
 'button{background:#263043;margin:0 .6vw 0 0;padding:.82vw .96vw;line-height:1.25;color:#eff4ff;font-size:1.29vw;border-radius:.72vw;font-weight:600;white-space:nowrap;flex:1;outline:none;border:0}',
 'button.chosen{background:#293e47;color:#8ff0d8}button.focused{background:#f9fbff!important;color:#111927!important;box-shadow:0 0 0 .21vw #ff7445,0 0 0 .42vw #ff74452b}',
 '.check{margin-right:.36em;font-weight:bold}.press{display:flex;justify-content:space-between;align-items:center;text-align:left}.status{opacity:.83;font-weight:400;font-size:1.15vw}',
 '.preview{position:relative;width:35vw;height:19.68vw;border-radius:1vw;overflow:hidden;background:radial-gradient(circle at 62% 44%,#fff4cd 0%,#ffcfa0 10%,#e17961 29%,#8d5367 51%,#2d4565 82%)}',
 '.preview:before,.preview:after{content:"";position:absolute;bottom:-75%;width:115%;height:130%;border-radius:1.7vw;transform:rotate(25deg);background:linear-gradient(120deg,#453149,#172137 65%);left:-37%}',
 '.preview:after{left:36%;bottom:-79%;transform:rotate(-30deg);background:linear-gradient(140deg,#111b31,#374157)}',
 '.preview .r2layer{z-index:3}.note{line-height:1.42;font-size:1.23vw;color:#b8c5d9;margin:.72vw 0}.meta{display:flex;justify-content:space-between;font-size:1.1vw;color:#b8c5d9;margin:.8vw 0 1.45vw}',
 '.aside strong{color:#fff}.aside .line{margin-top:1.5vw}.pill{font-weight:bold;font-size:1.05vw;color:#ff986a;vertical-align:middle;margin-left:.72vw}',
 '.edit{width:65vw}.edit input{background:#0b0f18;border:.13vw solid #586884;color:white;font:inherit;width:100%;padding:.85vw 1vw;border-radius:.65vw;outline:none}',
 '.edit input:focus{border-color:#ff8657}.edit #hint{margin:.5vw 0 .9vw;min-height:1.8vw;color:#adc3dd}.letters button{min-width:0;font-size:1.45vw}.letters .line:last-child button{flex:0 0 5.96vw}',
 '.edit button.danger{color:#ffa799}.edit .note{font-size:1.34vw;margin:0 0 1vw}.edit h1{margin-bottom:.75vw}',
 '@media(max-aspect-ratio:3/2){main{padding-top:6vw}}@media(min-aspect-ratio:2/1){main{padding-top:1.25vw}.r2label{margin-top:1vw}}'
].join('');
document.head.appendChild(skin);
function el(tag,parent,cls,value){
 var x=document.createElement(tag);if(cls)x.className=cls;
 if(value!=null)x.textContent=value;
 parent.appendChild(x);return x;
}
function focus(x){
 if(!x)return;
 TS.panel.focus(x);
 try{x.focus();}catch(e){}
}
function button(root,label,fn,id,active){
 var b=el('button',root,active?'chosen':'',label);
 b.type='button';b.id=id;
 b.onclick=function(){focus(b);fn(b);};
 if(active!=null)b.setAttribute('aria-pressed',String(!!active));
 return b;
}
function find(id){return document.getElementById(id);}
function line(parent){return el('div',parent,'line');}
function title(parent,label){el('div',parent,'r2label',label);}
function showStatus(){
 if(!panel)return;
 providers.forEach(function(p){
  var s=find('s-'+p);
  if(s)s.textContent=states[p].status+'  ›';
 });
 var n=find('n');if(n)n.textContent='В кеше · '+Object.keys(db).length;
}
function settings(target){
 document.body.innerHTML='';
 var main=el('main',document.body);
 var h=el('h1',main,'','Рейтинги');el('span',h,'pill','2.0');
 var grid=el('div',main,'cols'),left=el('div',grid,'controls'),right=el('div',grid,'aside');
 title(left,'Источники');
 providers.forEach(function(p){
  var b=button(line(left),p==='pk'?'ПоискКино · КП и IMDb':'MDBList · RT, MC и IMDb',function(){edit(p);},p);
  b.className='press';el('span',b,'status').id='s-'+p;
 });
 function change(k,v,id){cfg[k]=v;serial++;TS.storage.set('view',cfg);settings(id);}
 title(left,'На постерах');
 var bar=line(left);
 ['kp','imdb','rt','mc','tm'].forEach(function(k,i){
  button(bar,(cfg[k]?'✓ ':'')+['КП','IMDb','RT','MC','TMDB'][i],function(){change(k,!cfg[k],k);},k,cfg[k]);
 });
 function options(k,label,list){
  title(left,label);var row=line(left);
  list.forEach(function(s,i){
   button(row,(cfg[k]===i?'✓ ':'')+s,function(){change(k,i,k+i);},k+i,cfg[k]===i);
  });
 }
 options('layout','Расположение',['КП справа','КП слева','RT и MC слева']);
 options('size','Размер',['Мелкий','Обычный','Крупный']);
 options('mode','Запросы к сервисам',['Видимые','В фокусе','В карточке']);
 var preview=el('div',right,'preview');
 var layer=el('div',preview,'r2layer');layer.style.fontSize=35*[.048,.057,.066][cfg.size]+'vw';
 layer.innerHTML=compose({kp:'8.4',imdb:'8.1',rt:94,mc:86,tm:'7.9'},false);
 var meta=el('div',right,'meta');el('span',meta,'','Пример постера');el('span',meta).id='n';
 var note=el('div',right,'note');note.innerHTML='<strong>Без ключей</strong> КП и IMDb запоминаются из открытых карточек. TMDB можно оставить до появления КП.';
 el('div',right,'note',[
  'С ключами оценки загружаются для видимых постеров. Сохранённые оценки доступны до 7 дней.',
  'На главной запросы идут только для выбранного постера. Ранее загруженные оценки остаются видны.',
  'Запросы идут при открытии фильма или сериала. На главной используются только сохранённые оценки.'
 ][cfg.mode]);
 var footer=line(right);
 button(footer,'Очистить кеш',function(b){
  if(b.getAttribute('data-armed')!=='1'){b.textContent='Подтвердить';b.setAttribute('data-armed','1');return;}
  db={};serial++;providers.forEach(reset);flush();settings('clear');
 },'clear');
 button(footer,'Готово',function(){TS.panel.close();},'done');
 showStatus();focus(find(target)||find('pk'));
}
function edit(p){
 var upper=false,pk=p==='pk',name=pk?'ПоискКино':'MDBList';
 document.body.innerHTML='';
 var main=el('main',document.body,'edit');
 el('h1',main,'',name);
 el('div',main,'note',pk?'Ключ для КП и IMDb выдаёт @poiskkinodev_bot на poiskkino.dev.':'Ключ для Rotten Tomatoes, Metacritic и IMDb — mdblist.com/preferences/#api');
 el('div',main,'note','Ключ хранится на этом устройстве. В '+name+' передаются ключ и номера фильмов или сериалов TMDB. Можно вставить ключ с телефона или набрать пультом.');
 var input=el('input',main);
 input.type='password';input.maxLength=128;input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocapitalize','off');input.setAttribute('autocorrect','off');
 input.placeholder=tokens[p]?'Новый ключ для замены':'Личный ключ';
 var hint=el('div',main);hint.id='hint';
 function update(){hint.textContent=input.value?'Символов введено · '+input.value.trim().length:states[p].status;}
 input.oninput=update;input.onchange=update;input.onblur=update;
 var actions=line(main);
 var phone=button(actions,'Ввод с телефона',function(){input.focus();},'phone');
 var save=button(actions,'Сохранить',function(){
  var v=input.value.trim();
  if(!/^[a-zA-Z0-9._~-]{4,128}$/.test(v)){hint.textContent='Проверьте ключ. Вводите только ключ без адреса и пробелов.';return;}
  apply(v);
 },'save');
 button(actions,'Отмена',function(){settings(p);},'cancel');
 input.onkeydown=function(e){
  var n=e.keyCode||e.which;
  if(n===13 || n===40 || e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();focus(input.value.trim()?save:phone);}
  if(n===27||n===10009||n===461||e.key==='Escape'){e.preventDefault();focus(phone);}
 };
 function apply(v){
  serial++;
  tokens[p]=v;
  if(v)TS.storage.set(p,v);else TS.storage.remove(p);
  reset(p);Object.keys(db).forEach(function(k){delete db[k][p];});flush();settings(p);
 }
 var letters=el('div',main,'letters'),chars='0123456789abcdefghijklmnopqrstuvwxyz-_.~';
 function draw(){
  letters.innerHTML='';var row;
  (upper?chars.toUpperCase():chars).split('').forEach(function(ch,i){
   if(i%10===0)row=line(letters);
   button(row,ch,function(){if(input.value.length<128)input.value+=ch;update();},'char'+i);
  });
 }
 draw();
 var tail=line(main);
 button(tail,'ABC',function(b){upper=!upper;b.textContent=upper?'abc':'ABC';draw();focus(b);},'case');
 button(tail,'Стереть',function(){input.value=input.value.slice(0,-1);update();},'erase');
 button(tail,'Очистить ввод',function(){input.value='';update();},'empty');
 if(tokens[p]){
  var del=button(tail,'Удалить ключ',function(b){
   if(b.getAttribute('data-armed')==='1')apply('');
   else{b.setAttribute('data-armed','1');b.textContent='Подтвердить';}
  },'del');del.className='danger';
 }
 update();focus(phone);
}
// The preview column is a different height. Navigate by logical rows so
// every control remains reachable even with unusual TV font metrics.
TS.on('key',function(dir){
 if(!panel)return false;
 var current=document.querySelector('button.focused');
 if(!current)return false;
 if(dir==='enter'){current.click();return true;}
 var rows=document.querySelectorAll('main .line'),i,j,row,items;
 for(i=0;i<rows.length;i++){
  row=rows[i];items=row.querySelectorAll('button');
  for(j=0;j<items.length;j++)if(items[j]===current){
   if(dir==='right'||dir==='left')focus(items[j+(dir==='left'?-1:1)]);
   else{
    var next=rows[i+(dir==='down'?1:-1)];
    if(next){
     var choices=next.querySelectorAll('button');
     focus(choices.length===items.length?choices[j]:(next.querySelector('button.chosen')||choices[Math.min(j,choices.length-1)]));
    }
   }
   return true;
  }
 }
 return false;
});
TS.on('settings',function(){panel=true;restart();TS.panel.open('Настройки');settings('pk');});
TS.on('panel',function(e){
 panel=!!(e && e.open);
 if(panel)focus(document.querySelector('.focused')||document.querySelector('button'));
 else{document.body.innerHTML='';restart();}
});
restart();
})();
