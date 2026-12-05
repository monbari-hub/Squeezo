(function(){
  var $=function(s){return document.querySelector(s)};
  function h(tag,attrs){
    var e=document.createElement(tag);attrs=attrs||{};
    for(var k in attrs){var v=attrs[k];
      if(k==='class')e.className=v;
      else if(k.indexOf('on')===0)e.addEventListener(k.slice(2),v);
      else if(v!==false&&v!=null)e.setAttribute(k,v===true?'':v);}
    for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c==null||c===false)continue;
      if(Array.isArray(c)){c.forEach(function(x){if(x!=null)e.append(x.nodeType?x:document.createTextNode(x))});}
      else e.append(c.nodeType?c:document.createTextNode(c));}
    return e;
  }
  function fmtSize(b){return b>=1048576?(b/1048576).toFixed(b>=10485760?0:1)+' MB':Math.max(1,Math.round(b/1024))+' KB';}
  function pct(a,b){return a>0?Math.max(0,Math.round((1-b/a)*100)):0;}

  /* ---------- toast + saving ---------- */
  var toastT;
  function toast(msg){var t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(function(){t.hidden=true},3500);}
  function saveFile(name,data){
    var url=URL.createObjectURL(data);
    var a=document.createElement('a');
    a.href=url;a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},4000);
    toast('Saved '+name);
  }

  /* ---------- backend: settings, ads and anonymous stats ---------- */
  // Same origin by default. If the frontend is hosted apart from the backend,
  // set window.SQUEEZO_API = 'https://your-backend.example.com' before this file loads.
  var API=(window.SQUEEZO_API||'');
  var CFG={maxFiles:60,imgOff:false,vidOff:false};
  function track(ev){
    try{fetch(API+'/api/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ev),keepalive:true}).catch(function(){});}catch(e){}
  }
  function pickAd(list){
    if(!list||!list.length)return null;
    var total=list.reduce(function(a,x){return a+(x.weight||1);},0),r=Math.random()*total;
    for(var i=0;i<list.length;i++){r-=(list[i].weight||1);if(r<=0)return list[i];}
    return list[0];
  }
  function renderAd(slot,ad){
    slot.textContent='';
    var label=h('span',{class:'adlabel'},'Ad');
    var body;
    if(ad.type==='code'){
      // Third-party code runs in a sandboxed frame so it cannot touch the page.
      body=h('iframe',{class:'adframe',title:ad.title||'Advertisement',loading:'lazy',
        sandbox:'allow-scripts allow-popups allow-popups-to-escape-sandbox',
        style:'height:'+(parseInt(ad.height,10)||90)+'px'});
      body.srcdoc='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}</style>'+ad.html;
    }else{
      body=h('a',{href:API+'/go/'+ad.id,target:'_blank',rel:'sponsored noopener'},
        h('img',{src:API+ad.image_url,alt:ad.title||'Advertisement',loading:'lazy'}));
    }
    slot.append(label,body);
    slot.hidden=false;
    try{fetch(API+'/api/ads/'+ad.id+'/impression',{method:'POST',keepalive:true}).catch(function(){});}catch(e){}
  }
  function applySite(d){
    var s=d.settings||{};
    if(s.site_name){document.title=s.site_name;$('#brandname').textContent=s.site_name;}
    if(s.footer_text){$('#foottext').textContent=s.footer_text;}
    if(s.contact_email){var c=$('#contactlink');c.href='mailto:'+s.contact_email;c.hidden=false;}
    if(s.announcement_active&&s.announcement_text){var a=$('#announce');a.textContent=s.announcement_text;a.hidden=false;}
    CFG.imgOff=s.tool_image_enabled===false;CFG.vidOff=s.tool_video_enabled===false;
    if(s.max_files)CFG.maxFiles=s.max_files;
    $('#tab-img').hidden=CFG.imgOff;$('#tab-vid').hidden=CFG.vidOff;
    if(CFG.imgOff&&!CFG.vidOff)setTab('vid');
    if(s.maintenance_mode||(CFG.imgOff&&CFG.vidOff)){
      $('#maintmsg').textContent=s.maintenance_message||'We are making improvements. Please check back soon.';
      $('#maint').hidden=false;
    }
    // Balanced is 75% and 2400px. Only move off it when the admin chose different defaults.
    if(typeof s.default_quality==='number'&&s.default_quality!==75){
      $('#quality').value=s.default_quality;$('#qout').textContent=s.default_quality+'%';
      document.querySelectorAll('input[name=lvl]').forEach(function(r){r.checked=false;});
    }
    if(typeof s.default_max_width==='number'&&s.default_max_width!==2400){
      $('#maxw').value=s.default_max_width||'';
      document.querySelectorAll('input[name=lvl]').forEach(function(r){r.checked=false;});
    }
    if(d.presets&&d.presets.length){
      var sel=$('#vpreset');sel.textContent='';
      d.presets.forEach(function(p){sel.append(h('option',{value:String(p.mb)},p.label+' · under '+p.mb+' MB'));});
      sel.append(h('option',{value:'custom'},'Custom size'));
      updateEstimate();
    }
    if(d.faq&&d.faq.length){
      var box=$('#faqlist');box.textContent='';
      d.faq.forEach(function(f){box.append(h('details',{},h('summary',{},f.q),h('p',{},f.a)));});
    }
    var ads=d.ads||{};
    document.querySelectorAll('.adslot').forEach(function(slot){
      var ad=pickAd(ads[slot.getAttribute('data-placement')]);
      if(ad)renderAd(slot,ad);
    });
  }
  function loadSite(){
    return fetch(API+'/api/public').then(function(r){if(!r.ok)throw new Error('api');return r.json();}).then(applySite).catch(function(){});
  }
  var visited=false;try{visited=sessionStorage.getItem('sq_visit')==='1';}catch(e){}
  if(!visited){track({event:'visit'});try{sessionStorage.setItem('sq_visit','1');}catch(e){}}

  /* ---------- tabs ---------- */
  function setTab(id){
    if((id==='img'&&CFG.imgOff)||(id==='vid'&&CFG.vidOff))return;
    ['img','vid'].forEach(function(t){
      var on=t===id;
      $('#tab-'+t).setAttribute('aria-selected',on?'true':'false');
      $('#panel-'+t).hidden=!on;
    });
  }
  document.querySelectorAll('[data-tab]').forEach(function(b){b.addEventListener('click',function(){setTab(b.getAttribute('data-tab'));});});

  /* ---------- tool grid ---------- */
  var tools=[
    {n:'Image Compressor',d:'Shrink photos and graphics and compare before and after.',f:'JPG · PNG · WebP',go:'img',p:'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 16l5-5 5 5M14 14l3-3 4 4'},
    {n:'Video Compressor',d:'Cut a video down to fit WhatsApp, email or an upload limit.',f:'MP4 · MOV · WebM',go:'vid',p:'M3 6h12a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM16 10l6-3v10l-6-3'},
    {n:'Image Converter',d:'Switch between JPG, PNG and WebP with the format setting.',f:'JPG · PNG · WebP',go:'img',p:'M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3'},
    {n:'Resize Images',d:'Set a max width and big photos scale down to fit.',f:'Images',go:'img',p:'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7'},
    {n:'Audio Compressor',d:'Lighter voice notes, podcasts and songs.',f:'MP3 · WAV · M4A',p:'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'},
    {n:'GIF Optimizer',d:'Slim down heavy GIFs.',f:'GIF',p:'M4 4h16v16H4zM8 15V9h3M8 12h2M14 9v6M17 9h3M17 12h2'},
    {n:'PDF Compressor',d:'Reduce scans and slide exports to fit upload limits.',f:'PDF',p:'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6'},
    {n:'Video Trimmer',d:'Cut the start and end of a clip before compressing.',f:'MP4 · MOV · WebM',p:'M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14'}
  ];
  var grid=$('#toolgrid');
  tools.forEach(function(t){
    var icon=h('span',{class:'ic'});
    icon.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+t.p+'"/></svg>';
    var body=[icon,h('h3',{},t.n),h('p',{},t.d)];
    if(t.go){
      body.push(h('span',{class:'go'},'Open tool →'));
      grid.append(h('button',{class:'card',type:'button',onclick:function(){setTab(t.go);$('#workbench').scrollIntoView({behavior:'smooth',block:'start'});}},body));
    }else{
      body.push(h('span',{class:'soonpill'},'Coming soon'));
      grid.append(h('div',{class:'card soon'},body));
    }
  });

  /* ---------- images ---------- */
  var OK=['image/jpeg','image/png','image/webp'];
  var EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  var images=[],selId=null,nextId=1,token=0,debounce;
  var LEVELS={s:{q:55,w:1600},b:{q:75,w:2400},q:{q:90,w:4000}};

  function settings(){
    var w=parseInt($('#maxw').value,10);
    return {q:parseInt($('#quality').value,10)/100,maxw:isFinite(w)&&w>0?w:0,fmt:$('#fmt').value};
  }
  function outType(file,fmt){
    if(fmt==='jpeg')return 'image/jpeg';
    if(fmt==='webp')return 'image/webp';
    return OK.indexOf(file.type)>-1?file.type:'image/jpeg';
  }
  function baseName(n){var i=n.lastIndexOf('.');return i>0?n.slice(0,i):n;}

  async function compressImage(it,s){
    var bmp=await createImageBitmap(it.file);
    var sc=s.maxw?Math.min(1,s.maxw/bmp.width):1;
    var w=Math.max(1,Math.round(bmp.width*sc)),hh=Math.max(1,Math.round(bmp.height*sc));
    var c=document.createElement('canvas');c.width=w;c.height=hh;
    var ctx=c.getContext('2d');
    var type=outType(it.file,s.fmt);
    if(type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,hh);}
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(bmp,0,0,w,hh);
    it.dim=bmp.width+'×'+bmp.height;
    if(bmp.close)bmp.close();
    var blob=await new Promise(function(r){c.toBlob(r,type,s.q);});
    if(!blob)throw new Error('encode');
    if(it.outUrl)URL.revokeObjectURL(it.outUrl);
    if(blob.size>=it.file.size){it.out=it.file;it.outName=it.file.name;it.kept=true;}
    else{it.out=blob;it.outName=baseName(it.file.name)+'-squeezo.'+EXT[type];it.kept=false;}
    it.outUrl=URL.createObjectURL(it.out);
    it.status='done';it.error='';
    if(!it.tracked){it.tracked=true;track({event:'compress',kind:'image',bytes_in:it.file.size,bytes_out:it.out.size});}
  }

  async function processAll(){
    var t=++token,s=settings();
    for(var i=0;i<images.length;i++){
      var it=images[i];
      if(t!==token)return;
      it.status='working';renderImages();
      try{await compressImage(it,s);}
      catch(e){it.status='error';it.error='Could not read this file. Try a JPG, PNG or WebP.';}
      if(t!==token)return;
      renderImages();
    }
  }
  function scheduleProcess(){clearTimeout(debounce);debounce=setTimeout(processAll,250);}

  function addFiles(files){
    var list=Array.prototype.slice.call(files||[]),bad=0,added=0;
    list.forEach(function(f){
      if(OK.indexOf(f.type)<0){bad++;return;}
      if(images.length>=CFG.maxFiles)return;
      images.push({id:nextId++,file:f,origUrl:URL.createObjectURL(f),status:'queued'});added++;
    });
    $('#imgmsg').textContent=bad?bad+' file'+(bad>1?'s were':' was')+' skipped. Only JPG, PNG and WebP work here.':'';
    if(added){if(selId==null)selId=images[0].id;processAll();}
    renderImages();
  }

  function renderImages(){
    var box=$('#imgresults');
    box.hidden=images.length===0;
    var list=$('#imglist');list.textContent='';
    var to=0,tn=0,done=0;
    images.forEach(function(it){
      var meta;
      if(it.status==='done'){
        to+=it.file.size;tn+=it.out.size;done++;
        meta=h('div',{class:'s'},fmtSize(it.file.size)+' → ',h('strong',{style:'color:var(--fg)'},fmtSize(it.out.size)),it.dim?' · '+it.dim:'',it.kept?' · already small, original kept':'');
      }else if(it.status==='error'){meta=h('div',{class:'s'},h('span',{class:'e'},it.error));}
      else meta=h('div',{class:'s'},fmtSize(it.file.size)+' · compressing…');
      var pill=it.status==='done'?h('span',{class:'pill'+(it.kept?' warn':'')},it.kept?'0%':'−'+pct(it.file.size,it.out.size)+'%'):null;
      var row=h('div',{class:'item'+(it.id===selId?' sel':'')},
        h('img',{class:'thumb',src:it.outUrl||it.origUrl,alt:''}),
        h('div',{class:'meta'},h('div',{class:'n'},it.file.name),meta),
        h('div',{class:'acts'},
          pill,
          it.status==='done'?h('button',{class:'btn small',type:'button',onclick:function(){selId=it.id;renderImages();}},'Compare'):null,
          it.status==='done'?h('button',{class:'btn small',type:'button',onclick:function(){saveFile(it.outName,it.out);}},'Save'):null,
          h('button',{class:'btn quiet small',type:'button','aria-label':'Remove '+it.file.name,onclick:function(){removeImage(it.id);}},'Remove')
        )
      );
      list.append(row);
    });
    $('#sumtxt').textContent=done?fmtSize(to)+' → '+fmtSize(tn):'Working…';
    var sp=$('#sumpill');sp.textContent=done?pct(to,tn)+'% saved':'…';
    $('#dlall').disabled=done===0;
    // compare
    var sel=images.filter(function(i){return i.id===selId&&i.status==='done';})[0];
    $('#cmpwrap').hidden=!sel;
    if(sel){
      $('#cmpa').src=sel.origUrl;$('#cmpb').src=sel.outUrl;
      $('#cmptitle').textContent='Before and after · '+sel.file.name;
      $('#taga').textContent='Original · '+fmtSize(sel.file.size);
      $('#tagb').textContent='Compressed · '+fmtSize(sel.out.size);
    }
    // PNG hint
    var hasPng=images.some(function(i){return i.file.type==='image/png';});
    $('#fmthint').textContent=(hasPng&&$('#fmt').value==='same')?'PNG stays lossless. Choose WebP or JPG for bigger savings.':'WebP is usually the smallest. JPG works everywhere.';
  }
  function removeImage(id){
    var i=images.findIndex(function(x){return x.id===id;});if(i<0)return;
    URL.revokeObjectURL(images[i].origUrl);if(images[i].outUrl)URL.revokeObjectURL(images[i].outUrl);
    images.splice(i,1);
    if(selId===id)selId=images.length?images[0].id:null;
    renderImages();
  }
  $('#clear').addEventListener('click',function(){
    token++;images.forEach(function(it){URL.revokeObjectURL(it.origUrl);if(it.outUrl)URL.revokeObjectURL(it.outUrl);});
    images=[];selId=null;renderImages();
  });
  $('#dlall').addEventListener('click',async function(){
    var ready=images.filter(function(i){return i.status==='done';});
    if(!ready.length)return;
    if(ready.length===1){saveFile(ready[0].outName,ready[0].out);return;}
    if(typeof JSZip==='undefined'){toast('The zip tool did not load. Save the files one at a time.');return;}
    var zip=new JSZip(),used={};
    ready.forEach(function(it){var n=it.outName;if(used[n]){var k=n.lastIndexOf('.');n=n.slice(0,k)+'-'+it.id+n.slice(k);}used[n]=1;zip.file(n,it.out);});
    var blob=await zip.generateAsync({type:'blob'});
    saveFile('squeezo-images.zip',blob);
  });

  $('#imgfile').addEventListener('change',function(e){addFiles(e.target.files);e.target.value='';});
  function wireDrop(el,fn){
    ['dragenter','dragover'].forEach(function(ev){el.addEventListener(ev,function(e){e.preventDefault();el.classList.add('over');});});
    ['dragleave','drop'].forEach(function(ev){el.addEventListener(ev,function(e){e.preventDefault();el.classList.remove('over');});});
    el.addEventListener('drop',function(e){fn(e.dataTransfer.files);});
  }
  wireDrop($('#imgdrop'),addFiles);
  document.addEventListener('paste',function(e){
    if($('#panel-img').hidden)return;
    var fs=[];var items=(e.clipboardData&&e.clipboardData.items)||[];
    for(var i=0;i<items.length;i++){if(items[i].kind==='file'){var f=items[i].getAsFile();if(f)fs.push(f);}}
    if(fs.length)addFiles(fs);
  });

  // settings
  document.querySelectorAll('input[name=lvl]').forEach(function(r){r.addEventListener('change',function(){
    var l=LEVELS[r.value];$('#quality').value=l.q;$('#qout').textContent=l.q+'%';$('#maxw').value=l.w;scheduleProcess();
  });});
  $('#quality').addEventListener('input',function(){
    $('#qout').textContent=this.value+'%';
    document.querySelectorAll('input[name=lvl]').forEach(function(r){r.checked=false;});
    scheduleProcess();
  });
  $('#fmt').addEventListener('change',function(){renderImages();scheduleProcess();});
  $('#maxw').addEventListener('input',scheduleProcess);
  $('#cmpr').addEventListener('input',function(){$('#cmp').style.setProperty('--pos',this.value+'%');});

  // sample image
  $('#sample').addEventListener('click',function(){
    var W=3000,H=2000,c=document.createElement('canvas');c.width=W;c.height=H;var x=c.getContext('2d');
    var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#2b4f9e');g.addColorStop(.55,'#f2a66b');g.addColorStop(1,'#f7d9a6');
    x.fillStyle=g;x.fillRect(0,0,W,H);
    x.fillStyle='#ffe9a8';x.beginPath();x.arc(2200,780,170,0,7);x.fill();
    var seed=7;function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
    [['#6b7fb5',.62],['#44588f',.74],['#26325c',.86]].forEach(function(l,li){
      x.fillStyle=l[0];x.beginPath();x.moveTo(0,H);var y=H*l[1];
      for(var i=0;i<=60;i++){y+= (rnd()-.5)*160;y=Math.max(H*(l[1]-.12),Math.min(H*(l[1]+.08),y));x.lineTo(i*W/60,y);}
      x.lineTo(W,H);x.closePath();x.fill();
    });
    for(var i=0;i<26000;i++){x.fillStyle='rgba('+(rnd()*255|0)+','+(rnd()*255|0)+','+(rnd()*255|0)+',.07)';x.fillRect(rnd()*W,rnd()*H,6+rnd()*14,6+rnd()*14);}
    c.toBlob(function(b){addFiles([new File([b],'sample-landscape.jpg',{type:'image/jpeg'})]);},'image/jpeg',.97);
  });

  /* ---------- video ---------- */
  var canVideo=typeof MediaRecorder!=='undefined'&&typeof HTMLCanvasElement!=='undefined'&&!!HTMLCanvasElement.prototype.captureStream;
  var vid={file:null,url:null,dur:0,w:0,h:0,running:false,cancel:false,out:null,outName:'',outUrl:null};
  if(!canVideo){$('#vunsup').hidden=false;}

  function pickMime(){
    var c=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
    for(var i=0;i<c.length;i++){try{if(MediaRecorder.isTypeSupported(c[i]))return c[i];}catch(e){}}
    return '';
  }
  function targetBytes(){
    var p=$('#vpreset').value,mb=p==='custom'?parseFloat($('#vcustom').value):parseFloat(p);
    if(!isFinite(mb)||mb<=0)mb=16;
    var t=mb*1048576*.92;
    if(vid.file&&t>=vid.file.size*.9)t=vid.file.size*.6;
    return t;
  }
  function updateEstimate(){
    if(!vid.file)return;
    $('#vorig').textContent=fmtSize(vid.file.size);
    var t=targetBytes();
    $('#vtarget').textContent=fmtSize(t);
    $('#vsaved').textContent=pct(vid.file.size,t)+'%';
    $('#vtlab').textContent='Aiming for about';
  }
  $('#vpreset').addEventListener('change',function(){$('#vcustomwrap').hidden=this.value!=='custom';updateEstimate();});
  $('#vcustom').addEventListener('input',updateEstimate);

  function loadVideo(f){
    if(!f)return;
    if(f.type&&f.type.indexOf('video/')!==0){$('#vmsg').textContent='That does not look like a video.';$('#vidbody').hidden=false;return;}
    if(vid.url)URL.revokeObjectURL(vid.url);
    if(vid.outUrl){URL.revokeObjectURL(vid.outUrl);vid.outUrl=null;}
    vid.file=f;vid.url=URL.createObjectURL(f);vid.out=null;
    $('#vidbody').hidden=false;
    $('#vsave').hidden=true;$('#vprog').hidden=true;$('#vmsg').textContent='';
    $('#vname').textContent=f.name;$('#vmeta').textContent=fmtSize(f.size);
    var p=$('#vprev');p.src=vid.url;
    p.onloadedmetadata=function(){
      vid.dur=p.duration;vid.w=p.videoWidth;vid.h=p.videoHeight;
      var d=isFinite(p.duration)?Math.floor(p.duration/60)+' min '+Math.round(p.duration%60)+' s':'';
      $('#vmeta').textContent=[vid.w+'×'+vid.h,d,fmtSize(f.size)].filter(Boolean).join(' · ');
    };
    p.onerror=function(){$('#vmsg').textContent='Your browser cannot play this video, so it cannot compress it either. Try an MP4.';};
    $('#vgo').disabled=!canVideo;
    updateEstimate();
  }
  $('#vidfile').addEventListener('change',function(e){loadVideo(e.target.files[0]);e.target.value='';});
  wireDrop($('#viddrop'),function(fs){loadVideo(fs[0]);});

  function setProg(f){
    var p=Math.round(Math.max(0,Math.min(1,f))*100);
    $('#vbar').style.width=p+'%';$('#vpct').textContent=p+'%';$('#vbarwrap').setAttribute('aria-valuenow',p);
  }
  function once(el,ev){return new Promise(function(res,rej){
    var ok=function(){el.removeEventListener('error',bad);res();};
    var bad=function(){el.removeEventListener(ev,ok);rej(new Error('media'));};
    el.addEventListener(ev,ok,{once:true});el.addEventListener('error',bad,{once:true});});}

  async function compressVideo(){
    if(!vid.file||vid.running||!canVideo)return;
    vid.running=true;vid.cancel=false;
    var lock=null;try{if(navigator.wakeLock)navigator.wakeLock.request('screen').then(function(l){lock=l;}).catch(function(){});}catch(e){}
    $('#vgo').hidden=true;$('#vcancel').hidden=false;$('#vsave').hidden=true;$('#vmsg').textContent='';
    $('#vprog').hidden=false;$('#vstatus').textContent='Compressing…';setProg(0);
    var ac=null,stream=null,v=null,raf=0,rec=null;
    try{
      var noAudio=$('#vnoaudio').checked;
      if(!noAudio){try{ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume&&ac.resume();}catch(e){ac=null;}}
      v=document.createElement('video');v.src=vid.url;v.playsInline=true;v.preload='auto';
      await once(v,'loadedmetadata');
      var dur=v.duration;
      if(!isFinite(dur)||dur<=0)throw new Error('This video has no readable length.');
      var res=$('#vres').value,sh=v.videoHeight,sw=v.videoWidth;
      var th=res==='orig'?sh:Math.min(sh,parseInt(res,10)),sc=th/sh;
      var w=Math.max(2,Math.round(sw*sc/2)*2),hh=Math.max(2,Math.round(th/2)*2);
      var c=document.createElement('canvas');c.width=w;c.height=hh;var ctx=c.getContext('2d');
      var mime=pickMime();
      var abr=noAudio?0:96000;
      var vbr=Math.max(120000,Math.round(targetBytes()*8/dur-abr));
      stream=c.captureStream(30);
      if(ac){try{var src=ac.createMediaElementSource(v),dest=ac.createMediaStreamDestination();src.connect(dest);dest.stream.getAudioTracks().forEach(function(t){stream.addTrack(t);});}catch(e){}}
      var opts={videoBitsPerSecond:vbr};if(abr)opts.audioBitsPerSecond=abr;if(mime)opts.mimeType=mime;
      rec=new MediaRecorder(stream,opts);
      var chunks=[];rec.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data);};
      var stopped=new Promise(function(r){rec.onstop=r;});
      var ended=new Promise(function(r){v.onended=r;});
      ctx.drawImage(v,0,0,w,hh);
      rec.start(1000);
      await v.play();
      var draw=function(){
        ctx.drawImage(v,0,0,w,hh);
        setProg(v.currentTime/dur);
        if(!v.ended&&!vid.cancel)raf=requestAnimationFrame(draw);
      };
      draw();
      await Promise.race([ended,new Promise(function(r){var iv=setInterval(function(){if(vid.cancel){clearInterval(iv);r();}},200);ended.then(function(){clearInterval(iv);});})]);
      cancelAnimationFrame(raf);
      ctx.drawImage(v,0,0,w,hh);
      v.pause();
      if(rec.state!=='inactive')rec.stop();
      await stopped;
      if(vid.cancel){$('#vmsg').textContent='Cancelled.';return;}
      var type=(mime||'video/webm').split(';')[0];
      var blob=new Blob(chunks,{type:type});
      if(!blob.size)throw new Error('Nothing was recorded.');
      var ext=type.indexOf('mp4')>-1?'mp4':'webm';
      if(blob.size>=vid.file.size){
        vid.out=null;
        $('#vmsg').textContent='This video is already small. The compressed version was not smaller, so your original is the better file.';
        $('#vsaved').textContent='0%';
      }else{
        vid.out=blob;vid.outName=baseName(vid.file.name)+'-squeezo.'+ext;
        $('#vtlab').textContent='Compressed size';$('#vtarget').textContent=fmtSize(blob.size);
        $('#vsaved').textContent=pct(vid.file.size,blob.size)+'%';
        $('#vsave').hidden=false;
        track({event:'compress',kind:'video',bytes_in:vid.file.size,bytes_out:blob.size});
        $('#vmsg').textContent='Done. Play the preview above to check it, then save.';
        if(vid.outUrl)URL.revokeObjectURL(vid.outUrl);
        vid.outUrl=URL.createObjectURL(blob);
        var pv=$('#vprev');pv.src=vid.outUrl;
      }
      setProg(1);$('#vstatus').textContent='Finished';
    }catch(e){
      $('#vmsg').textContent=(e&&e.message&&e.message.length<90&&e.message!=='media')?e.message:'Something went wrong while compressing. Try an MP4, or a smaller resolution.';
      $('#vprog').hidden=true;
    }finally{
      cancelAnimationFrame(raf);
      try{if(rec&&rec.state!=='inactive')rec.stop();}catch(e){}
      if(stream)stream.getTracks().forEach(function(t){t.stop();});
      if(ac){try{ac.close();}catch(e){}}
      if(v){v.removeAttribute('src');try{v.load();}catch(e){}}
      try{if(lock)lock.release();}catch(e){}
      vid.running=false;$('#vgo').hidden=false;$('#vcancel').hidden=true;
    }
  }
  $('#vgo').addEventListener('click',function(){
    if(vid.file&&vid.url&&$('#vprev').src!==vid.url){$('#vprev').src=vid.url;}
    compressVideo();
  });
  $('#vcancel').addEventListener('click',function(){vid.cancel=true;});
  $('#vsave').addEventListener('click',function(){if(vid.out)saveFile(vid.outName,vid.out);});

  $('#vgo').disabled=true;
  renderImages();
  loadSite();
})();
