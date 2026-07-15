
(() => {
"use strict";

const canvas = document.getElementById("paintingCanvas");
const ctx = canvas.getContext("2d");
const titleCard = document.getElementById("titleCard");
const shade = document.getElementById("readingShade");
const caption = document.getElementById("caption");
const flowVideo = document.getElementById("flowVideo");
const quoteCard = document.getElementById("quoteCard");
const quoteLines = [...quoteCard.querySelectorAll("blockquote span")];
const quoteAuthor = quoteCard.querySelector("p");
const credits = document.getElementById("credits");
const startButton = document.getElementById("startButton");
const pauseButton = document.getElementById("pauseButton");
const restartButton = document.getElementById("restartButton");
const clock = document.getElementById("clock");
const music1 = document.getElementById("music1");
const music2 = document.getElementById("music2");

const art = new Image();
art.src = "assets/iranica.jpg";

const smooth = p => {
  p=Math.max(0,Math.min(1,p));
  return p*p*(3-2*p);
};
const cinemaEase = p => {
  p=Math.max(0,Math.min(1,p));
  return p<.5 ? 4*p*p*p : 1-Math.pow(-2*p+2,3)/2;
};
const mix=(a,b,p)=>a+(b-a)*p;
const fmt=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`;

function motionEase(kind,p){
  p=Math.max(0,Math.min(1,p));
  switch(kind){
    case "direct": return p<.5 ? 2*p*p : 1-Math.pow(-2*p+2,2)/2;
    case "discover": return p*p*(3-2*p);
    case "close": return 1-Math.pow(1-p,4);
    case "breathe": return p<.5 ? 4*p*p*p : 1-Math.pow(-2*p+2,3)/2;
    // Courbes continues pour éviter tout micro-saut pendant les trajets
    // vers la porte et vers le Phénix. Elles ont une dérivée nulle à
    // l’arrivée, donc l’arrêt se raccorde sans accroc au plan fixe.
    case "descend": return p*p*(3-2*p);
    case "rise": return p*p*p*(p*(6*p-15)+10);
    case "linger":
    default: return p<.5 ? 4*p*p*p : 1-Math.pow(-2*p+2,3)/2;
  }
}

function settle(p){
  const q=Math.max(0,Math.min(1,p));
  return Math.sin(q*Math.PI)*0.0035*(1-q);
}

let dpr=1;
function resize(){
  dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(innerWidth*dpr);
  canvas.height=Math.round(innerHeight*dpr);
  canvas.style.width=innerWidth+"px";
  canvas.style.height=innerHeight+"px";
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener("resize",resize);

const points = {
  full:{x:.50,y:.50,z:1.00},
  women:{x:.665,y:.345,z:2.56},
  baal:{x:.775,y:.39,z:2.72},
  door:{x:.475,y:.655,z:2.50},
  mice:{x:.145,y:.19,z:2.82},
  eyes:{x:.365,y:.655,z:2.58},
  lion:{x:.535,y:.195,z:2.38},
  phoenix:{x:.185,y:.435,z:1.78}
};

const scenes = [
  {
    point:points.women,travel:7.5,hold:22,ease:"linger",
    lines:[
      "Ces femmes dansent sur la tombe de leur enfant.",
      "Rester debout malgré le deuil.",
      "Ne pas laisser la douleur effacer la dignité."
    ]
  },
  {
    point:points.baal,travel:5.8,hold:21,ease:"direct",
    lines:[
      "Baal, une figure monstrueuse issue d’anciennes croyances.",
      "Il défile dans la ville pour terroriser la population.",
      "Quand la réalité devient surréaliste."
    ]
  },
  {
    point:points.door,travel:7.4,hold:21,ease:"descend",
    lines:[
      "Il tient la porte pour permettre à ses amis de s’enfuir.",
      "Il sauve une quinzaine de personnes.",
      "Il est assassiné."
    ]
  },
  {
    point:points.mice,travel:5.6,hold:21,ease:"discover",
    lines:[
      "Quelques souris suspendues dans un arbre.",
      "Un geste symbolique.",
      "Les étudiants sont arrêtés. Certains sont encore en prison aujourd’hui."
    ]
  },
  {
    point:points.eyes,travel:6.4,hold:17,ease:"close",
    lines:[
      "Ils tirent dans les yeux.",
      "Beaucoup de jeunes femmes ont perdu un œil."
    ]
  },
  {
    point:points.lion,travel:8.2,hold:17,ease:"breathe",
    lines:[
      "Le lion et le soleil, ancien emblème de l’Iran.",
      "Mémoire d’un peuple."
    ]
  },
  {
    point:points.phoenix,travel:10.5,hold:38,ease:"rise",
    lines:[
      "Le Phénix.",
      "Figure majeure de la mythologie perse.",
      "Selon la tradition, il renaît après le feu.",
      "Ses larmes possèdent le pouvoir de guérir les blessures, même les plus profondes.",
      "Pour moi, il est le symbole de l’espérance."
    ]
  }
];

const TITLE=8;
const FULL_FRESCO=8;
const PHOENIX_TRAVEL=0;
const PAVANE_FADE=5;
const PHOENIX_HOLD_M2=5;
const FLOW_START_M2=5;
const FLOW_HOLD=11.5;
const QUOTE_START_M2=26.5;
const CREDITS_START_M2=42; // deuxième cri de la musique montée
const CREDITS_DURATION=18;

let started=false,paused=false,startPerf=0,pausedAt=0,raf=0;
let music2StartGlobal=0;
let lastCaptionKey="";
let mode="";
let flowDuration=10;

function drawCamera(cam){
  const W=innerWidth,H=innerHeight;
  ctx.fillStyle="#050505";
  ctx.fillRect(0,0,W,H);

  const base=Math.max(W/art.width,H/art.height);
  const scale=base*cam.z;
  const dx=W/2-cam.x*art.width*scale;
  const dy=H/2-cam.y*art.height*scale;

  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(art,dx,dy,art.width*scale,art.height*scale);

  const vignette=ctx.createRadialGradient(
    W/2,H/2,Math.min(W,H)*.18,
    W/2,H/2,Math.max(W,H)*.78
  );
  vignette.addColorStop(0,"rgba(0,0,0,0)");
  vignette.addColorStop(1,"rgba(0,0,0,.32)");
  ctx.fillStyle=vignette;
  ctx.fillRect(0,0,W,H);
}

function clearCaption(){
  if(!caption.innerHTML) return;
  [...caption.querySelectorAll("p")].forEach(p=>p.classList.remove("show"));
  setTimeout(()=>caption.innerHTML="",850);
  lastCaptionKey="";
}

function showSceneLines(lines,local,hold){
  const slot=hold/lines.length;
  const visibleIndex=Math.min(lines.length-1,Math.floor(local/slot));
  const key=lines.join("|")+"#"+visibleIndex;
  if(key===lastCaptionKey) return;
  lastCaptionKey=key;

  caption.innerHTML=lines.map(x=>`<p>${x}</p>`).join("");
  const ps=[...caption.querySelectorAll("p")];
  requestAnimationFrame(()=>{
    ps.forEach((p,i)=>p.classList.toggle("show",i===visibleIndex));
  });
}

function startMusic2(globalTime){
  music2StartGlobal=globalTime;
  music2.pause();
  music2.currentTime=0;
  music2.muted=false;
  music2.volume=.54;

  const tryPlayMusic2=()=>{
    music2.play().catch(()=>{
      setTimeout(()=>music2.play().catch(()=>{}),250);
    });
  };

  if(music2.readyState>=2){
    tryPlayMusic2();
  }else{
    music2.addEventListener("canplay",tryPlayMusic2,{once:true});
    music2.load();
  }
}

function fade(audio,a,b,p){
  p=Math.max(0,Math.min(1,p));
  const shaped=1-Math.pow(1-p,2.35);
  audio.volume=mix(a,b,shaped);
}

function timeline(t){
  clock.textContent=fmt(t);
  let cursor=0;

  // Title
  if(t<TITLE){
    titleCard.classList.remove("hidden");
    shade.classList.remove("visible");
    drawCamera(points.full);
    return;
  }
  cursor+=TITLE;
  titleCard.classList.add("hidden");

  // Whole painting
  if(t<cursor+FULL_FRESCO){
    shade.classList.remove("visible");
    clearCaption();
    drawCamera(points.full);
    return;
  }
  cursor+=FULL_FRESCO;

  // Continuous journey through the painting
  let previous=points.full;

  for(let i=0;i<scenes.length;i++){
    const scene=scenes[i];

    if(t<cursor+scene.travel){
      const raw=(t-cursor)/scene.travel;
      const p=motionEase(scene.ease,raw);
      // Sur les deux trajets sensibles (porte et Phénix), le léger
      // « breathing » décroît progressivement durant les 25 % finaux
      // et atteint exactement zéro avant l’arrêt de la caméra.
      const isSensitiveArrival=(i===2 || i===6);
      const fadeOut=isSensitiveArrival
        ? (raw<0.75 ? 1 : 1-smooth((raw-0.75)/0.25))
        : 1;
      const breathing=settle(raw)*fadeOut;
      drawCamera({
        x:mix(previous.x,scene.point.x,p),
        y:mix(previous.y,scene.point.y,p)-breathing,
        z:mix(previous.z,scene.point.z,p)*(1+breathing)
      });
      shade.classList.remove("visible");
      clearCaption();
      return;
    }
    cursor+=scene.travel;

    if(t<cursor+scene.hold){
      drawCamera(scene.point);
      shade.classList.add("visible");
      showSceneLines(scene.lines,t-cursor,scene.hold);
      return;
    }
    cursor+=scene.hold;
    previous=scene.point;
  }

  // The complete Phoenix text has finished. The Pavane now fades gently
  // while the camera remains on the Phoenix.
  if(t<cursor+PAVANE_FADE){
    drawCamera(points.phoenix);
    shade.classList.remove("visible");
    clearCaption();
    fade(music1,.48,0,(t-cursor)/PAVANE_FADE);
    return;
  }
  cursor+=PAVANE_FADE;

  // The second music begins on the Phoenix. The full fresco never returns.
  if(music2StartGlobal===0){
    music1.pause();
    startMusic2(t);
  }
  const m2=t-music2StartGlobal;

  // Phoenix remains present until the first call; subtle camera approach only.
 if(m2<FLOW_START_M2+flowDuration){
  if(mode!=="flow"){
    mode="flow";
    flowVideo.classList.add("visible");
    flowVideo.muted=true;
    flowVideo.pause();
    flowVideo.currentTime=0;

    const tryPlayFlow=()=>{
      flowVideo.play().catch(()=>{
        setTimeout(()=>flowVideo.play().catch(()=>{}),250);
      });
    };

    if(flowVideo.readyState>=2){
      tryPlayFlow();
    }else{
      flowVideo.addEventListener("canplay",tryPlayFlow,{once:true});
      flowVideo.load();
    }
  }
  return;
}

  // Flow begins automatically before the first musical call.
  if(m2<FLOW_START_M2+flowDuration){
    if(mode!=="flow"){
      mode="flow";
      flowVideo.classList.add("visible");
      flowVideo.currentTime=0;
      flowVideo.play().catch(()=>{});
    }
    return;
  }

  // Hold the last open poppy image: no added picture over it.
  if(m2<QUOTE_START_M2){
    if(mode!=="flowHold"){
      mode="flowHold";
      flowVideo.pause();
      flowVideo.currentTime=Math.max(0,flowVideo.duration-.035);
      flowVideo.classList.add("visible");
    }
    return;
  }

  // A single elegant quotation on black.
  if(m2<CREDITS_START_M2){
    if(mode!=="quote"){
      mode="quote";
      flowVideo.pause();
      flowVideo.classList.remove("visible");
      credits.classList.remove("visible");
      quoteCard.classList.add("visible");
      quoteLines.forEach(x=>x.classList.remove("show"));
      quoteAuthor.classList.remove("show");
    }
    const q=m2-QUOTE_START_M2;
    quoteLines.forEach((line,i)=>{
      line.classList.toggle("show",q>=1.2+i*2.15);
    });
    quoteAuthor.classList.toggle("show",q>=12.2);
    return;
  }

  // The second cry brings in the credits. No return to the painting.
  if(m2<CREDITS_START_M2+CREDITS_DURATION){
    if(mode!=="credits"){
      mode="credits";
      flowVideo.pause();
      flowVideo.classList.remove("visible");
      quoteCard.classList.remove("visible");
      credits.classList.add("visible");
    }
    fade(music2,.54,0,(m2-CREDITS_START_M2)/CREDITS_DURATION);
    return;
  }

  music2.volume=0;
  music2.pause();
  credits.classList.add("visible");
  pauseFilm();
}

function currentTime(){
  return paused?pausedAt:(performance.now()-startPerf)/1000;
}

function frame(){
  if(!started||paused)return;
  timeline(currentTime());
  raf=requestAnimationFrame(frame);
}

function startFilm(){
  if(started&&paused){
    paused=false;
    startPerf=performance.now()-pausedAt*1000;
    if(music2StartGlobal>0) music2.play().catch(()=>{});
    else music1.play().catch(()=>{});
    if(mode==="flow") flowVideo.play().catch(()=>{});
    pauseButton.textContent="❚❚";
    frame();
    return;
  }
  if(started)return;

 started=true;
paused=false;
startButton.classList.add("hidden");
startPerf=performance.now();

// Prépare Flow et la deuxième musique dès le clic initial.
flowVideo.muted=true;
flowVideo.load();
flowVideo.play()
  .then(()=>{
    flowVideo.pause();
    flowVideo.currentTime=0;
  })
  .catch(()=>{});

music2.muted=true;
music2.volume=0;
music2.load();
music2.play()
  .then(()=>{
    music2.pause();
    music2.currentTime=0;
    music2.muted=false;
    music2.volume=.54;
  })
  .catch(()=>{
    music2.muted=false;
    music2.volume=.54;
  });

music1.currentTime=0;
music1.volume=.48;
music1.play().catch(()=>{});

timeline(0);
frame();
}

function pauseFilm(){
  if(!started)return;
  paused=true;
  pausedAt=currentTime();
  cancelAnimationFrame(raf);
  music1.pause();
  music2.pause();
  flowVideo.pause();
  pauseButton.textContent="▶";
}

function restart(){
  cancelAnimationFrame(raf);
  started=false;paused=false;pausedAt=0;music2StartGlobal=0;mode="";
  lastCaptionKey="";
  music1.pause();music2.pause();flowVideo.pause();
  music1.currentTime=0;music2.currentTime=0;flowVideo.currentTime=0;
  music1.volume=.48;music2.volume=.54;
  titleCard.classList.remove("hidden");
  shade.classList.remove("visible");
  caption.innerHTML="";
  flowVideo.classList.remove("visible");
  quoteCard.classList.remove("visible");
  credits.classList.remove("visible");
  quoteLines.forEach(x=>x.classList.remove("show"));
  quoteAuthor.classList.remove("show");
  startButton.classList.remove("hidden");
  pauseButton.textContent="❚❚";
  clock.textContent="0:00";
  drawCamera(points.full);
}

flowVideo.addEventListener("loadedmetadata",()=>{
  if(Number.isFinite(flowVideo.duration)&&flowVideo.duration>0){
    flowDuration=flowVideo.duration;
  }
});

startButton.addEventListener("click",startFilm);
pauseButton.addEventListener("click",()=>paused?startFilm():pauseFilm());
restartButton.addEventListener("click",restart);

art.onload=()=>{
  resize();
  drawCamera(points.full);
};
})();
