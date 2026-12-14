const $ = id => document.getElementById(id);
const show = id => { document.querySelectorAll(".screen").forEach(s => s.classList.toggle("on", s.id === id)); autoFit(); };

// ---- Fit everything on any laptop/PC screen: the 1280x800 stage scales to the window,
// and any screen whose content is still too tall is shrunk to fit (no scrolling) ----
function fitStage(){
  const s = Math.min(innerWidth / 1280, innerHeight / 800);
  document.documentElement.style.setProperty("--s", s);
}
function autoFit(){
  if(typeof document.querySelector !== "function") return;
  const el = document.querySelector(".screen.on"); if(!el) return;
  el.style.zoom = 1;
  const need = el.scrollHeight, have = el.clientHeight;
  if(need > have + 1) el.style.zoom = Math.max(0.5, have / need);
}
if(typeof window !== "undefined" && window.addEventListener){
  fitStage();
  window.addEventListener("resize", () => { fitStage(); autoFit(); });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(autoFit);
}
const MIN_ACC = 0.6;
let G = null, raf = 0, recent = [], runId = 0;

// ---------- Feedback ----------
const spriteCache = {};
function pixelSprite(e, n = 16){
  const key = e + n; if(spriteCache[key]) return spriteCache[key];
  try{
    const c = document.createElement("canvas"); c.width = c.height = n;
    const x = c.getContext("2d");
    if(e === "🪙"){
      const r = n/2, px = (col, rad) => { x.fillStyle = col; x.beginPath(); x.arc(r, r, rad, 0, 7); x.fill(); };
      px("#7a4a00", r - 1); px("#e8b030", r - 2.5); px("#ffd966", r - 4.5); px("#e8b030", r - 5.5);
      x.fillStyle = "#b57f14"; x.fillRect(r - n/12, r - n/4, n/6, n/2);
      const d = x.getImageData(0, 0, n, n); for(let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0; x.putImageData(d, 0, 0);
      return spriteCache[key] = `<img class="spr" src="${c.toDataURL()}" alt="">`;
    }
    x.font = (n - 2) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(e, n/2, n/2 + 1);
    const d = x.getImageData(0, 0, n, n);
    for(let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0;
    x.putImageData(d, 0, 0);
    return spriteCache[key] = `<img class="spr" src="${c.toDataURL()}" alt="">`;
  }catch(err){ return e; }
}

// ---- Item icons (your animated GIFs in "powerup & shop/").
// emoji -> [animation name, file to try first, then fallbacks...]. If none load, the pixel emoji is shown. ----
const ICONS = {
  "✨":["gold","golden words.gif","golden_words.gif","golden words.webp"],
  "🗡":["dmg30","30% damage.gif","30__damage.gif","30% damage.webp"],
  "🪓":["dmg15","15% damage.gif","15__damage.gif","15% damage.jpg"],
  "⏱":["time","time.gif","time.jpg"],
  "🔥":["fury","fury scroll.gif","fury_scroll.gif","fury scroll.jpg"],
  "🧪":["potion","red potion.gif","red_potion.gif","red potion.webp"],
  "🎲":["mystery","mystery.gif","mystery.png","golden_words.gif"],
  "❄":["freeze","freeze.gif","freeze.avif"],
  "💣":["bomb","bomb.gif"],
  "🛡":["shield","shield (powerup).gif","shield__powerup_.gif","shield (powerup).jpg"],
  "💚":["heart","heart.gif"], "❤":["heart","heart.gif"],
  "🪙":["coin","coin.gif"]
};
function sprite(e, n = 16){
  const ic = ICONS[e.replace(/\uFE0F/g, "")];
  if(!ic) return pixelSprite(e, n);
  const files = ic.slice(1);
  const tries = [...files.map(f => encodeURI(PATHS.icon + f)), ...files.map(f => encodeURI(f))];   // "powerup & shop/" first, then the main folder
  return `<img class="spr" data-ico="${ic[0]}" src="${tries[0]}" data-alt="${tries.slice(1).join("|")}" alt="" onerror="icoErr(this,'${e}')">`;
}
function icoErr(img, e){
  if(img.dataset.alt){
    const parts = img.dataset.alt.split("|"), a = parts.shift();
    if(parts.length) img.dataset.alt = parts.join("|"); else delete img.dataset.alt;
    img.src = a; return;
  }
  const inline = img.classList.contains("emo");   // an emoji inside text must stay inline when the icon file is missing
  img.outerHTML = inline ? pixelSprite(e).replace('class="spr"', 'class="emo"') : pixelSprite(e);
}

// Where your image files live. "" = same folder as index.html. Example: hero:"class/"
const PATHS = { bg:"", hero:"", enemy:"", icon:"powerup & shop/" };

// Animated character image. If the file is missing, an emoji is shown instead.
// List the GIFs whose art ALREADY faces LEFT (as drawn). Everything else is assumed to face right.
// The game flips each sprite so heroes (left side) face right and enemies (right side) face left.
const FACES_LEFT = ["guard.gif", "guard.png"];   // the guard is drawn with its sword on the left, toward the hero
// Choices made in the "Sprite setup" screen are saved in the browser and win over the list above
let FLIPS = {};
try{ FLIPS = JSON.parse(localStorage.getItem("keystrikeFlips") || "{}"); }catch(e){}

function fig(file, emoji, onRight = false, alt = ""){
  const name = file.split("/").pop();
  const drawnLeft = FLIPS[name] ?? FACES_LEFT.includes(name);
  const flip = drawnLeft !== onRight ? -1 : 1;
  return `<img class="fig" style="--flip:${flip}" src="${encodeURI(file)}"${[].concat(alt || []).length ? ` data-alt="${[].concat(alt).map(encodeURI).join("|")}"` : ""} alt="" onerror="figErr(this,'${emoji}')">`;
}
// Enemy files are looked up in their realm folder first, then in the main folder. Heroes: main folder, then "class/".
function enemyFig(R, gif, emoji){ return fig(PATHS.enemy + R.folder + "/" + gif, emoji, true, PATHS.enemy + gif); }
function heroFig(gif, emoji, onRight = false){ return fig(PATHS.hero + gif, emoji, onRight, "class/" + gif); }

function figErr(img, e){
  if(img.dataset.alt){
    const parts = img.dataset.alt.split("|"), a = parts.shift();
    if(parts.length) img.dataset.alt = parts.join("|"); else delete img.dataset.alt;
    img.src = a; return;
  } const s = document.createElement("span"); s.className = "fig fb"; s.textContent = e; img.replaceWith(s); }

// Restart a CSS animation class (hit, atk, enter)
function play(el, cls){ el.classList.remove("hit","atk","enter"); void el.offsetWidth; el.classList.add(cls); }

const bgUrl = f => `url("${encodeURI(PATHS.bg + f)}")`;
function setScene(R, boss){
  $("scene").style.backgroundImage = boss ? `${bgUrl(R.bossImg)}, ${bgUrl(R.bgImg)}` : bgUrl(R.bgImg);
}
function setBg(R, boss){
  const img = boss ? `${bgUrl(R.bossImg)}, ${bgUrl(R.bgImg)}` : bgUrl(R.bgImg);
  document.body.style.setProperty("--bgimg", `linear-gradient(rgba(20,12,8,.5),rgba(20,12,8,.5)), ${img}`);
  document.body.style.setProperty("--rc", R.color);
}
function clearBg(){ document.body.style.removeProperty("--bgimg"); }

function setMsg(t){ $("msg").textContent = t; if(NET.on && NET.host) NET.send({t:"msg", text:t}); }
function bigPop(text, cls, local){
  if(NET.on && NET.host && !local) NET.send({t:"big", text, cls});
  const el = document.createElement("div"); el.className = "big " + cls; el.textContent = text;
  $("scene").appendChild(el); setTimeout(() => el.remove(), 1100);
}

// One-time tips: each shows the first time the situation happens
let TIPS = {};
try{ TIPS = JSON.parse(localStorage.getItem("keystrikeTips") || "{}"); }catch(e){}
function tip(key, text){
  if(TIPS[key]) return; TIPS[key] = 1;
  try{ localStorage.setItem("keystrikeTips", JSON.stringify(TIPS)); }catch(e){}
  const t = $("tip"); t.textContent = "Tip: " + text; t.classList.add("on");
  setTimeout(() => t.classList.remove("on"), 7000);
}

function shake(el){ el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }

function bossDmg(){ return Math.round((8 + G.level*1.2) * (G.p[1].mega ? 1.4 : G.p[1].boss ? 1.2 : 1)); }
const oneOf = arr => arr[Math.floor(Math.random() * arr.length)];

// Random word from a list, avoiding the last few used
function fresh(list){
  let w, tries = 0;
  do { w = oneOf(list); tries++; } while(recent.includes(w) && tries < 20);
  recent.push(w); if(recent.length > 8) recent.shift();
  return w;
}

// Words are themed to the realm. Short and common first, longer later. No long sentences.
function pick(tier){
  const g = G || {level:1};
  const R = g.adv ? REALMS[g.realm] : g.mode === "pvp" ? REALMS[g.realm || 0] : REALMS[Math.floor((g.level - 1) / 5) % REALMS.length];
  if(g.adv){
    // Adventure: each realm gets a bit harder than the last
    const pools = [R.easy, [...R.easy, ...R.mid], R.mid, [...R.mid, ...R.mid, ...R.hard], [...R.mid, ...R.hard]];
    if(g.kind === "boss" && Math.random() < 0.3) return fresh(R.easy) + " " + fresh(R.easy);
    return fresh(pools[g.realm]);
  }
  if(tier === 0) return fresh(R.easy);
  if(tier === 1) return fresh(R.mid);
  if(tier === 2) return fresh(R.hard);
  if(tier === 3) return fresh(R.easy) + " " + fresh(R.mid);
  if(tier === 4) return fresh(R.mid) + " " + fresh(R.mid);
  return fresh(R.mid) + " " + fresh(R.hard);   // level 11+ keeps getting harder
}

const POWERS = {
  freeze:{icon:"❄️",name:"Freeze"},
  bomb:{icon:"💣",name:"Bomb"},
  heal:{icon:"💚",name:"Heal"},
  shield:{icon:"🛡️",name:"Shield"}
};

function award(i){
  const p = G.p[i];
  if(p.inv.length >= 3) return "(power-up slots full)";
  const k = oneOf(Object.keys(POWERS)); p.inv.push(k);
  tip("power", "Use power-ups with the number keys 1, 2, 3 while typing, or click them.");
  return `✨ Got ${POWERS[k].icon} ${POWERS[k].name}!`;
}

function usePower(i, slot){
  if(!G || G.busy) return;
  const p = G.p[i], k = p.inv[slot];
  if(!k || p.locked) return;
  p.inv.splice(slot, 1);
  const before = p.hp;
  let text = "";
  if(k==="heal"){ p.hp = Math.min(p.max, p.hp + 25); text = `${p.name} healed 25 HP! 💚` + (p.poison ? " Poison cured!" : ""); p.poison = 0; }
  if(k==="shield"){ p.shield = true; text = `${p.name} raised a shield! 🛡️`; }
  if(k==="bomb"){ p.bomb = true; text = `${p.name}’s next hit does double damage! 💣`; }
  if(k==="freeze"){
    if(G.mode==="single"){ G.tLimit += 4; text = "Time frozen: +4 seconds! ❄️"; }
    else {
      const ms = p.fz || 2000, o = 1-i, sec = ms/1000;
      text = `${G.p[o].name} is frozen for ${sec} seconds! ❄️`;
      if(NET.on){ if(o === 0) freezeLocal(ms); else NET.send({t:"fz", ms}); }
      else { const r = G.round, inp = $("i"+o); inp.disabled = true;
        setTimeout(() => { if(G.round===r && !G.busy && !G.p[o].locked) inp.disabled = false; }, ms); }
    }
  }
  setMsg(text); draw();
  if(G.mode === "single" && (k === "heal" || k === "bomb" || k === "freeze")) powerFx(k, i, p.hp - before);
}

// Boss AI: sometimes uses its own power-up at the start of a round
function bossMove(){
  const b = G.p[1];
  if(Math.random() > (b.mega ? 0.6 : 0.4)) return "";
  const m = oneOf(["shield","heal","rage","steal","poison"]);
  if(m==="shield" && !b.shield){ b.shield = true; return "🛡️ The boss raised a shield!"; }
  if(m==="heal"){ b.hp = Math.min(b.max, b.hp + Math.round(b.max*0.1)); return "💚 The boss healed itself!"; }
  if(m==="rage"){ b.rage = true; return "💢 The boss is enraged: its next hit does 30% more damage!"; }
  if(m==="steal"){ G.tLimit *= 0.8; return "⏳ The boss stole some of your time!"; }
  if(m==="poison" && G.p[0].poison === 0){ G.p[0].poison = 3; tip("poison", "Poison costs 3 HP each round. A Heal power-up or a campfire cures it."); return "☠️ The boss poisoned you: −3 HP at the end of the next 3 rounds! (Heal cures it)"; }
  return "";
}

// Royal guards stand beside the King. Art: guard.png (static), animated with CSS.
function guardImg(isNew){
  const R = REALMS[4];
  return fig(PATHS.enemy + R.folder + "/guard.gif", "💂", true, [PATHS.enemy + "guard.gif", PATHS.enemy + R.folder + "/guard.png", PATHS.enemy + "guard.png"]).replace('class="fig"', `class="fig guard${isNew ? " in" : ""}"`);
}
function renderGuards(summoned){
  const f = $("f1"); f.querySelectorAll(".guard").forEach(g => g.remove());
  const n = G.p[1].guards || 0;
  for(let i = 0; i < n; i++) f.insertAdjacentHTML("afterbegin", guardImg(summoned && i === n - 1));
}
// A glowing bubble shows around anyone who has a shield; it shatters when it blocks a hit
function shieldBreak(i, gold){
  const el = document.createElement("span"); el.className = "sbreak" + (gold ? " gold" : "");
  $("f"+i).appendChild(el); setTimeout(() => el.remove(), 500);
}

function guardDown(){
  const gs = $("f1").querySelectorAll(".guard"), g = gs[gs.length - 1];
  if(g){ g.classList.add("dying"); setTimeout(() => renderGuards(false), 450); }
}

// Boss signature ability, checked at the start of every round
function bossSig(){
  const b = G.p[1];
  if(G.mode !== "single" || !b.boss) return "";
  if(b.sig === "regrow"){ const h = Math.round(b.max * 0.04), before = b.hp; b.hp = Math.min(b.max, b.hp + h); if(b.hp > before) sigFx("regrow", b.hp - before); return `🌿 The Treant regrows +${h} HP.`; }
  if(b.sig === "flash" && b.rounds % 3 === 0){
    const inp = $("i0"), r = G.round; inp.disabled = true; sigFx("flash");
    setTimeout(() => { if(G.round === r && !G.busy){ inp.disabled = false; inp.focus(); } }, 1200);
    return "❄️ Flash freeze! Your typing box is frozen for a moment.";
  }
  if(b.sig === "guard" && b.rounds % 3 === 0 && (b.guards || 0) < 2){
    b.guards = (b.guards || 0) + 1; renderGuards(true); bigPop("SHIELD RAISED!", "gold");
    const f = $("f1"); f.classList.add("forming"); setTimeout(() => f.classList.remove("forming"), 650);
    return "💂 A royal guard raises a shield around the king!";
  }
  return "";
}

// ---------- Adventure mode ----------
const REALMS = [
  {name:"Whispering Forest", folder:"whispering forest", icon:"🌲", color:"#3f6b4f", bgImg:"whispering forest.png", bossImg:"boss_backgrounds/boss_whispering forest.png",
   enemies:["🐗","🐺","🦇","🕷️"], names:["Wild Boar","Wolf","Bat","Spider"], gifs:["boar.gif","wolf.gif","bat.gif","spider.gif"],
   boss:"🌳 Elder Treant", bossIcon:"🌳", bossGif:"treant.gif",
   intro:"Moss-covered trees whisper stolen words. The Elder Treant guards the first Lost Word.",
   words:"leaf moss oak vine fern acorn root bark branch thorn mushroom".split(" ")},
  {name:"Burning Desert", folder:"burning desert", icon:"🏜️", color:"#a8741a", bgImg:"burning desert.png", bossImg:"boss_backgrounds/boss_burning desert.png",
   enemies:["🦂","🐍","🐫","🦎"], names:["Scorpion","Snake","Camel","Lizard"], gifs:["scorpion.gif","snake.gif","camel.gif","lizard.gif"],
   boss:"🏺 Sand Pharaoh", bossIcon:"🏺", bossGif:"pharaoh.gif",
   intro:"Heat shimmers over endless dunes. The Sand Pharaoh buried the second Lost Word.",
   words:"dune sand cactus oasis mirage scorpion dust pyramid camel desert".split(" ")},
  {name:"Frozen Cave", folder:"frozen cave", icon:"❄️", color:"#2f6f86", bgImg:"frozen cave.png", bossImg:"boss_backgrounds/boss_frozen cave.png",
   enemies:["🐧","🐻‍❄️","🦊","⛄"], names:["Penguin","Polar Bear","Arctic Fox","Snowman"], gifs:["penguin.gif","polar bear.gif","arctic fox.gif","snowman.gif"],
   boss:"🧊 Frost Giant", bossIcon:"🧊", bossGif:"frost giant.gif",
   intro:"Your breath turns to frost. The Frost Giant has frozen the third Lost Word in ice.",
   words:"ice snow frost glacier chill blizzard crystal freeze icicle winter".split(" ")},
  {name:"Volcano Keep", folder:"volcano keep", icon:"🌋", color:"#b0432a", bgImg:"volcano keep.webp", bossImg:"boss_backgrounds/boss_volcano keep.jpg",
   enemies:["🔥","🪨","😈","🗿"], names:["Fire Sprite","Lava Rock","Fire Demon","Fire Golem"], gifs:["fire.gif","lava rock.gif","fire demon.gif","fire golem.gif"],
   boss:"🐲 Lava Dragon", bossIcon:"🐲", bossGif:"lava dragon.gif",
   intro:"Rivers of lava light the path. The Lava Dragon burns the fourth Lost Word.",
   words:"lava ember flame magma ash volcano smoke inferno spark blaze".split(" ")},
  {name:"Dark Castle", folder:"dark castle", icon:"🏰", color:"#6a4c93", bgImg:"dark castle.jpg", bossImg:"boss_backgrounds/boss_dark castle.avif",
   enemies:["👻","🧟","🧛","🗿"], names:["Ghost","Zombie","Vampire","Gargoyle"], gifs:["ghost.gif","zombie.gif","vampire.gif","gargoyle.gif"],
   boss:"👑 Medieval King", bossIcon:"👑", bossGif:"medieval king.gif",
   intro:"The Medieval King, the true Word Thief, waits on his throne with the last Lost Word. End this.",
   words:"tower throne shadow dungeon crown knight curse ghost moat gate".split(" ")}
];
REALMS[0].phrases = ["moss grows on the old oak","the wolf hunts at dusk","follow the winding root path","whispers hide in the leaves"];
REALMS[1].phrases = ["the sun burns the sand","a mirage dances on the dunes","the scorpion waits in the shade","ancient kings sleep below"];
REALMS[2].phrases = ["frost bites at the cold wind","the glacier groans and cracks","snow covers every footprint","ice sings in the dark cave"];
REALMS[3].phrases = ["lava rivers light the cave","embers rise from the keep","the volcano roars awake","ash falls like gray snow"];
REALMS[4].phrases = ["the king guards the last word","shadows walk the empty halls","the old castle never sleeps","break the curse and take the crown"];
// Each realm has its own "weather" that hides letters (same rules as fog: first, last and every 3rd letter stay visible)
Object.assign(REALMS[0], {wx:{key:"leaf", name:"LEAF STORM", icon:"🍃", msg:"🍃 Leaf storm! Whirling leaves hide some letters.", tip:"A leaf storm hides some letters until you type them. The first, last and every third letter stay visible."}});
Object.assign(REALMS[1], {wx:{key:"sand", name:"SANDSTORM", icon:"🌪️", msg:"🌪️ Sandstorm! Blowing sand hides some letters.", tip:"A sandstorm hides some letters until you type them. The first, last and every third letter stay visible."}});
Object.assign(REALMS[2], {wx:{key:"snow", name:"BLIZZARD", icon:"🌨️", msg:"🌨️ Blizzard! Driving snow hides some letters.", tip:"A blizzard hides some letters until you type them. The first, last and every third letter stay visible."}});
Object.assign(REALMS[3], {wx:{key:"ash", name:"ASH CLOUD", icon:"🌋", msg:"🌋 Ash cloud! Falling ash hides some letters.", tip:"An ash cloud hides some letters until you type them. The first, last and every third letter stay visible."}});
Object.assign(REALMS[4], {wx:{key:"fog", name:"FOG", icon:"🌫️", msg:"🌫️ Fog! Some letters are hidden.", tip:"Fog hides some letters until you type them. The first, last and every third letter stay visible."}});
REALMS[3].bossScale = 1.35;   // the Lava Dragon is drawn bigger
const curRealm = () => G.adv ? REALMS[G.realm] : G.mode === "pvp" ? REALMS[G.realm || 0] : REALMS[Math.floor((G.level - 1) / 5) % REALMS.length];
// Enemy personalities (order matches each realm's enemy list)
const TRAITS = {
  normal:{time:1, dmg:1, label:""},
  fast:{time:0.8, dmg:0.8, label:"Quick"},
  heavy:{time:1.3, dmg:1.6, label:"Heavy"},
  poison:{time:1, dmg:0.9, label:"Venom"},
  drain:{time:1, dmg:0.9, label:"Drain"}
};
REALMS[0].traits = ["heavy","fast","drain","poison"];
REALMS[1].traits = ["poison","poison","heavy","fast"];
REALMS[2].traits = ["fast","heavy","fast","drain"];
REALMS[3].traits = ["fast","heavy","poison","heavy"];
REALMS[4].traits = ["fast","heavy","drain","heavy"];
// Themed word lists (easy 3-5 letters, mid 5-7, hard 7-10)
Object.assign(REALMS[0], {easy:"leaf moss oak vine fern root bark tree wood seed bush twig pine owl fox nest bee deer".split(" "), mid:"acorn branch forest thorns meadow willow cedar clover flower sprout lichen hollow berry".split(" "), hard:"woodland evergreen blossom wildflower mushroom toadstool rainforest treetop".split(" ")});
Object.assign(REALMS[1], {easy:"sun sand dune heat dust rock camel oasis snake palm hot dry cave tomb sky wind".split(" "), mid:"cactus mirage canyon desert temple pharaoh sphinx caravan sunset thirst ruins".split(" "), hard:"pyramid scorpion sandstone sandstorm wasteland treasure scorching quicksand".split(" ")});
Object.assign(REALMS[2], {easy:"ice snow cold frost fog wind hail bear fox seal igloo chill sled cave".split(" "), mid:"arctic freeze shiver winter frozen icicle tundra penguin mammoth glacier snowy".split(" "), hard:"blizzard avalanche snowflake snowstorm permafrost frostbite hailstorm".split(" ")});
Object.assign(REALMS[3], {easy:"lava fire ash heat hot ember smoke rock coal flame burn glow spark".split(" "), mid:"magma crater molten blaze scorch sulfur cinder forge dragon volcano".split(" "), hard:"obsidian eruption inferno fireball wildfire brimstone scorching".split(" ")});
Object.assign(REALMS[4], {easy:"king gate moat wall bell tower crown ghost bone sword lord duke".split(" "), mid:"shield knight throne dungeon castle banner armor dagger curse guard".split(" "), hard:"kingdom fortress gargoyle skeleton drawbridge sorcerer cathedral".split(" ")});

// Each realm's boss has its own signature ability
Object.assign(REALMS[0], {sig:"regrow", sigLabel:"Regrowth", sigTip:"The Elder Treant regrows 4% of its HP every round. Don't drag the fight out."});
Object.assign(REALMS[1], {sig:"curse", sigLabel:"Curse", sigTip:"The Sand Pharaoh curses your words: Mirror rounds (type the word BACKWARDS) happen far more often. They give +50% damage and +1.5 seconds."});
Object.assign(REALMS[2], {sig:"flash", sigLabel:"Flash Freeze", sigTip:"The Frost Giant freezes your typing box for a moment every 3rd round. Use that time to get ready."});
Object.assign(REALMS[3], {sig:"phase", sigLabel:"Dragonfire", sigTip:"The Lava Dragon becomes enraged at half HP: it gives you less time per word and hits harder."});
Object.assign(REALMS[4], {sig:"guard", sigLabel:"Royal Guard", sigTip:"Every 3rd round a royal guard raises a shield around the Medieval King (2 at most). Each shield absorbs one of your hits, and each guard makes the King hit 25% harder."});
const NODES = {
  fight:{icon:"⚔️", name:"Fight", desc:"A normal enemy. Earn gold."},
  elite:{icon:"💀", name:"Elite", desc:"Tougher enemy. Drops gold and a power-up."},
  camp:{icon:"🏕️", name:"Campfire", desc:"Rest and recover 30 HP."},
  chest:{icon:"🎁", name:"Chest", desc:"A free power-up. Might be trapped."},
  shop:{icon:"🛒", name:"Shop", desc:"Spend gold on upgrades."}
};

function showMap(title, text, opts, cards){
  const p = G.p[0], R = REALMS[G.realm];
  setBg(R);
  const realms = REALMS.map((r,i) => `<span class="rm ${i < G.realm ? "done" : i === G.realm ? "cur" : ""}" title="${r.name}">${sprite(r.icon)}</span>`).join('<i class="ln"></i>');
  const stages = [0,1,2,3].map(s => `<span class="st ${s < G.step ? "done" : s === G.step ? "cur" : ""}">${s === 3 ? "👑" : s + 1}</span>`).join('<i class="ln"></i>');
  const inv = p.inv.length ? p.inv.map(k => sprite(POWERS[k].icon)).join("") : "no power-ups";
  $("mapBox").innerHTML = `<div class="banner"><div class="bi">${sprite(R.icon)}</div><div><div class="bn">${R.name}</div><div class="bs">Lost Words recovered: ${G.realm} of ${REALMS.length}</div></div></div>
    <div class="track">${realms}</div><div class="track sm">${stages}</div>
    <div class="status"><div class="hpm"><i style="width:${p.hp/p.max*100}%"></i></div><span>❤️ ${p.hp}/${p.max}</span><span>🪙 ${G.coins}</span>${G.dmgmult > 1 ? `<span>⚔️ +${Math.round((G.dmgmult - 1) * 100)}% damage</span>` : ""}<span>${inv}</span></div>
    <h2>${title}</h2><p>${text}</p>
    <div class="choices ${cards ? "cards" : ""}">` + opts.map((o,i) => o.icon
      ? `<button class="card ${o.type}" data-o="${i}"><span class="ci">${o.fig || sprite(o.icon)}</span><b>${o.name}</b><small>${o.desc}</small></button>`
      : `<button data-o="${i}" class="${i ? "alt" : ""}">${o.label}</button>`).join("") + `</div>`;
  $("mapBox").onclick = e => { const b = e.target.closest("button"); if(b) opts[+b.dataset.o].fn(); };
  show("map");
}

function story(){
  const R = REALMS[G.realm];
  const pro = G.realm === 0 && G.level === 1 ? "The Word Thief has stolen the Lost Words that give every language its power. Cross five realms, beat each guardian, and win them back.<br><br>" : "";
  showMap("A new realm", pro + R.intro, [{label:"Enter the realm", fn:choosePath}]);
}

function choosePath(){
  const R = REALMS[G.realm];
  if(G.step >= 3) return showMap("The guardian awaits", "Your power-ups and upgrades come with you into the fight.",
    [{icon:"👑", type:"boss", name:"Face the guardian", desc:R.boss, fn:() => fight("boss")}], true);
  const pool = ["fight","fight","elite","camp","chest","shop"];
  const a = oneOf(pool); let b; do { b = oneOf(pool); } while(b === a);
  if(G.step === 0 && a !== "fight" && b !== "fight") b = "fight";
  showMap("Choose your path", "Two paths lie ahead.", [a,b].map(t => ({icon:NODES[t].icon, type:t, name:NODES[t].name, desc:NODES[t].desc, fn:() => enter(t)})), true);
}

function enter(type){
  const p = G.p[0], cont = [{label:"Continue", fn:choosePath}];
  if(type === "fight" || type === "elite") return fight(type);
  G.step++;
  if(type === "camp"){ p.hp = Math.min(p.max, p.hp + 30); p.poison = 0; return showMap("🏕️ Campfire", "You rest by the fire and recover 30 HP.", cont); }
  if(type === "chest"){
    if(Math.random() < 0.25){ p.hp = Math.max(1, p.hp - 10); return showMap("🎁 Trapped chest!", "It was a trap. You lose 10 HP.", cont); }
    return showMap("🎁 Chest", "You found a power-up! " + award(0), cont);
  }
  G.stock = rollStock(); shop();
}

const SHOP_POOL = [
  {icon:"💚", name:"Heal power-up", base:20, pw:"heal"},
  {icon:"🛡️", name:"Shield power-up", base:25, pw:"shield"},
  {icon:"💣", name:"Bomb power-up", base:25, pw:"bomb"},
  {icon:"❄️", name:"Freeze power-up", base:20, pw:"freeze"},
  {icon:"🎲", name:"Mystery power-up", base:15, pw:"?"},
  {icon:"🧪", name:"Potion: heal 30 HP now", base:25, fn:p => { p.hp = Math.min(p.max, p.hp + 30); p.poison = 0; }},
  {icon:"🔥", name:"Fury scroll: next 2 hits do double", base:35, fn:p => { p.fury = 2; }},
  {icon:"❤️", name:"+15 max HP", base:30, fn:p => { p.max += 15; p.hp += 15; }},
  {icon:"⏱️", name:"+10% time on every word", base:40, fn:() => { G.tbonus += 0.1; }},
  {icon:"🪓", name:"+15% damage", base:40, fn:() => { G.dmgmult = Math.min(1.9, G.dmgmult + 0.15); }},
  {icon:"🗡️", name:"+30% damage (rare)", base:75, fn:() => { G.dmgmult = Math.min(1.9, G.dmgmult + 0.3); }},
  {icon:"✨", name:"More golden words", base:35, fn:() => { G.goldy += 0.08; }}
];

// Each visit shows 4 random items at randomized prices (always at least one power-up)
function rollStock(){
  const stock = [...SHOP_POOL].sort(() => Math.random() - 0.5).slice(0, 4)
    .map(it => ({...it, cost: Math.round(it.base * (0.7 + Math.random() * 0.6) / 5) * 5, sold:false}));
  if(!stock.some(it => it.pw)){
    const it = oneOf(SHOP_POOL.filter(x => x.pw));
    stock[3] = {...it, cost: Math.round(it.base * (0.7 + Math.random() * 0.6) / 5) * 5, sold:false};
  }
  return stock;
}

function shop(msg = ""){
  const p = G.p[0];
  const cards = G.stock.map(it => ({
    icon:it.icon, type: it.sold ? "sold" : "shop", name:it.name, desc: it.sold ? "Sold out" : `${it.cost} 🪙`,
    fn:() => {
      if(it.sold) return shop("That one is already sold.");
      if(G.coins < it.cost) return shop("Not enough gold.");
      if(it.pw && p.inv.length >= 3) return shop("Your power-up slots are full.");
      G.coins -= it.cost; it.sold = true;
      if(it.pw){
        const k = it.pw === "?" ? oneOf(Object.keys(POWERS)) : it.pw; p.inv.push(k);
        return shop(`You got ${POWERS[k].icon} ${POWERS[k].name}!`);
      }
      it.fn(p); shop("Bought: " + it.name);
    }
  }));
  showMap("🛒 Shop", msg || "The stock is different every visit.", [...cards,
    {label:"🎲 Reroll the stock (10 🪙)", fn:() => {
      if(G.coins < 10) return shop("Not enough gold to reroll.");
      G.coins -= 10; G.stock = rollStock(); shop("Fresh stock!");
    }},
    {label:"Leave the shop", fn:choosePath}], true);
}

function fight(kind){
  G.kind = kind; spawn(kind);
  const R = REALMS[G.realm]; setBg(R, kind === "boss");
  show("game"); draw(); nextRound();
}

function advWin(){
  const kind = G.kind, p = G.p[0];
  const gain = 15 + G.level*3 + (kind === "elite" ? 15 : 0) + (kind === "boss" ? 40 : 0);
  G.coins += gain; G.score += G.level*50 + gain*2; G.level++; G.step++;
  const heal = Math.round(p.max * 0.2); p.hp = Math.min(p.max, p.hp + heal);
  let note = `+${gain} 🪙 and +${heal} HP.`;
  if(kind === "elite") note += " " + award(0);
  if(kind === "boss"){
    if(G.realm >= REALMS.length - 1){ G.score += 500; return finish(true); }
    return showMap("Guardian defeated!", `${note} A Lost Word returns to you (${G.realm + 1} of ${REALMS.length}).`, [{label:"Travel onward", fn:() => { G.realm++; G.step = 0; story(); }}]);
  }
  showMap("Enemy defeated!", note, [{label:"Continue", fn:choosePath}]);
}

const HEROES = [
  {icon:"🛡️", gif:"knight.gif", name:"Knight", desc:"+30 max HP. Starts with a Shield.", fn:p => { p.max += 30; p.hp += 30; p.inv.push("shield"); }},
  {icon:"🧙", gif:"wizard.gif", name:"Wizard", desc:"Many more golden words. Starts with a Bomb.", fn:p => { G.goldy += 0.15; p.inv.push("bomb"); }},
  {icon:"🥷", gif:"rogue.gif", name:"Rogue", desc:"+15% time on every word. Starts with a Freeze.", fn:p => { G.tbonus += 0.15; p.inv.push("freeze"); }}
];

function heroSelect(){
  showMap("Choose your hero", "Each hero begins the journey with a different advantage.",
    HEROES.map(h => ({icon:h.icon, fig:heroFig(h.gif, h.icon), type:"shop", name:h.name, desc:h.desc, fn:() => { h.fn(G.p[0]); G.p[0].cls = h.name.toLowerCase(); $("f0").innerHTML = heroFig(h.gif, h.icon); story(); }})), true);
}

// Creates the next enemy (used by both Adventure and Endless)
function spawn(kind){
  const boss = kind === "boss";
  const R = G.adv ? REALMS[G.realm] : REALMS[Math.floor((G.level-1)/5) % REALMS.length];
  const mega = boss && (G.adv ? G.realm === REALMS.length - 1 : G.level % 10 === 0);
  const k = Math.floor(Math.random() * R.enemies.length), nm = R.names[k];
  const name = boss ? (G.adv ? R.boss : mega ? "💀 Mega Boss" : "👑 Boss") : kind === "elite" ? "Elite " + nm : nm;
  const base = G.adv ? 40 + (G.level-1)*12 : 45 + (G.level-1)*18;
  const hp = Math.round(base * (mega ? (G.adv ? 2.5 : 3) : boss ? 2 : kind === "elite" ? 1.5 : 1));
  const e = newPlayer(name, hp);
  e.type = boss ? "" : nm;   // decides which attack animation this monster uses
  e.boss = boss; e.mega = mega; e.shield = boss;
  if(boss) bigPop("BOSS FIGHT!", "gold");
  e.elite = kind === "elite"; e.trait = boss ? "normal" : R.traits[k];
  e.sig = boss ? R.sig : ""; e.sigTip = R.sigTip;
  const T = TRAITS[e.trait];
  const label = boss ? R.sigLabel : T.label;
  G.p[1] = e; $("n1").textContent = name + (label ? ` (${label})` : ""); $("pn1").classList.toggle("boss", boss);
  $("f1").innerHTML = enemyFig(R, boss ? R.bossGif : R.gifs[k], boss ? R.bossIcon : R.enemies[k]);
  $("f1").style.setProperty("--bs", boss ? (R.bossScale || 1) : 1);   // boss size multiplier (Lava Dragon is bigger)
  $("f1").classList.remove("dead", "enraged"); play($("f1"), "enter");
  setScene(R, boss);
}

function newPlayer(name, max){ return {name, max, hp:max, locked:false, chars:0, correct:0, time:0, words:0, inv:[], i0:[], m0:max, shield:false, bomb:false, streak:0, fury:0, poison:0, dealt:0, wins:0, fumbles:0}; }

function start(mode){
  const adv = mode === "adventure"; if(adv) mode = "single";
  runId++;
  clearBg();
  G = { mode, adv, kills:0, mileGlory:0, realm:0, step:0, coins:0, tbonus:0, goldy:0, dmgmult:1, kind:"normal", round:0, level:1, score:0, combo:0, busy:true, word:"", tStart:0, tLimit:0,
        p:[ newPlayer(mode==="pvp"?PN.a:"You",100),
            mode==="pvp" ? newPlayer(PN.b,100) : newPlayer("Enemy",45) ] };
  if(mode !== "pvp"){
    const U = META.up, p0 = G.p[0];
    const rk = META.rank || 0;   // Mastery ranks from the Training Hall
    p0.max += 10 * (U.hp || 0) + 5 * rk; p0.hp = p0.max;
    G.tbonus += 0.03 * (U.time || 0) + 0.02 * rk; G.coins += 10 * (U.gold || 0) + 5 * rk; G.dmgmult += 0.03 * (U.dmg || 0) + 0.02 * rk;
    if(META.pack.length){ META.pack.forEach(k => p0.inv.push(k)); META.pack = []; saveMeta(); }   // Supplies are used up
  }
  if(mode !== "pvp") G.p[0].cls = "wizard";   // decides which attack animation plays (PvP keeps the original effects for now)
  $(mode === "pvp" ? "game" : "scene").appendChild($("tip"));   // solo: the tip sits in the empty bottom-right of the arena so it never covers the message line
  $("n0").textContent = G.p[0].name; $("n1").textContent = G.p[1].name;
  $("f0").innerHTML = heroFig("wizard.gif", "🧙"); if(mode === "pvp") $("f1").innerHTML = heroFig("rogue.gif", "🥷", true);
  $("tbar").classList.toggle("enemy", mode !== "pvp"); $("tlabel").textContent = mode === "pvp" ? "TIME" : "ENEMY ATTACK";
  $("pn1").querySelector(".typebox").style.visibility = mode==="pvp" ? "" : "hidden";
  $("help").textContent = mode==="pvp"
    ? "Same word for both. Click your box or press Tab to switch. Press 1–3 in your own box to use a power-up. First clean finish hits."
    : "Finish the word before the bar runs out. Golden words drop power-ups: press 1–3 or click them. Land 5 hits in a row for 🔥 Fury. Bosses (every 5 levels) use power-ups too.";
  if(adv) heroSelect(); else { if(mode === "single") spawn("normal"); else { G.realm = Math.floor(Math.random() * REALMS.length); setScene(REALMS[G.realm], false); } show("game"); draw(); nextRound(); }
}

function nextRound(){
  G.round++;
  if(G.mode==="pvp") pvpAnnounce();
  const tier = G.mode==="pvp" ? Math.floor((G.round-1)/3) : Math.floor((G.level-1)/2);
  G.word = pick(tier);
  const len = G.word.length;
  G.tLimit = G.mode==="pvp" ? 3 + len*0.6
           : (3 + len*0.55) * Math.max(0.55, 1 - (G.level-1)*0.06);
  G.tLimit *= 1 + G.tbonus;
  if(G.mode === "pvp") G.tLimit *= Math.max(0.7, 1 - (G.round - 1) * 0.02);   // the clock tightens every round
  if(G.mode === "single"){ const e = G.p[1]; G.tLimit *= TRAITS[e.trait || "normal"].time * (e.enraged ? 0.8 : 1); }
  G.p.forEach(p => p.locked = false);
  G.busy = false; G.tStart = performance.now(); G.lastT = G.tStart;
  [0,1].forEach(i => { const inp = $("i"+i); inp.value = ""; inp._n = 0; inp.disabled = (G.mode==="single" && i===1) || (NET.on && i===1); });
  G.gold = Math.random() < 0.25 + G.goldy;
  // Fog is rare: ~8% of words from level 3, ~40% on boss levels
  G.fog = (G.mode==="single" && (G.p[1].boss ? Math.random() < 0.4 : G.level >= 3 && Math.random() < 0.08)) || (G.mode==="pvp" && G.round >= 2 && Math.random() < 0.22);
  // Mirror rounds: the word is shown normally, you type it backwards
  const cursed = G.mode === "single" && G.p[1].sig === "curse";
  G.rev = (cursed || !G.fog) && ((G.mode==="single" && G.level >= 2) || (G.mode==="pvp" && G.round >= 3)) && Math.random() < (cursed ? 0.45 : 0.12);
  if(G.rev) G.fog = false;   // the Pharaoh's curse always wins over fog
  if(G.rev){ G.word = [...G.word].reverse().join(""); G.tLimit += 1.5; }   // mirror rounds get +1.5s to read the rule
  if(G.mode==="single" && G.p[1].boss){ const b = G.p[1]; b.rounds = (b.rounds||0) + 1; G.charging = b.rounds % (b.mega ? 3 : 4) === 0; }
  else G.charging = false;
  $("pn1").classList.toggle("charging", !!G.charging);
  const bm = G.mode==="single" && G.p[1].boss ? bossMove() : "";
  const sg = bossSig();
  setMsg([G.gold && "✨ Golden word! Finish it for a power-up.", G.fog && curRealm().wx.msg, G.rev && (G.mode === "single" && G.p[1].sig === "curse" ? "🏺 The Pharaoh cursed your word! Type it BACKWARDS (+50% damage, +1.5s)." : "🔄 Mirror! Type it BACKWARDS (+50% damage, +1.5s)."), G.charging && "⚠️ SLAM incoming! Finish fast to interrupt it.", sg, bm].filter(Boolean).join(" "));
  const lowCls = G.mode === "single" && G.p[1].boss && G.p[1].rounds === 1 ? " low" : "";   // on a boss's first round, the round pop sits lower so it never overlaps "BOSS FIGHT!"
  if(G.charging){ bigPop("SLAM INCOMING!", "red"); tip("slam", "A boss slam is coming. Finish the word quickly to interrupt it, or it hits hard."); }
  else if(G.rev && !(G.mode === "single" && G.p[1].sig === "curse")) bigPop("MIRROR!", "purple" + lowCls);
  else if(G.gold) bigPop("GOLDEN WORD!", "gold" + lowCls);
  else if(G.fog) bigPop(curRealm().wx.name + "!", "fog " + curRealm().wx.key + lowCls);
  if(G.gold) tip("gold", "Golden words drop a power-up. Press 1, 2 or 3 (or click it) to use one.");
  if(G.rev) tip("rev2", "Mirror round: type the word BACKWARDS, from its LAST letter to its FIRST. The next letter to type is highlighted. You get +50% damage and +1.5 seconds.");
  if(G.fog) tip("wx_" + curRealm().wx.key, curRealm().wx.tip);
  if(G.mode==="single" && G.p[1].sig) tip((G.p[1].sig === "curse" ? "sig2_" : "sig_") + G.p[1].sig, G.p[1].sigTip);
  else if(G.mode==="single" && G.p[1].boss) tip("boss", "Bosses start with a shield and use power-ups. Your first hit may be blocked.");
  if(NET.on){ onlineBegin(1400, true); return; }
  draw(); renderWords(); $("i0").focus();
  if(G.rev && G.mode === "single" && G.p[1].sig === "curse") sigFx("curse");
  if(G.mode === "single" || G.mode === "pvp"){ if(G.gold) roundFx("gold"); if(G.fog) roundFx("fog", curRealm().wx.key); }
  cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
}

const WXK = () => curRealm().wx.key, WXN = () => curRealm().wx.name, WXI = () => curRealm().wx.icon;
function renderWords(){
  const targets = G.mode==="pvp" ? [0,1] : [0];
  [0,1].forEach(i => {
    const el = $("w"+i);
    if(!targets.includes(i)){ el.textContent = ""; return; }
    const typed = $("i"+i).value;
    el.innerHTML = G.hideWord ? "&nbsp;" : Array.from(G.word, (_, d) => {
      const n = G.word.length, k = G.rev ? n-1-d : d, ch = G.word[k];
      const cls = (k >= typed.length ? "n" : typed[k] === ch ? "c" : "x") + (G.rev && k === typed.length ? " nx" : "");
      const hide = G.fog && k >= typed.length && ch !== " " && k !== 0 && k !== n-1 && k % 3 !== 0;   // fog still shows the first and last letter and every 3rd letter
      return `<span class="${cls}${hide ? " fg" : ""}">${ch === " " ? "&nbsp;" : hide ? "•" : ch}</span>`;
    }).join("");
    el.classList.toggle("gold", !!G.gold);
    // Banners above the typing box say what kind of word this is (mirror, golden, fog). They slide in once per round.
    const box = el.parentNode, curse = G.mode === "single" && G.p[1].sig === "curse";
    const rules = [G.rev && ["rev", curse ? "🏺 CURSED! Type it BACKWARDS" : "🔄 MIRROR! Type it BACKWARDS"],
                   G.gold && ["gold", "✨ GOLDEN! Finish it for a power-up"],
                   G.fog && ["fog wx-" + WXK(), WXI() + " " + WXN() + "! Some letters are hidden"]].filter(Boolean);
    box.classList.toggle("rev", !!G.rev); box.classList.toggle("goldbox", !!G.gold); box.classList.toggle("fogbox", !!G.fog);
    ["leaf","sand","snow","ash","fog"].forEach(k => box.classList.toggle("wx-" + k, !!G.fog && WXK() === k));
    const key = rules.map(r => r[1]).join("|") + "#" + G.round;
    if(box._rk !== key){
      box._rk = key;
      let rb = box.querySelector(".rules"); if(!rb){ rb = document.createElement("div"); rb.className = "rules"; box.appendChild(rb); }
      rb.innerHTML = rules.map(r => `<div class="rulebar ${r[0]}">${r[1]}</div>`).join("");
    }
  });
}

function tick(){
  if(!G || G.busy) return;
  const left = G.tLimit - (performance.now() - G.tStart) / 1000, pct = Math.max(0, left / G.tLimit * 100);
  $("tfill").style.width = pct + "%";
  $("tfill").style.backgroundColor = pct < 25 ? "#ff2a1a" : "";
  if(left <= 0){ if(NET.on && !NET.host) return; timeout(); return; }
  raf = requestAnimationFrame(tick);
}

function grade(i, typedOverride){
  const typed = typedOverride !== undefined ? typedOverride : $("i"+i).value, w = G.word;
  let ok = 0; for(let k=0;k<w.length;k++) if(typed[k]===w[k]) ok++;
  return { ok, acc: ok/Math.max(w.length, typed.length) };
}

function damage(acc, ratio){ return Math.round(acc * (8 + 14*ratio)) + Math.min(G.combo,5); }

function submit(i, ov){   // ov = {typed, secs} when the finish came from the other player over the network
  if(G.busy || G.p[i].locked) return;
  const secs = ov ? ov.secs : (performance.now()-G.tStart)/1000;
  const typed = ov ? ov.typed : $("i"+i).value, {ok, acc} = grade(i, typed), p = G.p[i];
  p.chars += G.word.length; p.correct += ok; p.time += secs; p.words++;
  const ratio = Math.max(0, 1 - secs/G.tLimit);

  // Solo modes: the word must be 100% correct to hit. Incomplete or wrong = the enemy attacks. (PvP keeps the old 60% rule.)
  if(acc < (G.mode === "pvp" ? MIN_ACC : 1)){
    if(G.mode==="pvp"){
      p.locked = true; $("i"+i).disabled = true;
      p.fumbles++; setMsg(p.name + " fumbled the word!"); bigPop("FUMBLE!", "red low");
      if(G.p.every(q => q.locked)) endRound("Both fumbled. No damage.", null);
      return;
    }
    return missSingle(typed.length < G.word.length ? "Word not finished! The enemy strikes." : "Wrong letters! The enemy strikes.");
  }
  let dmg = Math.round(damage(acc, ratio) * G.dmgmult * (p.dm || 1));
  if(p.bomb){ dmg *= 2; p.bomb = false; p.bombHit = true; }
  if(p.fury > 0){ dmg *= 2; p.fury--; }
  if(G.rev) dmg = Math.round(dmg * 1.5);
  const perfect = acc === 1 && ratio >= 0.5;
  if(perfect) dmg = Math.round(dmg * (G.mode === "pvp" ? (p.perf || 1.25) : 1.25));
  let ls = false;
  if(G.mode === "pvp"){
    if(G.round > 15) dmg = Math.round(dmg * (1 + 0.1 * (G.round - 15)));         // Sudden Death: +10% damage per round
    if(p.hp > 0 && p.hp <= p.max * 0.25){ dmg = Math.round(dmg * 1.2); ls = true; }   // Last Stand: +20% at 25% HP or less
  }
  if(G.mode==="single"){ G.combo++; G.score += dmg*10 + G.combo*5; }
  p.wins++;
  const dealt = hurt(1-i, dmg);
  let text = dealt ? `${p.name} hits for ${dealt}! (${Math.round(acc*100)}%)` : `${p.name === "You" ? "Your" : p.name + "’s"} hit was blocked by a shield! 🛡️`;
  if(!dealt && G.lastBlock === "guard") text = "The guard's shield absorbed your hit!";
  if(!dealt && G.mode === "pvp") bigPop("BLOCKED!", "gold low");
  if(ls && dealt) bigPop("LAST STAND!", "red low");
  if(perfect){ text = "⭐ PERFECT! " + text; bigPop("PERFECT!", "gold"); }
  if(G.mode==="single" && G.charging && G.p[1].hp > 0){
    if(ratio >= 0.4) text += " ⚡ Slam interrupted!";
    else { const s = hurt(0, Math.round(bossDmg() * 1.3)); text += s ? ` 💥 SLAM −${s} HP!` : " 💥 Slam blocked by your shield!"; }
  }
  if(G.gold) text += " " + award(i);
  G.p[1-i].streak = 0; p.streak++;
  if(p.streak % (p.furyAt || 5) === 0){ p.fury = 2; text += " 🔥 FURY! Next 2 hits do double damage!"; bigPop("FURY!", "orange"); }
  endRound(text, G.p[1-i]);
}

function missSingle(text){
  G.combo = 0; G.p[0].streak = 0;
  const e = G.p[1], T = TRAITS[e.trait || "normal"];
  let dmg = Math.round((8 + G.level*1.2) * T.dmg * (e.mega ? 1.4 : e.boss ? 1.2 : e.elite ? 1.15 : 1) * (e.enraged ? 1.3 : 1) * (1 + 0.25 * (e.guards || 0)));
  if(G.charging) dmg = Math.round(dmg * 1.3);
  if(e.rage){ dmg = Math.round(dmg * 1.3); e.rage = false; }
  const dealt = hurt(0, dmg);
  let extra = "";
  if(dealt && e.trait === "drain"){ e.hp = Math.min(e.max, e.hp + Math.round(dealt * 0.5)); extra += " It drains your life!"; }
  if(dealt && e.trait === "poison" && G.p[0].poison === 0){ G.p[0].poison = 2; extra += " You are poisoned!"; }
  endRound(dealt ? text + ` −${dealt} HP` + extra : text + " Your shield blocked it! 🛡️", G.p[0]);
}

function timeout(){
  if(G.busy) return;
  if(G.mode==="single") missSingle("Time’s up! The enemy strikes.");
  else endRound("Time’s up! No damage.", null);
}

function pop(i, txt, cls){
  const el = document.createElement("span"); el.className = "pop " + cls; el.textContent = txt;
  $("pn"+i).appendChild(el); setTimeout(() => el.remove(), 900);
}

// ---------- Attack effects ----------
// att = who attacks (0 = you, 1 = enemy), tgt = who gets hit. Hero fires an orange orb, enemy fires a red shot,
// both end in an impact burst. When you get hit the screen flashes red and the arena shakes.
function attackFx(att, tgt, blocked){
  const sc = $("scene"); if(!sc || !sc.animate) return;
  const sr = sc.getBoundingClientRect(), k = (sr.width / sc.offsetWidth) || 1;
  const pt = i => { const r = $("f"+i).getBoundingClientRect(); return {x:(r.left + r.width/2 - sr.left)/k, y:(r.top + r.height*0.55 - sr.top)/k}; };
  const a = pt(att), t = pt(tgt), dir = att === 0 ? 1 : -1, cls = G.p[att].cls || "enemy";
  const mk = (c, x, y) => { const e = document.createElement("div"); e.className = "fxo " + c;
    if(x !== undefined){ e.style.left = x + "px"; e.style.top = y + "px"; } sc.appendChild(e); return e; };
  const fin = (e, kf, opt) => { e.animate(kf, opt).onfinish = () => e.remove(); };
  const at = (ms, fn) => setTimeout(fn, ms);
  const spark = (c, x, y, size = 1, dur = 420) => { const e = mk(c, x, y);
    fin(e, [{transform:`translate(-50%,-50%) scale(${.2*size})`, opacity:1},{transform:`translate(-50%,-50%) scale(${1.6*size}) rotate(25deg)`, opacity:0}], {duration:dur, easing:"steps(6)"}); };
  // A bomb-boosted hit ends in a big explosion
  const bomb = G.mode === "single" && !!G.p[att].bombHit; G.p[att].bombHit = false;
  const explode = () => {
    const e = mk("bombblast", t.x, t.y);
    fin(e, [{transform:"translate(-50%,-50%) scale(.2)", opacity:1},{transform:"translate(-50%,-50%) scale(1.4)", opacity:1, offset:.4},{transform:"translate(-50%,-50%) scale(1.9)", opacity:0}], {duration:600, easing:"steps(8)"});
    for(let n = 0; n < 12; n++){ const d = mk("debris", t.x, t.y), ang = n/12*Math.PI*2 + Math.random(), dist = 80 + Math.random()*90;
      fin(d, [{transform:"translate(-50%,-50%) scale(1)", opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*dist}px), calc(-50% + ${Math.sin(ang)*dist}px)) scale(.3) rotate(360deg)`, opacity:0}], {duration:550, easing:"ease-out"}); }
    sc.animate([{transform:"translate(0,0)"},{transform:"translate(-12px,6px)"},{transform:"translate(12px,-6px)"},{transform:"translate(-9px,-5px)"},{transform:"translate(9px,5px)"},{transform:"translate(0,0)"}], {duration:450});
    bigPop("BOOM!", "orange");
  };
  // What happens when the attack arrives: an impact (or a shield ring if blocked), screen shake, red flash if you are hit
  const land = kind => {
    spark(blocked ? "block" : kind, t.x, t.y, kind === "blast" ? 1.2 : 1);
    if(blocked) return;
    sc.animate([{transform:"translate(0,0)"},{transform:"translate(-7px,3px)"},{transform:"translate(7px,-3px)"},{transform:"translate(0,0)"}], {duration:260});
    if(tgt === 0){ const v = mk("vig"); fin(v, [{opacity:1},{opacity:0}], {duration:450}); }
    if(bomb) explode();
  };
  const fly = (c, sx, sy, ex, ey, dur, spin, grow) => { const e = mk(c, sx, sy);
    e.animate([{transform:"translate(-50%,-50%) scale(.5) rotate(0deg)"},{transform:`translate(calc(-50% + ${ex - sx}px), calc(-50% + ${ey - sy}px)) scale(${grow}) rotate(${spin}deg)`}],
      {duration:dur, easing:"ease-in"}).onfinish = () => e.remove();
    return e; };

  if(cls === "wizard"){
    // Fireball with a trail of embers, ends in an explosion
    const sx = a.x + 50*dir, sy = a.y;
    fly("fireball", sx, sy, t.x, t.y, 330, 360, 1.3);
    for(let n = 1; n <= 6; n++) at(n*45, () => { const p = Math.pow(n*45/330, 1.7);
      const e = mk("ember", sx + (t.x - sx)*p, sy + (t.y - sy)*p);
      fin(e, [{transform:"translate(-50%,-50%) scale(1)", opacity:.9},{transform:`translate(-50%,${-50 + 40}%) scale(.2)`, opacity:0}], {duration:320}); });
    at(330, () => land("blast"));
  } else if(cls === "knight"){
    // Two crossing sword slashes right on the target
    const slash = (rot, dy) => { const e = mk("slash", t.x, t.y + dy);
      fin(e, [{transform:`translate(-50%,-50%) rotate(${rot}deg) scaleX(.1)`, opacity:1},
              {transform:`translate(-50%,-50%) rotate(${rot}deg) scaleX(1.1)`, opacity:1, offset:.45},
              {transform:`translate(-50%,-50%) rotate(${rot}deg) scaleX(1.3)`, opacity:0}], {duration:280}); };
    at(80, () => slash(-38, -6));
    at(190, () => slash(38, 6));
    at(230, () => land("spark"));
  } else if(cls === "rogue"){
    // Three spinning shurikens, thrown one after another
    [-34, 0, 34].forEach((off, n) => at(n*90, () => {
      const sx = a.x + 40*dir, sy = a.y + off*0.25, ey = t.y + off*0.6;
      fly("star", sx, sy, t.x, ey, 280, 900*dir, 1);
      at(280, () => { if(n < 2) spark(blocked ? "block" : "hitspark", t.x, ey, .7, 300); else land("hitspark"); });
    }));
  } else if(cls === "enemy" && G.p[att].sig){
    // Boss attacks, one style per guardian
    bossAttackFx(G.p[att].sig, {mk, fin, at, fly, land, a, t, dir, blocked, gy:($("f"+tgt).getBoundingClientRect().bottom - sr.top)/k - 8});
  } else if(cls === "enemy" && G.p[att].type){
    // Regular monsters: each has its own attack
    enemyAttackFx(G.p[att].type, {mk, fin, at, fly, land, a, t, sc, gy:($("f"+tgt).getBoundingClientRect().bottom - sr.top)/k - 8});
  } else {
    // Enemy attack (and PvP, unchanged): player 1 fires an orange orb, the other side fires a red shot
    const sx = a.x + 50*dir, sy = a.y, hero = att === 0;
    fly(hero ? "orb" : "eshot", sx, sy, t.x, t.y, 300, 0, 1.1);
    at(300, () => land(hero ? "burst" : "claw"));
  }
}

// ---------- Power-up effects (solo modes): heal regen, bomb armed, freeze ----------
function powerFx(kind, i, n){
  const sc = $("scene"); if(!sc || !sc.animate) return;
  const sr = sc.getBoundingClientRect(), k = (sr.width / sc.offsetWidth) || 1;
  const r = $("f"+i).getBoundingClientRect(), h = {x:(r.left + r.width/2 - sr.left)/k, y:(r.top + r.height*0.5 - sr.top)/k, bot:(r.bottom - sr.top)/k};
  const mk = (c, x, y) => { const e = document.createElement("div"); e.className = "fxo " + c;
    if(x !== undefined){ e.style.left = x + "px"; e.style.top = y + "px"; } sc.appendChild(e); return e; };
  const fin = (e, kf, opt) => { e.animate(kf, opt).onfinish = () => e.remove(); };
  const at = (ms, fn) => setTimeout(fn, ms), rnd = m => (Math.random() - .5) * m;
  const glow = col => $("f"+i).animate([{filter:`drop-shadow(0 0 0 ${col})`},{filter:`drop-shadow(0 0 20px ${col}) brightness(1.3)`},{filter:`drop-shadow(0 0 0 ${col})`}], {duration:900});
  if(kind === "heal"){
    // Green glow, a ring that rises from the feet, and plus signs floating up
    glow("#7dff7a");
    const ring = mk("healring", h.x, h.bot - 10);
    fin(ring, [{transform:"translate(-50%,-50%) scale(.3)", opacity:1},{transform:"translate(-50%,-190%) scale(1.6)", opacity:0}], {duration:800, easing:"ease-out"});
    for(let j = 0; j < 12; j++) at(j*60, () => { const e = mk("plus", h.x + rnd(110), h.bot - 20 - Math.random()*50);
      fin(e, [{transform:"translate(-50%,-50%) scale(.6)", opacity:1},{transform:`translate(calc(-50% + ${rnd(30)}px), calc(-50% - ${90 + Math.random()*80}px)) scale(1.1)`, opacity:0}], {duration:900}); });
    if(n > 0) pop(i, "+" + n, "heal");
  } else if(kind === "bomb"){
    // Orange flash and sparks as the fuse is lit. A bomb then floats over the hero until the next hit.
    glow("#ff8a1a");
    for(let j = 0; j < 10; j++){ const e = mk("fusespark", h.x, h.y - 50), a = j/10*Math.PI*2 + Math.random(), d = 50 + Math.random()*50;
      fin(e, [{transform:"translate(-50%,-50%) scale(1)", opacity:1},{transform:`translate(calc(-50% + ${Math.cos(a)*d}px), calc(-50% + ${Math.sin(a)*d}px)) scale(.2)`, opacity:0}], {duration:500, easing:"ease-out"}); }
    pop(i, "💣 ARMED", "blk");
  } else if(kind === "freeze"){
    // Snow falls over the arena, a big snowflake spins over the hero, and the enemy-attack bar frosts over
    glow("#8fe0f0");
    const v = mk("vig ice"); fin(v, [{opacity:0},{opacity:1, offset:.25},{opacity:0}], {duration:1000});
    const fl = mk("flake", h.x, h.y - 40); fl.innerHTML = sprite("❄");
    fin(fl, [{transform:"translate(-50%,-50%) scale(.2) rotate(0deg)", opacity:1},{transform:"translate(-50%,-50%) scale(1.4) rotate(180deg)", opacity:1, offset:.6},{transform:"translate(-50%,-50%) scale(1.8) rotate(240deg)", opacity:0}], {duration:900, easing:"ease-out"});
    for(let j = 0; j < 18; j++) at(j*45, () => { const x = Math.random()*sc.offsetWidth, e = mk("snow", x, -8);
      fin(e, [{transform:"translate(-50%,0)", opacity:1},{transform:`translate(calc(-50% + ${rnd(60)}px), ${220 + Math.random()*200}px)`, opacity:0}], {duration:900 + Math.random()*500}); });
    const tb = $("tbar"); tb.classList.add("chilled"); at(1600, () => tb.classList.remove("chilled"));
    pop(i, "❄ +4s", "blk");
  }
}

// ---------- Enemy attacks: one style per monster ----------
function enemyAttackFx(type, c){
  const {mk, fin, at, fly, land, a, t, gy, sc} = c, rnd = m => (Math.random() - .5) * m, pickOne = arr => arr[Math.floor(Math.random() * arr.length)];
  const sx = a.x - 50, sy = a.y;
  const puff = (cls, x, y, z = 1) => { const e = mk(cls, x, y);
    fin(e, [{transform:`translate(-50%,-50%) scale(${.2*z})`, opacity:1},{transform:`translate(-50%,-50%) scale(${1.4*z})`, opacity:0}], {duration:300, easing:"steps(5)"}); };
  // Jaws snapping shut. Each animal has its own teeth: wolf canines, bat fangs, lizard rows, bear tusks, human teeth, vampire fangs
  const teeth = (n, lo, hi, big = []) => { const p = ["0 0", "100% 0", `100% ${lo}%`];
    for(let i = n - 1; i >= 0; i--){ p.push(`${(i + .5)/n*100}% ${big.includes(i) ? 100 : hi}%`); p.push(`${i/n*100}% ${lo}%`); } return `polygon(${p.join(",")})`; };
  const JAWS = {
    wolf:{col:"#f6f2ea", clip:teeth(10, 45, 70, [0, 9])},
    bat:{col:"#efe6f8", clip:teeth(5, 15, 15, [1, 3])},
    lizard:{col:"#f0f8d8", clip:teeth(14, 50, 85)},
    bear:{col:"#f4eadc", clip:teeth(6, 45, 78, [0, 5])},
    camel:{col:"#f0e4c0", clip:teeth(8, 45, 68)},
    vamp:{col:"#fff", clip:teeth(12, 40, 52, [2, 9])},
    human:{col:"#d6d08e", clip:"inset(0 0 0 0 round 0 0 10px 10px)", human:true}
  };
  const jaws = (x, y, o = {}) => { const z = o.s || 1, ang = o.ang || 0, J = JAWS[o.kind] || {};
    [-1, 1].forEach(d => { const e = mk("jaw", x, y); e.style.setProperty("--jc", o.col || J.col || "#fff"); e.style.width = 100*z + "px"; e.style.height = 40*z + "px";
      if(J.clip) e.style.clipPath = J.clip; if(J.human) e.classList.add("human");
      const tf = off => `translate(-50%,-50%) rotate(${ang}deg) translateY(${off}px) scaleY(${-d})`;
      fin(e, [{transform:tf(d*70*z), opacity:1},{transform:tf(d*6*z), opacity:1, offset:.45},{transform:tf(d*6*z), opacity:1, offset:.8},{transform:tf(d*6*z), opacity:0}], {duration:380}); }); };
  // Teeth dents left in the target after a bite (ring), or two puncture holes (fangs)
  const bitemark = (x, y, col = "#c4302a", z = 1) => { const e = mk("bitemark", x, y); e.style.borderColor = col; e.style.width = 90*z + "px"; e.style.height = 60*z + "px";
    fin(e, [{transform:"translate(-50%,-50%) scale(.6)", opacity:1},{transform:"translate(-50%,-50%) scale(1)", opacity:1, offset:.2},{transform:"translate(-50%,-50%) scale(1)", opacity:1, offset:.7},{transform:"translate(-50%,-50%) scale(1)", opacity:0}], {duration:600}); };
  const punct = (x, y, col) => { const e = mk("punct", x - 12, y); e.style.setProperty("--pc", col);
    fin(e, [{transform:"translate(-50%,-50%) scale(.3)", opacity:1},{transform:"translate(-50%,-50%) scale(1)", opacity:1, offset:.2},{transform:"translate(-50%,-50%) scale(1)", opacity:1, offset:.7},{transform:"translate(-50%,-50%) scale(1)", opacity:0}], {duration:600}); };
  // Two long fangs stabbing down, with dripping venom or blood (z = size)
  const fangs = (x, y, col, z = 1) => { [-1, 1].forEach(d => { const e = mk("fang", x + d*16*z, y); e.style.width = 14*z + "px"; e.style.height = 48*z + "px";
      const tf = off => `translate(-50%,-100%) translateY(${off}px) scaleY(${off ? .3 : 1})`;
      fin(e, [{transform:tf(-60), opacity:1},{transform:tf(0), opacity:1, offset:.35},{transform:tf(0), opacity:1, offset:.8},{transform:tf(0), opacity:0}], {duration:380}); });
    for(let j = 0; j < 5; j++) at(130 + j*30, () => { const d = mk("drop", x + rnd(36), y + 4); d.style.background = col;
      fin(d, [{transform:"translate(-50%,0)", opacity:1},{transform:`translate(-50%,${40 + Math.random()*30}px)`, opacity:0}], {duration:420}); }); };
  // Spider: two hooked fangs close in from the sides like pincers
  const spiderFangs = (x, y) => { [-1, 1].forEach(d => { const e = mk("sfang", x, y);
      const tf = off => `translate(-50%,-50%) translateX(${off}px) scaleX(${-d})`;
      fin(e, [{transform:tf(d*60), opacity:1},{transform:tf(d*10), opacity:1, offset:.4},{transform:tf(d*10), opacity:1, offset:.8},{transform:tf(d*10), opacity:0}], {duration:380}); }); };
  // Poison: a green-purple cloud with rising bubbles
  const poison = (x, y) => { puff("poisoncloud", x, y, 1.2);
    for(let j = 0; j < 6; j++) at(j*50, () => { const b = mk("bubble", x + rnd(70), y + rnd(30));
      fin(b, [{transform:"translate(-50%,-50%) scale(.5)", opacity:1},{transform:`translate(-50%,calc(-50% - ${50 + Math.random()*40}px)) scale(1.1)`, opacity:0}], {duration:600}); }); };
  // Blood drained out of you flies back to the biter
  const drain = (x, y) => { for(let j = 0; j < 5; j++) at(j*50, () => { const e = mk("bloodorb", x + rnd(30), y + rnd(30));
      fin(e, [{transform:"translate(-50%,-50%) scale(1)", opacity:1},{transform:`translate(calc(-50% + ${sx - x}px), calc(-50% + ${sy - y}px)) scale(.4)`, opacity:0}], {duration:450, easing:"ease-in"}); }); };
  // Claw marks that slash into view (thin = slim fox scratches)
  const claws = (x, y, col, z = 1, rot = 0, dl = 0, thin = false) => at(dl, () => { const e = mk("clawm" + (thin ? " thin" : ""), x, y); e.style.setProperty("--cc", col);
    const tf = `translate(-50%,-50%) rotate(${rot}deg) scale(${z})`;
    fin(e, [{transform:tf, clipPath:"inset(0 100% 0 0)", opacity:1},{transform:tf, clipPath:"inset(0 0 0 0)", opacity:1, offset:.35},{transform:tf, clipPath:"inset(0 0 0 0)", opacity:1, offset:.75},{transform:tf, clipPath:"inset(0 0 0 0)", opacity:0}], {duration:420}); });
  const drops = (x, y, col, n) => { for(let j = 0; j < n; j++) at(150 + j*35, () => { const d = mk("drop", x + rnd(50), y); d.style.background = col;
      fin(d, [{transform:"translate(-50%,0)", opacity:1},{transform:`translate(-50%,${30 + Math.random()*40}px)`, opacity:0}], {duration:420}); }); };
  const dust = (x, y) => { const e = mk("dust", x, y);
    fin(e, [{transform:"translate(-50%,-100%) scale(.4)", opacity:.9},{transform:`translate(calc(-50% + ${rnd(30)}px),-170%) scale(1.5)`, opacity:0}], {duration:450}); };
  // Thrown in an arc
  const lob = (cls, x0, y0, x1, y1, dur, lift, spin, done) => { const e = mk(cls, x0, y0);
    e.animate([{transform:"translate(-50%,-50%) scale(.6) rotate(0deg)"},
      {transform:`translate(calc(-50% + ${(x1 - x0)/2}px), calc(-50% + ${(y1 - y0)/2 - lift}px)) scale(1) rotate(${spin/2}deg)`, offset:.5},
      {transform:`translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(1) rotate(${spin}deg)`}], {duration:dur, easing:"ease-in-out"}).onfinish = () => { e.remove(); if(done) done(); }; };
  // Something heavy slamming down on you
  const slam = (cls, dl, hit) => at(dl, () => { const e = mk(cls, t.x, t.y - 140);
    e.animate([{transform:"translate(-50%,-50%) translateY(-20px) scale(1.1)", opacity:1},{transform:"translate(-50%,-50%) translateY(120px) scale(1)", opacity:1, offset:.8},{transform:"translate(-50%,-50%) translateY(120px) scale(1)", opacity:0}], {duration:300, easing:"ease-in"}).onfinish = () => e.remove();
    at(210, hit); });

  switch(type){
    case "Wild Boar": {   // charges in a cloud of dust, then guts you with its tusks
      for(let j = 0; j < 9; j++) at(j*28, () => { const p = j/8; dust(sx + (t.x - sx)*p, gy);
        const l = mk("speed", sx + (t.x - sx)*p + 40, sy + rnd(80)); fin(l, [{transform:"translate(-50%,-50%)", opacity:.9},{transform:"translate(calc(-50% + 50px),-50%)", opacity:0}], {duration:260}); });
      at(230, () => { [-18, 18].forEach(o => { const e = mk("tusk", t.x + o, gy);
        fin(e, [{transform:`translate(-50%,-100%) translateY(50px) rotate(${o/1.5}deg) scaleY(.2)`, opacity:1},{transform:`translate(-50%,-100%) translateY(-6px) rotate(${o/1.5}deg) scaleY(1)`, opacity:1, offset:.4},{transform:`translate(-50%,-100%) translateY(-6px) rotate(${o/1.5}deg) scaleY(1)`, opacity:0}], {duration:340}); });
        land("hitspark"); });
      break; }
    case "Wolf":   // wolf bite: long canines, drool, tooth dents
      at(80, () => jaws(t.x, t.y - 10, {kind:"wolf", s:1.3}));
      at(250, () => { bitemark(t.x, t.y - 10, "#c4302a", 1.2); drops(t.x, t.y - 10, "#d6ecf5", 3); land("bitehit"); }); break;
    case "Bat": {   // wing gusts, then a quick nip with two tiny fangs; the blood it drinks flies back
      for(let j = 0; j < 3; j++) at(j*70, () => { const e = mk("gust", sx, sy + (j - 1)*22);
        fin(e, [{transform:"translate(-50%,-50%) scale(.4)", opacity:.9},{transform:`translate(calc(-50% + ${t.x - sx}px), calc(-50% + ${t.y - sy}px)) scale(1.3)`, opacity:.2}], {duration:280}); });
      at(110, () => jaws(t.x, t.y - 20, {kind:"bat", s:.7}));
      at(270, () => { punct(t.x, t.y - 20, "#c4302a"); drain(t.x, t.y - 20); land("bitehit"); }); break; }
    case "Spider":
      if(Math.random() < .6){   // throws a web that wraps around you
        fly("webball", sx, sy, t.x, t.y, 280, -540, 1);
        at(280, () => { const n = mk("webnet", t.x, t.y);
          fin(n, [{transform:"translate(-50%,-50%) scale(.2)", opacity:1},{transform:"translate(-50%,-50%) scale(1)", opacity:1, offset:.25},{transform:"translate(-50%,-50%) scale(1)", opacity:1, offset:.75},{transform:"translate(-50%,-50%) scale(1)", opacity:0}], {duration:700}); land("webhit"); });
      } else {   // hooked spider fangs close in and inject venom
        at(60, () => spiderFangs(t.x, t.y - 10)); drops(t.x, t.y, "#a06ad8", 5);
        at(250, () => { punct(t.x, t.y - 10, "#a06ad8"); poison(t.x, t.y - 10); land("venomhit"); }); }
      break;
    case "Scorpion":   // pincers snap shut, then the tail stings and poisons
      [-1, 1].forEach(d => { const e = mk("pincer", t.x + d*52, t.y); const tf = off => `translate(-50%,-50%) translateX(${off}px) scaleX(${-d})`;
        fin(e, [{transform:tf(d*60), opacity:1},{transform:tf(-d*14), opacity:1, offset:.4},{transform:tf(-d*14), opacity:1, offset:.75},{transform:tf(-d*14), opacity:0}], {duration:420}); });
      at(170, () => { const st = mk("stinger", t.x, t.y - 26);
        fin(st, [{transform:"translate(-50%,-100%) translateY(-130px)", opacity:1},{transform:"translate(-50%,-100%) translateY(0)", opacity:1, offset:.5},{transform:"translate(-50%,-100%) translateY(0)", opacity:1, offset:.8},{transform:"translate(-50%,-100%) translateY(0)", opacity:0}], {duration:300, easing:"ease-in"}); });
      drops(t.x, t.y, "#9be85a", 5);
      at(290, () => { poison(t.x, t.y); land("venomhit"); }); break;
    case "Snake":   // fast strike, long venom fangs, venom spray and poison
      fly("strike", sx, sy, t.x, t.y, 150, 0, 1);
      at(150, () => fangs(t.x, t.y - 10, "#6fd04a", 1.5));
      at(250, () => { for(let j = 0; j < 8; j++){ const e = mk("venomdrop", t.x, t.y - 10), ang = Math.random()*Math.PI*2, dist = 40 + Math.random()*50;
          fin(e, [{transform:"translate(-50%,-50%)", opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*dist}px), calc(-50% + ${Math.sin(ang)*dist}px))`, opacity:0}], {duration:400}); }
        punct(t.x, t.y - 10, "#6fd04a"); poison(t.x, t.y); land("venomhit"); }); break;
    case "Camel":
      if(Math.random() < .55){   // charges in and stomps
        for(let j = 0; j < 6; j++) at(j*30, () => dust(sx + (t.x - sx)*(j/5), gy));
        slam("hoof", 60, () => land("sandcloud"));
      } else { at(90, () => jaws(t.x, t.y - 10, {kind:"camel", s:1.3})); at(260, () => { bitemark(t.x, t.y - 10, "#a8741a", 1.2); land("bitehit"); }); }
      break;
    case "Lizard":   // forked tongue flicks, then small sharp teeth bite
      at(20, () => { const e = mk("tongue", t.x + 40, t.y - 10);
        fin(e, [{transform:"translate(-100%,-50%) scaleX(0)", opacity:1},{transform:"translate(-100%,-50%) scaleX(1)", opacity:1, offset:.4},{transform:"translate(-100%,-50%) scaleX(.2)", opacity:1, offset:.7},{transform:"translate(-100%,-50%) scaleX(.2)", opacity:0}], {duration:220}); });
      at(110, () => jaws(t.x, t.y - 10, {kind:"lizard", s:1})); at(270, () => { bitemark(t.x, t.y - 10, "#5a8a2a", .9); land("bitehit"); }); break;
    case "Penguin": {   // two flipper slaps
      const slap = (dl, r0, r1) => at(dl, () => { const e = mk("flipper", t.x, t.y - 40);
        const tf = r => `translate(-50%,0) rotate(${r}deg)`;
        fin(e, [{transform:tf(r0), opacity:1},{transform:tf(r1), opacity:1, offset:.7},{transform:tf(r1), opacity:0}], {duration:240, easing:"ease-in"}); });
      slap(30, -80, 40); slap(140, 80, -40);
      at(130, () => puff("hitspark", t.x - 10, t.y, .7)); at(250, () => land("hitspark")); break; }
    case "Polar Bear":
      if(Math.random() < .6){ claws(t.x - 8, t.y, "#e6f6ff", 1.6, -8, 40); claws(t.x + 8, t.y, "#bfe8ff", 1.6, 14, 150); at(220, () => land("hitspark")); }   // heavy bear claws
      else { at(80, () => jaws(t.x, t.y - 10, {kind:"bear", s:1.8})); at(260, () => { bitemark(t.x, t.y - 10, "#c4302a", 1.7); drops(t.x, t.y - 10, "#d6ecf5", 4); land("bitehit"); }); }
      break;
    case "Arctic Fox":   // quick, slim fox scratches with snow flecks
      claws(t.x - 12, t.y, "#fff", .95, -18, 30, true); claws(t.x + 12, t.y, "#bfe8ff", .95, 16, 110, true); claws(t.x, t.y + 6, "#fff", .85, 2, 170, true);
      at(210, () => { puff("snowpuff", t.x - 20, t.y, .5); puff("snowpuff", t.x + 20, t.y + 10, .5); land("hitspark"); }); break;
    case "Snowman":   // three snowballs
      for(let j = 0; j < 3; j++) at(j*50, () => { const ex = t.x + rnd(40), ey = t.y + rnd(50);
        lob("snowball", sx, sy - 10, ex, ey, 300, 70, 360, j === 0 ? () => land("snowpuff") : () => puff("snowpuff", ex, ey, .7)); });
      break;
    case "Fire Sprite":   // flings fireballs
      for(let j = 0; j < 2; j++) at(j*90, () => { const ex = t.x + rnd(30), ey = t.y + rnd(30);
        lob("flame small", sx, sy, ex, ey, 280, 25, 0, j === 0 ? () => land("firehit") : () => puff("firehit", ex, ey, .7)); });
      break;
    case "Lava Rock":   // hurls glowing lava rocks
      for(let j = 0; j < 2; j++) at(j*100, () => { const ex = t.x + rnd(30), ey = t.y + rnd(30);
        lob("lavarock", sx, sy, ex, ey, 320, 90, 540, () => { if(j === 0) land("firehit"); else puff("firehit", ex, ey, .7);
          for(let n = 0; n < 6; n++){ const d = mk("debris", ex, ey), ang = Math.random()*Math.PI*2, dist = 40 + Math.random()*50;
            fin(d, [{transform:"translate(-50%,-50%)", opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*dist}px), calc(-50% + ${Math.sin(ang)*dist - 20}px)) rotate(300deg)`, opacity:0}], {duration:450, easing:"ease-out"}); } }); });
      break;
    case "Fire Demon":
      if(Math.random() < .5){   // fire breath
        for(let j = 0; j < 8; j++) at(j*24, () => { const e = mk("flame", sx, sy - 10), ex = t.x + rnd(40), ey = t.y + rnd(50);
          e.animate([{transform:"translate(-50%,-50%) scale(.4)", opacity:1},{transform:`translate(calc(-50% + ${ex - sx}px), calc(-50% + ${ey - sy}px)) scale(1.5)`, opacity:.85}], {duration:290, easing:"ease-in"}).onfinish = () => e.remove(); });
        at(290, () => land("firehit"));
      } else { claws(t.x - 8, t.y, "#ff6a1a", 1.3, -10, 40); claws(t.x + 8, t.y, "#ffd25a", 1.3, 12, 130); at(220, () => land("firehit")); }
      break;
    case "Fire Golem":   // a flaming fist smashes down, shockwave on the ground
      slam("fist", 0, () => { land("blast");
        const w = mk("shock", t.x, gy); fin(w, [{transform:"translate(-50%,-50%) scale(.2,.1)", opacity:1},{transform:"translate(-50%,-50%) scale(4,1)", opacity:0}], {duration:520, easing:"ease-out"});
        for(let n = 0; n < 8; n++){ const e = mk("ember", t.x + rnd(90), gy);
          fin(e, [{transform:"translate(-50%,-50%) scale(1.1)", opacity:1},{transform:`translate(calc(-50% + ${rnd(50)}px), calc(-50% - ${60 + Math.random()*80}px)) scale(.3)`, opacity:0}], {duration:600}); } });
      break;
    case "Ghost": {   // a screaming ghost face, lights flicker out
      const face = mk("scareface", t.x, t.y - 20);
      fin(face, [{transform:"translate(-50%,-50%) scale(.2)", opacity:0},{transform:"translate(-50%,-50%) scale(1.1)", opacity:.95, offset:.4},{transform:"translate(-50%,-50%) scale(1.8)", opacity:0}], {duration:520, easing:"ease-out"});
      for(let j = 0; j < 5; j++) at(j*40, () => { const w = mk("wisp", sx, sy + rnd(60));
        fin(w, [{transform:"translate(-50%,-50%) scale(.5)", opacity:.9},{transform:`translate(calc(-50% + ${t.x - sx}px), calc(-50% + ${t.y - sy + rnd(40)}px)) scale(1.2)`, opacity:0}], {duration:300}); });
      sc.animate([{filter:"brightness(1)"},{filter:"brightness(.35) saturate(.4)", offset:.3},{filter:"brightness(1)"}], {duration:600});
      const v = mk("vig ghost"); fin(v, [{opacity:0},{opacity:1, offset:.3},{opacity:0}], {duration:600});
      bigPop("BOO!", "ghost"); at(220, () => land("ghosthit")); break; }
    case "Zombie":   // a human bite with flat teeth, strings of saliva and green slime
      at(80, () => jaws(t.x, t.y - 10, {kind:"human", s:1.2}));
      at(150, () => { for(let j = 0; j < 4; j++){ const e = mk("saliva", t.x + (j - 1.5)*18, t.y - 14);
          fin(e, [{transform:"translate(-50%,0) scaleY(0)", opacity:1},{transform:"translate(-50%,0) scaleY(1.3)", opacity:1, offset:.5},{transform:"translate(-50%,0) scaleY(1.3)", opacity:0}], {duration:450}); } });
      drops(t.x, t.y, "#9bc84a", 5);
      at(260, () => { bitemark(t.x, t.y - 10, "#7a9a2a", 1.2); land("venomhit"); }); break;
    case "Vampire":   // long vampire fangs between small teeth, blood, and the drained blood flows back
      at(60, () => jaws(t.x, t.y - 10, {kind:"vamp", s:1.1}));
      drops(t.x, t.y - 10, "#d01020", 5);
      at(240, () => { punct(t.x, t.y - 10, "#d01020"); drain(t.x, t.y - 10); land("bitehit"); }); break;
    case "Gargoyle": {
      const chips = x => { for(let n = 0; n < 7; n++){ const d = mk("debris stone", x, t.y), ang = Math.random()*Math.PI*2, dist = 30 + Math.random()*50;
          fin(d, [{transform:"translate(-50%,-50%)", opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*dist}px), calc(-50% + ${Math.sin(ang)*dist - 20}px)) rotate(300deg)`, opacity:0}], {duration:450, easing:"ease-out"}); } };
      if(Math.random() < .5){   // aerial swoop, then talons rake you
        const w = mk("wingarc", a.x, a.y - 80);
        w.animate([{transform:"translate(-50%,-50%) scale(.6)", opacity:1},
          {transform:`translate(calc(-50% + ${t.x - a.x}px), calc(-50% + ${t.y - a.y + 80}px)) scale(1.5)`, opacity:1, offset:.5},
          {transform:`translate(calc(-50% + ${t.x - a.x - 140}px), calc(-50% + ${t.y - a.y - 40}px)) scale(.8)`, opacity:0}], {duration:460, easing:"ease-in-out"}).onfinish = () => w.remove();
        claws(t.x, t.y, "#c8d0dc", 1.4, 0, 190); at(230, () => { chips(t.x); land("hitspark"); });
      } else { claws(t.x - 8, t.y, "#c8d0dc", 1.4, -10, 40); claws(t.x + 8, t.y, "#fff", 1.4, 12, 130); at(220, () => { chips(t.x); land("hitspark"); }); }
      break; }
    default: fly("eshot", sx, sy, t.x, t.y, 300, 0, 1.1); at(300, () => land("claw"));
  }
}

// ---------- Golden word and fog effects (solo) ----------
function roundFx(kind, key){
  const sc = $("scene"); if(!sc || !sc.animate) return;
  const sr = sc.getBoundingClientRect(), k = (sr.width / sc.offsetWidth) || 1;
  const r = $("w0").getBoundingClientRect(), x0 = (r.left - sr.left)/k, w = r.width/k, y0 = (r.top - sr.top)/k;
  const mk = (c, x, y) => { const e = document.createElement("div"); e.className = "fxo " + c; e.style.left = x + "px"; e.style.top = y + "px"; sc.appendChild(e); return e; };
  const fin = (e, kf, opt) => { e.animate(kf, opt).onfinish = () => e.remove(); };
  const at = (ms, fn) => setTimeout(fn, ms), rnd = m => (Math.random() - .5) * m;
  if(kind === "gold"){
    // A golden flash over the word and sparkles rising off it
    const f = mk("goldflash", x0 + w/2, y0 + 20); fin(f, [{transform:"translate(-50%,-50%) scaleX(.2)", opacity:1},{transform:"translate(-50%,-50%) scaleX(1)", opacity:.9, offset:.4},{transform:"translate(-50%,-50%) scaleX(1.1)", opacity:0}], {duration:700, easing:"ease-out"});
    for(let i = 0; i < 14; i++) at(i*45, () => { const e = mk("sparkle", x0 + Math.random()*w, y0 + 20 + rnd(20));
      fin(e, [{transform:"translate(-50%,-50%) scale(.3) rotate(0deg)", opacity:1},{transform:`translate(calc(-50% + ${rnd(40)}px), calc(-50% - ${50 + Math.random()*70}px)) scale(1) rotate(180deg)`, opacity:0}], {duration:800}); });
  } else if(kind === "fog"){
    const W = sc.offsetWidth, H = sc.offsetHeight;
    const haze = (c, dur, peak) => { const h = mk("haze " + c, 0, 0); fin(h, [{opacity:0},{opacity:peak, offset:.25},{opacity:peak, offset:.7},{opacity:0}], {duration:dur}); };
    if(key === "sand"){
      // Sandstorm: a tan haze, streaks of sand racing across, and big sand clouds blowing past
      haze("sand", 2200, .55);
      for(let i = 0; i < 28; i++) at(i*55, () => { const e = mk("sandstreak", W + 100, Math.random()*H);
        fin(e, [{transform:"translate(0,-50%)", opacity:.9},{transform:`translate(${-(W + 400)}px,${rnd(60)}px)`, opacity:.5}], {duration:500 + Math.random()*350, easing:"linear"}); });
      for(let i = 0; i < 4; i++) at(i*300, () => { const e = mk("sandcloud", W + 120, 100 + Math.random()*(H - 250));
        fin(e, [{transform:"translate(0,-50%) scale(1.4)", opacity:.9},{transform:`translate(${-(W + 400)}px,-50%) scale(2)`, opacity:.5}], {duration:1500, easing:"linear"}); });
    } else if(key === "leaf"){
      // Leaf storm: leaves whirl down across the arena
      haze("leaf", 2200, .3);
      for(let i = 0; i < 24; i++) at(i*70, () => { const d = rnd(180), e = mk("leafbig", Math.random()*W, -20); e.style.filter = `hue-rotate(${Math.floor(Math.random()*70) - 20}deg)`;
        fin(e, [{transform:"translate(-50%,0) rotate(0deg)", opacity:1},{transform:`translate(calc(-50% + ${d}px),${H*.35}px) rotate(260deg)`, opacity:1, offset:.35},{transform:`translate(calc(-50% - ${d}px),${H*.7}px) rotate(520deg)`, opacity:1, offset:.7},{transform:`translate(calc(-50% + ${d/2}px),${H + 30}px) rotate(780deg)`, opacity:0}], {duration:1700 + Math.random()*600}); });
    } else if(key === "snow"){
      // Blizzard: a white-out haze and snow driving sideways
      haze("snow", 2200, .6);
      for(let i = 0; i < 46; i++) at(i*40, () => { const e = mk("snow", Math.random()*(W + 300), -10); const z = .8 + Math.random()*1.6;
        fin(e, [{transform:`translate(0,0) scale(${z})`, opacity:1},{transform:`translate(${-W*.6}px,${H + 30}px) scale(${z})`, opacity:.6}], {duration:650 + Math.random()*400, easing:"linear"}); });
    } else if(key === "ash"){
      // Ash cloud: dark smoke drifting by, grey ash falling, a few embers
      haze("ash", 2400, .5);
      for(let i = 0; i < 5; i++) at(i*250, () => { const e = mk("ashcloud", W + 100, 80 + Math.random()*(H - 260));
        fin(e, [{transform:"translate(0,-50%) scale(1)", opacity:.9},{transform:`translate(${-(W + 350)}px,-50%) scale(1.5)`, opacity:.4}], {duration:1800, easing:"linear"}); });
      for(let i = 0; i < 26; i++) at(i*60, () => { const e = mk("ashflake", Math.random()*W, -10), d = rnd(80);
        fin(e, [{transform:"translate(0,0)", opacity:.9},{transform:`translate(${d}px,${H + 20}px) rotate(300deg)`, opacity:.5}], {duration:1400 + Math.random()*700}); });
      for(let i = 0; i < 8; i++) at(i*150, () => { const e = mk("ember", Math.random()*W, H - 30);
        fin(e, [{transform:"translate(-50%,-50%) scale(1)", opacity:1},{transform:`translate(${rnd(60)}px,${-120 - Math.random()*120}px) scale(.3)`, opacity:0}], {duration:900}); });
    } else {
      // Fog: mist rolls across the whole arena
      for(let i = 0; i < 7; i++) at(i*120, () => { const y = 80 + Math.random()*(H - 200), e = mk("mist", -80, y);
        fin(e, [{transform:"translate(0,-50%) scale(1)", opacity:0},{opacity:.85, offset:.3},{transform:`translate(${W + 160}px,-50%) scale(1.3)`, opacity:0}], {duration:1900 + Math.random()*500}); });
    }
  }
}

// ---------- Boss attacks: roots, sand, ice beam, fire breath, sword slash ----------
function bossAttackFx(sig, c){
  const {mk, fin, at, fly, land, a, t, dir} = c, rnd = m => (Math.random() - .5) * m;
  if(sig === "regrow"){
    // Elder Treant: thorned roots burst out of the ground under you
    [-46, 0, 46].forEach((off, n) => at(n*80, () => {
      const e = mk("vine", t.x + off, c.gy), r = off/3 + rnd(10);
      fin(e, [{transform:`translate(-50%,-100%) rotate(${r}deg) scaleY(0)`, opacity:1},
              {transform:`translate(-50%,-100%) rotate(${r}deg) scaleY(1)`, opacity:1, offset:.35},
              {transform:`translate(-50%,-100%) rotate(${r + 8}deg) scaleY(1)`, opacity:1, offset:.7},
              {transform:`translate(-50%,-100%) rotate(${r + 8}deg) scaleY(.9)`, opacity:0}], {duration:420, easing:"ease-out"});
    }));
    at(260, () => land("leafburst"));
  } else if(sig === "curse"){
    // Sand Pharaoh: a blast of sand
    const sx = a.x + 50*dir, sy = a.y;
    for(let n = 0; n < 16; n++) at(n*14, () => { const oy = rnd(40), e = mk("grain", sx, sy + oy);
      fin(e, [{transform:"translate(-50%,-50%) scale(1)", opacity:1},
              {transform:`translate(calc(-50% + ${t.x - sx + rnd(40)}px), calc(-50% + ${t.y - sy - oy + rnd(40)}px)) scale(1.6)`, opacity:.9}], {duration:270, easing:"ease-in"}); });
    at(300, () => land("sandcloud"));
  } else if(sig === "flash"){
    // Frost Giant: an ice beam
    const sx = a.x + 40*dir, sy = a.y - 10, dx = t.x - sx, dy = t.y - sy, ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const b = mk("beam", sx, sy); b.style.width = Math.hypot(dx, dy) + "px";
    const tf = s => `translate(0,-50%) rotate(${ang}deg) scaleX(${s})`;
    fin(b, [{transform:tf(0), opacity:1},{transform:tf(1), opacity:1, offset:.3},{transform:tf(1), opacity:1, offset:.75},{transform:tf(1), opacity:0}], {duration:420, easing:"ease-out"});
    at(130, () => { land("icehit");
      for(let n = 0; n < 7; n++){ const e = mk("shard", t.x + rnd(30), t.y + 20), r = rnd(160);
        fin(e, [{transform:`translate(-50%,-100%) rotate(${r}deg) scale(.3)`, opacity:1},{transform:`translate(calc(-50% + ${rnd(120)}px), calc(-100% - ${30 + Math.random()*60}px)) rotate(${r + 120}deg) scale(1)`, opacity:0}], {duration:420}); } });
  } else if(sig === "phase"){
    // Lava Dragon: fire breath (longer and bigger once it is enraged)
    const rage = G.p[1].enraged, n = rage ? 16 : 11, sx = a.x + 45*dir, sy = a.y - 20;
    for(let i = 0; i < n; i++) at(i*22, () => { const e = mk("flame", sx, sy), ex = t.x + rnd(50), ey = t.y + rnd(60);
      e.animate([{transform:"translate(-50%,-50%) scale(.4)", opacity:1},{transform:`translate(calc(-50% + ${ex - sx}px), calc(-50% + ${ey - sy}px)) scale(${rage ? 2.1 : 1.7})`, opacity:.85}],
        {duration:300, easing:"ease-in"}).onfinish = () => e.remove(); });
    at(300, () => land("blast"));
  } else {
    // Medieval King: two heavy sword slashes
    const sl = (rot, dy, dl) => at(dl, () => { const e = mk("kslash", t.x, t.y + dy);
      fin(e, [{transform:`translate(-50%,-50%) rotate(${rot}deg) scaleX(.1)`, opacity:1},
              {transform:`translate(-50%,-50%) rotate(${rot}deg) scaleX(1.1)`, opacity:1, offset:.4},
              {transform:`translate(-50%,-50%) rotate(${rot}deg) scaleX(1.25)`, opacity:0}], {duration:300}); });
    sl(-30, -10, 60); sl(32, 10, 170);
    at(200, () => land("spark"));
  }
}

// ---------- Boss signature effects: regrowth, curse, flash freeze, dragon phase ----------
function sigFx(kind, n){
  const sc = $("scene"); if(!sc || !sc.animate) return;
  const sr = sc.getBoundingClientRect(), k = (sr.width / sc.offsetWidth) || 1;
  const box = i => { const r = $("f"+i).getBoundingClientRect(); return {x:(r.left + r.width/2 - sr.left)/k, y:(r.top + r.height*0.55 - sr.top)/k, bot:(r.bottom - sr.top)/k}; };
  const mk = (c, x, y) => { const e = document.createElement("div"); e.className = "fxo " + c;
    if(x !== undefined){ e.style.left = x + "px"; e.style.top = y + "px"; } sc.appendChild(e); return e; };
  const fin = (e, kf, opt) => { e.animate(kf, opt).onfinish = () => e.remove(); };
  const at = (ms, fn) => setTimeout(fn, ms), rnd = m => (Math.random() - .5) * m;
  const b = box(1), h = box(0);
  if(kind === "regrow"){
    // Green glow, leaves rising off the Treant, and a +HP number
    $("f1").animate([{filter:"drop-shadow(0 0 0 #7dff7a)"},{filter:"drop-shadow(0 0 18px #7dff7a) brightness(1.3)"},{filter:"drop-shadow(0 0 0 #7dff7a)"}], {duration:800});
    for(let i = 0; i < 12; i++) at(i*60, () => { const e = mk("leafp", b.x + rnd(120), b.bot - 20 - Math.random()*40);
      fin(e, [{transform:"translate(-50%,-50%) rotate(0deg)", opacity:1},{transform:`translate(calc(-50% + ${rnd(40)}px), calc(-50% - ${90 + Math.random()*70}px)) rotate(${rnd(360)}deg)`, opacity:0}], {duration:800}); });
    pop(1, "+" + n, "heal");
  } else if(kind === "curse"){
    // Purple runes fly to you, a magic circle spins around you, and your word flips like a mirror
    for(let i = 0; i < 7; i++) at(i*70, () => { const e = mk("rune", b.x, b.y);
      fin(e, [{transform:"translate(-50%,-50%) rotate(45deg) scale(.5)", opacity:1},{transform:`translate(calc(-50% + ${h.x - b.x + rnd(60)}px), calc(-50% + ${h.y - b.y + rnd(60) - 30}px)) rotate(405deg) scale(1)`, opacity:.9}], {duration:380, easing:"ease-in"}); });
    at(450, () => {
      const r = mk("cursering", h.x, h.y - 20);
      fin(r, [{transform:"translate(-50%,-50%) scale(.2) rotate(0deg)", opacity:1},{transform:"translate(-50%,-50%) scale(1.7) rotate(180deg)", opacity:0}], {duration:600});
      const v = mk("vig purple"); fin(v, [{opacity:0},{opacity:1, offset:.25},{opacity:0}], {duration:700});
      $("w0").animate([{transform:"scaleX(-1)"},{transform:"scaleX(1)"}], {duration:450, easing:"steps(5)"});   // the word flips like a mirror (the banner is a separate element, so it is not affected)
    });
    bigPop("CURSED!", "purple low");   // sits lower than the round's own pop-ups so they never overlap
  } else if(kind === "flash"){
    // Your typing box freezes over, ice crystals pop up around you, the screen edges frost
    const tb = $("pn0").querySelector(".typebox"); tb.classList.add("frozen"); at(1250, () => tb.classList.remove("frozen"));
    const v = mk("vig ice"); fin(v, [{opacity:0},{opacity:1, offset:.2},{opacity:0}], {duration:1200});
    for(let i = 0; i < 8; i++) at(i*40, () => { const e = mk("shard", h.x + rnd(150), b.bot - 10 - Math.random()*30), r = rnd(40);
      fin(e, [{transform:`translate(-50%,-100%) rotate(${r}deg) scaleY(0)`, opacity:1},{transform:`translate(-50%,-100%) rotate(${r}deg) scaleY(1.3)`, opacity:1, offset:.2},{transform:`translate(-50%,-100%) rotate(${r}deg) scaleY(1.3)`, opacity:1, offset:.8},{transform:`translate(-50%,-100%) rotate(${r}deg) scaleY(1.3)`, opacity:0}], {duration:1100}); });
    bigPop("FLASH FREEZE!", "red");
  } else if(kind === "phase"){
    // Dragon roars: shockwave, red flash, embers, hard shake, and a red glow that stays on it
    $("f1").classList.add("enraged");
    const w = mk("shock", b.x, b.y); fin(w, [{transform:"translate(-50%,-50%) scale(.2)", opacity:1},{transform:"translate(-50%,-50%) scale(5)", opacity:0}], {duration:650, easing:"ease-out"});
    const v = mk("vig rage"); fin(v, [{opacity:0},{opacity:1, offset:.2},{opacity:0}], {duration:700});
    sc.animate([{transform:"translate(0,0)"},{transform:"translate(-10px,5px)"},{transform:"translate(10px,-5px)"},{transform:"translate(-8px,-4px)"},{transform:"translate(8px,4px)"},{transform:"translate(0,0)"}], {duration:500});
    for(let i = 0; i < 14; i++) at(i*35, () => { const e = mk("ember", b.x + rnd(110), b.bot - 30);
      fin(e, [{transform:"translate(-50%,-50%) scale(1.2)", opacity:1},{transform:`translate(calc(-50% + ${rnd(60)}px), calc(-50% - ${100 + Math.random()*100}px)) scale(.3)`, opacity:0}], {duration:700}); });
  }
}

// Keep the message line inside its box: shrink the font until it fits
function fitMsg(){
  const m = $("msg"); let s = 28; m.style.fontSize = s + "px";
  while(m.scrollHeight > m.clientHeight + 1 && s > 14){ s--; m.style.fontSize = s + "px"; }
}
new MutationObserver(fitMsg).observe($("msg"), {childList:true, characterData:true, subtree:true});

function hurt(i, dmg){
  const p = G.p[i];
  if(i === 1 && p.guards > 0){
    play($("f0"), "atk"); p.guards--; G.lastBlock = "guard";
    attackFx(0, 1, true);
    setTimeout(() => { guardDown(); shieldBreak(1, true); pop(i, "💂 guard blocked", "blk"); }, 300);
    return 0;
  }
  G.lastBlock = "shield";
  play($("f"+i), "hit"); play($("f"+(1-i)), "atk");
  if(p.shield){
    p.shield = false; attackFx(1-i, i, true); netFx(i, 0, true);
    setTimeout(() => { shieldBreak(i, false); pop(i, "🛡️ blocked", "blk"); }, 300);
    return 0;
  }
  if(p.dr && p.dr !== 1) dmg = Math.max(1, Math.round(dmg * p.dr));   // Knight's damage reduction
  G.p[1-i].dealt += dmg;                                                // total damage dealt (for results)
  p.hp = Math.max(0, p.hp - dmg);
  if(i === 1 && p.sig === "phase" && !p.enraged && p.hp > 0 && p.hp <= p.max / 2){
    p.enraged = true; bigPop("DRAGON ENRAGED!", "red"); sigFx("phase");
  }
  attackFx(1-i, i, false); netFx(i, dmg, false);
  setTimeout(() => pop(i, "−" + dmg, dmg >= 22 ? "dmg crit" : "dmg"), 300);
  return dmg;
}

function endRound(text, target){
  G.busy = true; cancelAnimationFrame(raf);
  if(G.mode==="single" && G.p[0].poison > 0 && G.p[1].hp > 0){
    G.p[0].hp = Math.max(0, G.p[0].hp - 3); G.p[0].poison--; text += " ☠️ Poison −3 HP";
  }
  setMsg(text); draw();
  if(NET.on && NET.host) NET.send({t:"end"});
  const id = runId;
  setTimeout(() => {
    if(id !== runId) return;
    if(G.mode==="single"){
      if(G.p[0].hp <= 0) return finish();
      if(G.p[1].hp <= 0){
        G.kills++;
        if(G.adv) return advWin();
        G.score += G.level*50; G.level++;
        spawn(G.level % 5 === 0 ? "boss" : "normal");
        G.p[0].hp = Math.min(G.p[0].max, G.p[0].hp + 15);
        const mg = milestoneGlory(G.level); G.mileGlory += mg;
        $("msg").textContent = "Enemy defeated! Level " + G.level + (G.p[1].mega ? " – MEGA BOSS!" : G.p[1].boss ? " – BOSS FIGHT!" : "") + (mg ? ` 🏆 Milestone: +${mg} Glory!` : "");
        if(mg) bigPop(`MILESTONE +${mg} GLORY`, "gold low");
        draw();
        return setTimeout(() => { if(id === runId) nextRound(); }, 1000);
      }
    } else if(G.p.some(p => p.hp <= 0)){
      G.fw = G.fw || [0, 0]; G.fight = G.fight || 1;
      const d0 = G.p[0].hp <= 0, d1 = G.p[1].hp <= 0, w = d0 === d1 ? -1 : d1 ? 0 : 1;   // -1 = double KO, nobody scores
      if(w >= 0) G.fw[w]++;
      if(G.fw.some(x => x >= 2)) return NET.on ? netOver() : finish();
      return nextFight(w);
    }
    nextRound();
  }, 1100);
}

// Best of 3: the first to win 2 fights takes the match. Each new fight starts with full HP and the starting power-ups.
function nextFight(w){
  const id = runId;
  G.fight = (G.fight || 1) + 1; G.round = 0;
  G.p.forEach(p => { p.max = p.m0 || p.max; p.hp = p.max; p.inv = [...(p.i0 || [])]; p.shield = false; p.bomb = false; p.fury = 0; p.streak = 0; p.poison = 0; p.rage = 0; p.guards = 0; p.locked = false; });
  [0, 1].forEach(i => { $("f" + i).classList.remove("dead", "enraged"); $("i" + i).value = ""; });
  const txt = w < 0 ? "DOUBLE KO!" : G.p[w].name + " WINS THE FIGHT!";
  setMsg((w < 0 ? "Double KO! Nobody scores." : G.p[w].name + " takes the fight.") + ` Fight ${G.fight} of 3 is next.`);
  if(NET.on && NET.host) NET.send({t:"fight", fw:G.fw, n:G.fight});
  bigPop(txt, "gold"); draw();
  setTimeout(() => { if(id === runId && G && G.mode === "pvp") nextRound(); }, 2600);
}
function draw(){
  G.p.forEach((p,i) => {
    const pct = p.hp/p.max*100, h = $("h"+i);
    $("f"+i).classList.toggle("dead", p.hp <= 0);
    $("f"+i).classList.toggle("shielded", !!p.shield || (p.guards || 0) > 0);
    $("f"+i).classList.toggle("gshield", !p.shield && (p.guards || 0) > 0);
    h.style.width = pct + "%";
    h.style.backgroundColor = pct > 50 ? "var(--ok)" : pct > 25 ? "var(--warn)" : "var(--bad)";
    $("t"+i).textContent = `${p.hp} / ${p.max} HP${p.shield ? " 🛡️" : ""}${p.bomb ? " 💣" : ""}${p.fury > 0 ? " 🔥" : ""}${p.rage ? " 💢" : ""}${p.poison > 0 ? " ☠️" : ""}`;
    const fxEl = $("f"+i), mark = fxEl.querySelector(".armed");
    if(G.mode === "single" && p.bomb && !mark) fxEl.insertAdjacentHTML("beforeend", `<span class="armed">${sprite("💣")}</span>`);
    else if((!p.bomb || G.mode !== "single") && mark) mark.remove();
    $("inv"+i).innerHTML = p.inv.map((k,s) => `<button class="pw" data-i="${i}" data-s="${s}" title="${POWERS[k].name}">${sprite(POWERS[k].icon)}<small>${s+1}</small></button>`).join("");
  });
  $("score").textContent = G.score;
  $("pn0").classList.toggle("low", G.p[0].hp > 0 && G.p[0].hp / G.p[0].max <= 0.25);
  $("combo").innerHTML = G.mode==="single" ? `Combo <b>${G.combo}</b>` : "";
  $("info").innerHTML = G.adv ? `${REALMS[G.realm].icon} <b>${REALMS[G.realm].name}</b>, ${G.kind === "boss" ? "guardian fight" : "stage " + (G.step + 1) + " of 4"}`
    : G.mode==="single" ? `Level <b>${G.level}</b> · Best <b>${Math.max(META.bestLevel || 0, G.level)}</b>`
    : `Fight <b>${G.fight || 1}</b> of 3 · Round <b>${G.round}</b>${G.round > 15 ? " 🔥 <b>SUDDEN DEATH</b>" : ""} · ${esc(G.p[0].name)} <b>${(G.fw || [0, 0])[0]}</b> – <b>${(G.fw || [0, 0])[1]}</b> ${esc(G.p[1].name)}`;
  if(NET.on && NET.host) netState();
}

const wpm = p => p.time > 0 ? Math.round((p.correct/5) / (p.time/60)) : 0;
const accp = p => p.chars ? Math.round(p.correct/p.chars*100) : 0;

function finish(won){
  let html = "";
  if(G.mode==="single"){
    const best = Math.max(G.score, +localStorage.getItem("keystrikeHigh")||0);
    const isNew = G.score >= best && G.score > 0;
    try{ localStorage.setItem("keystrikeHigh", best); }catch(e){}
    $("hs").textContent = best;
    const p = G.p[0];
    const newLvl = !G.adv && G.level > (META.bestLevel || 0);
    if(!G.adv) META.bestLevel = Math.max(META.bestLevel || 0, G.level);
    const gs = Math.floor(G.score / 150), gw = won ? 20 : 0, gr = G.adv ? G.realm * 3 : 0, gm = G.mileGlory || 0;
    const glory = gs + gw + gr + gm;
    META.glory += glory; saveMeta(); $("bl").textContent = META.bestLevel || 0;
    const parts = [`score +${gs}`, gw && `victory +${gw}`, gr && `realms +${gr}`, gm && `milestones +${gm}`].filter(Boolean).join(", ");
    html = `<h2>${won ? "🏆 Adventure complete!" : "Game over"}</h2><table>
      ${G.adv ? `<tr><th>Realm</th><td>${REALMS[G.realm].icon} ${REALMS[G.realm].name}</td></tr>` : ""}
      <tr><th>Level reached</th><td>${G.level}${newLvl ? " (new best!)" : ""}</td></tr>
      ${G.adv ? "" : `<tr><th>Best level</th><td>${META.bestLevel}</td></tr>`}
      <tr><th>Enemies defeated</th><td>${G.kills || 0}</td></tr>
      <tr><th>Score</th><td>${G.score}${isNew ? " (new high score!)" : ""}</td></tr>
      <tr><th>Typing speed</th><td>${wpm(p)} WPM</td></tr>
      <tr><th>Accuracy</th><td>${accp(p)}%</td></tr>
      <tr><th>Glory earned</th><td>+${glory}</td></tr></table>
      <p class="hmsg">${parts}.<br>You now have <b>${META.glory}</b> Glory. ${nextGoal()}</p>`;
  } else {
    const [a,b] = G.p, fw = G.fw || [0, 0], win = fw[0] !== fw[1] ? (fw[0] > fw[1] ? a : b) : (a.hp > 0 ? a : b), on = G.online;
    html = `<h2>${on && win === a ? "🏆 " : ""}${esc(win.name)} wins the match ${Math.max(...fw)}–${Math.min(...fw)}!</h2><table>
      <tr><th></th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr>
      <tr><th>HP left (last fight)</th><td>${a.hp}</td><td>${b.hp}</td></tr>
      <tr><th>Damage dealt</th><td>${a.dealt}</td><td>${b.dealt}</td></tr>
      <tr><th>Rounds won</th><td>${a.wins}</td><td>${b.wins}</td></tr>
      <tr><th>Speed</th><td>${wpm(a)} WPM</td><td>${wpm(b)} WPM</td></tr>
      <tr><th>Accuracy</th><td>${accp(a)}%</td><td>${accp(b)}%</td></tr>
      <tr><th>Words typed</th><td>${a.words}</td><td>${b.words}</td></tr>
      <tr><th>Fumbles</th><td>${a.fumbles}</td><td>${b.fumbles}</td></tr></table>`;
    if(on){ META.pvp = META.pvp || {w:0, l:0}; if(win === a) META.pvp.w++; else META.pvp.l++; saveMeta(); }
  }
  if(NET.on){
    $("resBox").innerHTML = html + `<p class="hmsg" id="rmNote">${NET.oppRematch ? "Your rival wants a rematch!" : ""}</p><button id="again">${NET.oppRematch ? "Accept rematch" : "Rematch"}</button> <button class="ghost" id="home">Menu</button>`;
    $("again").onclick = netRematch; $("home").onclick = () => { netClose(); clearBg(); show("menu"); };
    return show("results");
  }
  $("resBox").innerHTML = html + `<button id="again">Play again</button> <button class="ghost" id="home">Menu</button>`;
  const mode = G.adv ? "adventure" : G.mode;
  $("again").onclick = () => start(mode);
  $("home").onclick = () => { clearBg(); show("menu"); };
  show("results");
}

[0,1].forEach(i => {
  const inp = $("i"+i);
  inp.addEventListener("input", () => {
    if(!G || G.busy) return;
    renderWords();
    const v = inp.value, k = v.length - 1;
    if(k >= 0 && inp._n < v.length){ if(v[k] !== G.word[k]) shake(inp); }
    inp._n = v.length;
    if(NET.on && i === 0) NET.send({t:"prog", typed:v});
    if(v.length >= G.word.length) trySubmit(i);
  });
  inp.addEventListener("keydown", e => {
    if(e.key==="Enter") trySubmit(i);
    if(["1","2","3"].includes(e.key)){ e.preventDefault(); tryPower(i, +e.key-1); }
  });
});

function leave(){
  if($("pvp").classList.contains("on")){ netClose(); clearBg(); show("menu"); return; }
  const inRun = $("game").classList.contains("on") || $("map").classList.contains("on");
  if(G && inRun && !confirm("Leave this game? Your progress will be lost.")) return;
  runId++; cancelAnimationFrame(raf); if(G) G.busy = true; netClose();
  clearBg(); show("menu");
}

document.addEventListener("click", e => {
  if(e.target.closest(".back")) return leave();
  const b = e.target.closest(".pw"); if(!b) return;
  tryPower(+b.dataset.i, +b.dataset.s); $("i"+b.dataset.i).focus();
});

$("bAdv").onclick = () => start("adventure");
$("bSingle").onclick = () => start("single");
$("bPvp").onclick = () => pvpMenu();
try{ $("hs").textContent = localStorage.getItem("keystrikeHigh") || 0; }catch(e){}

// Esc also goes back to the main menu
document.addEventListener("keydown", e => {
  if(e.key === "Escape" && !$("menu").classList.contains("on")) leave();
});


// ---------- Online PvP: host a game, share the code, join with the code. Peer to peer, no server of your own needed. ----------
const PEER_PREFIX = "keystrike-";
const LOCALNET = /[?&]net=local/.test(location.search);   // test mode: two browser tabs on the same computer
const NET = {on:false, host:false, conn:null, peer:null, ch:null, code:"", lat:0, myHero:null, oppHero:null, ready:false, oppReady:false, starting:false, timer:null, iRematch:false, oppRematch:false,
  send(m){ try{ if(NET.conn && NET.conn.open !== false) NET.conn.send(m); }catch(e){} }};
const PVP_HEROES = {
  knight:{name:"Knight", gif:"knight.gif", icon:"🛡️", max:105, dm:1.0, dr:0.9, perf:1.25, furyAt:5, fz:2000, inv:["shield"], perk:"Iron Will: takes 10% less damage."},
  wizard:{name:"Wizard", gif:"wizard.gif", icon:"🧙", max:95, dm:1.2, dr:1, perf:1.25, furyAt:3, fz:2000, inv:["bomb"], perk:"Arcane Fury: Fury after 3 hits in a row (others need 5)."},
  rogue:{name:"Rogue", gif:"rogue.gif", icon:"🥷", max:105, dm:1.0, dr:1, perf:1.5, furyAt:5, fz:3000, inv:["freeze","heal"], perk:"Precision: Perfect hits do +50% (others +25%). Freeze lasts 3s."}
};
const netFx = (c, dmg, blocked) => { if(NET.on && NET.host) NET.send({t:"fx", c, dmg, blocked}); };
const netCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from({length:5}, () => A[Math.floor(Math.random()*A.length)]).join(""); };

const esc = t => String(t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const cleanName = (t, d) => (String(t || "").replace(/[^\w .\-]/g, "").trim().slice(0, 12)) || d;
let PN = {a:"Player 1", b:"Player 2"};   // a = you (and Player 1 on the same keyboard), b = Player 2 on the same keyboard
try{ PN = Object.assign(PN, JSON.parse(localStorage.getItem("keystrikeNames") || "{}")); }catch(e){}
const saveNames = () => { try{ localStorage.setItem("keystrikeNames", JSON.stringify(PN)); }catch(e){} };

function netClose(){
  clearInterval(NET.timer);
  try{ NET.ch && NET.ch.postMessage({from:NET.host ? "host" : "guest", bye:1}); }catch(e){}   // test mode: say goodbye before closing
  try{ NET.conn && NET.conn.close && NET.conn.close(); }catch(e){}
  try{ NET.peer && NET.peer.destroy(); }catch(e){}
  try{ NET.ch && NET.ch.close(); }catch(e){}
  Object.assign(NET, {myRealm:undefined, oppRealm:undefined, arenaStage:false, aReady:false, oppAReady:false, oppName:"", on:false, host:false, conn:null, peer:null, ch:null, code:"", lat:0, myHero:null, oppHero:null, ready:false, oppReady:false, starting:false, timer:null, iRematch:false, oppRematch:false});
}
function netLost(){
  if(!NET.conn) return;
  netClose(); runId++; cancelAnimationFrame(raf); if(G) G.busy = true; clearBg();
  pvpMenu("Your opponent left the game.");
}
function netBind(conn){
  NET.conn = conn;
  NET.send({t:"name", name:PN.a});
  if(conn.on){ conn.on("data", netRecv); conn.on("close", netLost); conn.on("error", netLost); }
  if(NET.host){ NET.timer = setInterval(() => NET.send({t:"ping", ts:performance.now()}), 2000); NET.send({t:"ping", ts:performance.now()}); }
}
// Host: get a code and wait. cb(event, data): "code", "joined", "error"
function netOpenHost(cb){
  netClose(); NET.host = true;
  if(LOCALNET){
    const code = netCode(); NET.code = code; NET.ch = new BroadcastChannel("ks-" + code);
    NET.ch.onmessage = ev => { const d = ev.data; if(d.from === "host") return;
      if(d.bye) return netLost();
      if(d.hello && !NET.conn){ netBind({open:true, send:m => NET.ch.postMessage({from:"host", m}), close(){ NET.ch && NET.ch.close(); }}); NET.ch.postMessage({from:"host", welcome:1}); cb("joined"); }
      else if(d.m) netRecv(d.m); };
    return setTimeout(() => cb("code", code), 50);
  }
  if(typeof Peer === "undefined") return cb("error", "Online play needs an internet connection (the connection library did not load).");
  const code = netCode(); NET.code = code;
  const peer = new Peer(PEER_PREFIX + code); NET.peer = peer;
  peer.on("open", () => cb("code", code));
  peer.on("error", e => { if(e.type === "unavailable-id") netOpenHost(cb); else cb("error", "Could not reach the matchmaking service (" + e.type + "). Check your internet and try again."); });
  peer.on("connection", c => { if(NET.conn){ c.close(); return; } c.on("open", () => { netBind(c); cb("joined"); }); });
}
// Guest: connect to a code. cb(event, data): "connected", "error"
function netOpenJoin(code, cb){
  netClose(); NET.host = false; NET.code = code;
  let done = false; const fail = m => { if(done) return; done = true; netClose(); cb("error", m); };
  const timeout = setTimeout(() => fail("Could not connect. Check the code and try again."), 12000);
  const ok = () => { if(done) return; done = true; clearTimeout(timeout); cb("connected"); };
  if(LOCALNET){
    NET.ch = new BroadcastChannel("ks-" + code);
    NET.ch.onmessage = ev => { const d = ev.data; if(d.from === "guest") return;
      if(d.bye) return netLost();
      if(d.welcome){ NET.conn = {open:true, send:m => NET.ch.postMessage({from:"guest", m}), close(){ NET.ch && NET.ch.close(); }}; ok(); }
      else if(d.m) netRecv(d.m); };
    NET.ch.postMessage({from:"guest", hello:1}); return;
  }
  if(typeof Peer === "undefined") return fail("Online play needs an internet connection (the connection library did not load).");
  const peer = new Peer(); NET.peer = peer;
  peer.on("error", e => fail(e.type === "peer-unavailable" ? "No game found with that code." : "Could not reach the matchmaking service (" + e.type + ")."));
  peer.on("open", () => { const c = peer.connect(PEER_PREFIX + code, {reliable:true}); c.on("open", () => { netBind(c); ok(); }); });
}

function freezeLocal(ms){
  const inp = $("i0"), r = G.round; inp.disabled = true;
  setTimeout(() => { if(G && G.round === r && !G.busy && !G.p[0].locked){ inp.disabled = false; inp.focus(); } }, ms);
}
function tryPower(i, slot){
  if(!NET.on) return usePower(i, slot);
  if(i !== 0 || !G || G.busy) return;
  if(NET.host) usePower(0, slot); else NET.send({t:"pw", slot});
}
function trySubmit(i){
  if(!NET.on) return submit(i);
  if(i !== 0 || !G || G.busy || G.p[0].locked) return;
  const typed = $("i0").value, secs = (performance.now() - G.tStart) / 1000;
  $("i0").disabled = true;
  // The host waits one network trip before counting its own finish, so the guest gets a fair chance
  if(NET.host) setTimeout(() => submit(0, {typed, secs}), NET.lat || 0); else NET.send({t:"sub", typed, secs});
}
// Both players see the same short countdown, then the word appears and the clock starts
function onlineBegin(delay, host){
  cancelAnimationFrame(raf); G.busy = true; G.hideWord = true;
  const r = G.round, id = runId;
  if(host) NET.send({t:"round", n:G.round, word:G.word, rev:G.rev, gold:G.gold, fog:G.fog, tLimit:G.tLimit, delay});
  draw(); renderWords(); $("tfill").style.width = "100%"; $("tfill").style.backgroundColor = "";
  bigPop("GET READY!", "gold low", true);
  setTimeout(() => {
    if(id !== runId || !G || G.round !== r) return;
    G.hideWord = false; G.busy = false; G.tStart = performance.now();
    $("i0").disabled = false; $("i0").focus(); renderWords(); bigPop("GO!", "orange", true);
    if(G.gold) roundFx("gold"); if(G.fog) roundFx("fog", curRealm().wx.key);
    raf = requestAnimationFrame(tick);
  }, delay);
}
function netState(){ NET.send({t:"state", r:G.round, p:G.p.map(p => ({hp:p.hp, max:p.max, inv:p.inv, shield:p.shield, bomb:p.bomb, fury:p.fury, streak:p.streak, locked:p.locked, wins:p.wins, dealt:p.dealt}))}); }
function netOver(){ NET.send({t:"over", fw:G.fw, p:G.p.map(p => ({hp:p.hp, chars:p.chars, correct:p.correct, time:p.time, words:p.words, wins:p.wins, dealt:p.dealt, fumbles:p.fumbles}))}); finish(); }
function netRematch(){
  NET.send({t:"rematch"}); NET.iRematch = true;
  if(NET.oppRematch) return rematchGo();
  const b = $("again"); if(b){ b.disabled = true; b.textContent = "Waiting for rival…"; }
}
function rematchGo(){ NET.iRematch = NET.oppRematch = false; NET.ready = false; NET.oppReady = false; NET.arenaStage = NET.aReady = NET.oppAReady = false; NET.myRealm = NET.oppRealm = undefined; pvpSelect(); }   // keeps your character

function netStartMatch(m){
  NET.iRematch = NET.oppRematch = false;
  NET.on = true; NET.starting = false; runId++; cancelAnimationFrame(raf); clearBg();
  const me = NET.host ? 0 : 1, order = NET.host ? [0, 1] : [1, 0], H = c => PVP_HEROES[m.h[c]];
  const mkP = c => { const h = H(c), p = newPlayer(c === me ? PN.a : (NET.oppName || "Rival"), h.max); Object.assign(p, {dm:h.dm, dr:h.dr, perf:h.perf, furyAt:h.furyAt, fz:h.fz, cls:m.h[c]}); h.inv.forEach(k => p.inv.push(k)); p.i0 = [...p.inv]; return p; };
  G = { mode:"pvp", online:true, adv:false, realm:m.realm || 0, step:0, coins:0, tbonus:0, goldy:0, dmgmult:1, kind:"normal", round:0, level:1, score:0, combo:0, busy:true, word:"", tStart:0, tLimit:0, p:order.map(mkP) };
  $("game").appendChild($("tip"));
  $("n0").textContent = PN.a + " · " + H(me).name; $("n1").textContent = (NET.oppName || "Rival") + " · " + H(1 - me).name;
  $("f0").innerHTML = heroFig(H(me).gif, H(me).icon); $("f1").innerHTML = heroFig(H(1 - me).gif, H(1 - me).icon, true);
  ["f0", "f1"].forEach(id => $(id).classList.remove("dead", "enraged"));
  $("pn1").classList.remove("boss", "charging");
  $("tbar").classList.remove("enemy"); $("tlabel").textContent = "TIME";
  $("pn1").querySelector(".typebox").style.visibility = "";
  $("msg").textContent = ""; $("score").textContent = 0;
  setScene(REALMS[m.realm || 0], false);
  show("game"); draw();
  if(NET.host) setTimeout(() => { if(NET.on && G && G.online) nextRound(); }, 900);
}

function netRecv(m){
  switch(m.t){
    case "ping": NET.send({t:"pong", ts:m.ts}); break;
    case "pong": { const rtt = performance.now() - m.ts; NET.lat = Math.min(400, NET.lat ? NET.lat*0.6 + rtt/2*0.4 : rtt/2); break; }
    case "name": NET.oppName = cleanName(m.name, "Rival"); if(!m.re) NET.send({t:"name", name:PN.a, re:1});
      if($("pvp").classList.contains("on") && !NET.on) pvpRefresh(); break;
    case "hero": NET.oppHero = m.k; NET.oppName = cleanName(m.name, "Rival"); NET.oppReady = !!m.ready;
      if(NET.ready && NET.oppReady && !NET.arenaStage) pvpArena(); else if($("pvp").classList.contains("on") && !NET.on) pvpRefresh(); break;
    case "arena": NET.oppRealm = m.realm; NET.oppAReady = true;
      if(NET.arenaStage && $("pvp").classList.contains("on") && !NET.on) pvpArena();
      if(NET.host && NET.aReady) pvpHostStart(); break;
    case "fight": if(!G || !G.online || NET.host) break;
      G.fw = [m.fw[1], m.fw[0]]; G.fight = m.n; G.round = 0; ["f0", "f1"].forEach(id => $(id).classList.remove("dead", "enraged")); break;
    case "rematch": NET.oppRematch = true;
      if(NET.iRematch) rematchGo();
      else if($("results").classList.contains("on")){ const b = $("again"), n = $("rmNote");
        if(b) b.textContent = "Accept rematch"; if(n) n.textContent = "Your rival wants a rematch!"; }
      break;
    case "go": netStartMatch(m); break;
    // ----- the host runs the game; the guest shows what the host sends -----
    case "round": if(!G || !G.online || NET.host) break;
      G.round = m.n; G.word = m.word; G.rev = m.rev; G.gold = m.gold; G.fog = !!m.fog; G.tLimit = m.tLimit;
      G.p.forEach(p => p.locked = false);
      [0, 1].forEach(i => { const inp = $("i" + i); inp.value = ""; inp._n = 0; inp.disabled = true; });
      onlineBegin(m.delay, false); break;
    case "prog": if(G && G.online && !G.busy){ $("i1").value = m.typed; renderWords(); } break;
    case "sub": if(G && G.online && NET.host && !G.busy) submit(1, {typed:m.typed, secs:m.secs + (NET.lat || 0)/1000}); break;
    case "pw": if(G && G.online && NET.host) usePower(1, m.slot); break;
    case "state": if(!G || !G.online || NET.host) break;
      m.p.forEach((q, c) => Object.assign(G.p[1 - c], q)); G.round = m.r; draw();
      if(G.p[0].locked) $("i0").disabled = true; break;
    case "fx": if(!G || !G.online || NET.host) break; {
      const d = 1 - m.c, a = 1 - d;
      play($("f" + d), "hit"); play($("f" + a), "atk"); attackFx(a, d, m.blocked);
      setTimeout(() => { if(m.blocked){ shieldBreak(d, false); pop(d, "🛡️ blocked", "blk"); } else pop(d, "−" + m.dmg, m.dmg >= 22 ? "dmg crit" : "dmg"); }, 300); } break;
    case "msg": if(G && G.online && !NET.host) $("msg").textContent = m.text; break;
    case "big": if(G && G.online && !NET.host) bigPop(m.text, m.cls, true); break;
    case "end": if(G && G.online && !NET.host){ G.busy = true; cancelAnimationFrame(raf); } break;
    case "fz": if(G && G.online) freezeLocal(m.ms); break;
    case "over": if(!G || !G.online || NET.host) break;
      if(m.fw) G.fw = [m.fw[1], m.fw[0]]; m.p.forEach((q, c) => Object.assign(G.p[1 - c], q)); G.busy = true; cancelAnimationFrame(raf); draw(); finish(); break;
  }
}

// ---------- PvP screens: menu, host, join, character select ----------
function pvpMenu(msg = ""){
  netClose();
  $("pvpBox").innerHTML = `<h2>PvP</h2>${msg ? `<p class="perr">${msg}</p>` : ""}<p>Two players race to type the same word. Pick a character, then pick the venue. It is a best of 3: win 2 fights to win the match. In each fight, the first to run out of HP loses. After round 15 it becomes SUDDEN DEATH.</p>
    <div class="pnames"><label>Your name<input id="pvName" class="pnamein" maxlength="12" autocomplete="off" value="${esc(PN.a === "Player 1" ? "" : PN.a)}" placeholder="Type your name"></label></div>
    <p class="rec">Online record: <b>${(META.pvp || {}).w || 0}</b> W – <b>${(META.pvp || {}).l || 0}</b> L</p>
    <div class="menu pvm"><button id="pvHost">Host game<small>You get a code to share with a friend</small></button>
    <button id="pvJoin" class="alt">Join game<small>Type the code your friend gives you</small></button>
    <button id="pvLocal" class="ghost">Same keyboard<small>Two players on this computer</small></button></div>`;
  const sv = () => { PN.a = cleanName($("pvName").value, "Player 1"); saveNames(); };
  $("pvHost").onclick = () => { sv(); pvpHost(); }; $("pvJoin").onclick = () => { sv(); pvpJoin(); }; $("pvLocal").onclick = () => { sv(); pvpLocalNames(); };
  show("pvp");
}
function pvpLocalNames(){
  $("pvpBox").innerHTML = `<h2>Same keyboard</h2><p>Both players use this computer. Type each name.</p>
    <div class="pnames"><label>Player 1<input id="pvN1" class="pnamein" maxlength="12" autocomplete="off" value="${esc(PN.a)}"></label>
    <label>Player 2<input id="pvN2" class="pnamein" maxlength="12" autocomplete="off" value="${esc(PN.b)}"></label></div>
    <div class="row"><button id="pvStart">Start</button> <button class="ghost" id="pvBack">Back</button></div>`;
  $("pvStart").onclick = () => { PN.a = cleanName($("pvN1").value, "Player 1"); PN.b = cleanName($("pvN2").value, "Player 2"); saveNames(); start("pvp"); };
  $("pvBack").onclick = () => pvpMenu(); show("pvp");
}
function pvpHost(){
  $("pvpBox").innerHTML = `<h2>Host a game</h2><p>Setting up your game…</p><button class="ghost" id="pvBack">Cancel</button>`;
  $("pvBack").onclick = () => pvpMenu(); show("pvp");
  netOpenHost((ev, d) => {
    if(ev === "code"){
      $("pvpBox").innerHTML = `<h2>Host a game</h2><p>Share this code with your friend. They press <b>Join game</b> and type it.</p>
        <div class="pcode">${d}</div><button class="ghost" id="pvCopy">Copy code</button>
        <p class="pwait">Waiting for a player to join<span class="dots"></span></p><button class="ghost" id="pvBack">Cancel</button>`;
      $("pvBack").onclick = () => pvpMenu();
      $("pvCopy").onclick = () => { try{ navigator.clipboard.writeText(d); $("pvCopy").textContent = "Copied!"; }catch(e){ $("pvCopy").textContent = "Select and copy it"; } };
    } else if(ev === "joined"){ NET.myHero = null; NET.ready = false; NET.oppReady = false; pvpSelect(); }
    else pvpMenu(d);
  });
}
function pvpJoin(msg = ""){
  netClose();
  $("pvpBox").innerHTML = `<h2>Join a game</h2>${msg ? `<p class="perr">${msg}</p>` : "<p>Type the code your friend gives you.</p>"}
    <input id="pvCode" class="pcodein" maxlength="5" autocomplete="off" spellcheck="false" placeholder="CODE">
    <div class="row"><button id="pvGo">Join</button> <button class="ghost" id="pvBack">Back</button></div>`;
  const go = () => {
    const code = $("pvCode").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if(code.length < 5) return pvpJoin("The code has 5 letters and numbers.");
    $("pvpBox").innerHTML = `<h2>Join a game</h2><p class="pwait">Connecting<span class="dots"></span></p><button class="ghost" id="pvBack">Cancel</button>`;
    $("pvBack").onclick = () => pvpMenu();
    netOpenJoin(code, (ev, d) => { if(ev === "connected"){ NET.myHero = null; NET.ready = false; NET.oppReady = false; pvpSelect(); } else pvpJoin(d); });
  };
  $("pvGo").onclick = go; $("pvBack").onclick = () => pvpMenu();
  $("pvCode").onkeydown = e => { if(e.key === "Enter") go(); };
  show("pvp"); $("pvCode").focus();
}
function pvpSelect(){
  const cards = Object.entries(PVP_HEROES).map(([k, h]) =>
    `<button class="card ${NET.myHero === k ? "boss" : "shop"}" data-h="${k}"${NET.ready ? " disabled" : ""}><span class="ci">${heroFig(h.gif, h.icon)}</span><b>${h.name}</b>
      <span class="stat"><em>HP ${h.max}</em><i style="width:${h.max/130*100}%"></i></span>
      <span class="stat"><em>DMG ×${h.dm}</em><i style="width:${h.dm/1.3*100}%"></i></span>
      <span class="items">${h.inv.map(x => sprite(POWERS[x].icon)).join("")}</span>
      <small>${h.perk}</small></button>`).join("");
  const you = NET.ready ? `${esc(PN.a)}: ${PVP_HEROES[NET.myHero].name} ✓ ready` : NET.myHero ? `${esc(PN.a)}: ${PVP_HEROES[NET.myHero].name}` : `${esc(PN.a)}: choosing…`;
  const opp = NET.oppReady ? `${esc(NET.oppName || "Rival")}: ${PVP_HEROES[NET.oppHero].name} ✓ ready` : `${esc(NET.oppName || "Rival")}: choosing…`;
  $("pvpBox").innerHTML = `<h2>Choose your character</h2><div class="choices cards">${cards}</div>
    <div class="pst"><span>${you}</span><span>${opp}</span></div>
    <button id="pvReady"${NET.myHero && !NET.ready ? "" : " disabled"}>${NET.ready ? "Waiting for your rival…" : "Ready!"}</button>`;
  $("pvpBox").onclick = e => {
    const c = e.target.closest("[data-h]");
    if(c && !NET.ready){ NET.myHero = c.dataset.h; return pvpSelect(); }
    if(e.target.closest("#pvReady") && NET.myHero && !NET.ready){
      NET.ready = true; NET.send({t:"hero", k:NET.myHero, ready:true, name:PN.a});
      if(NET.oppReady) pvpArena(); else pvpSelect();
    }
  };
  show("pvp");
}
const pvpRefresh = () => NET.arenaStage ? pvpArena() : pvpSelect();
function pvpArena(){
  NET.arenaStage = true;
  const cards = [null, ...REALMS.keys()].map(r => {
    const R = r === null ? null : REALMS[r];
    return `<button class="venue${NET.myRealm === r ? " sel" : ""}${R ? "" : " rnd"}" data-r="${r === null ? "any" : r}"${R ? ` style='background-image:${bgUrl(R.bgImg)}'` : ""}${NET.aReady ? " disabled" : ""}>
      <span class="vn">${R ? R.name : "?"}</span><small>${R ? "Weather: " + R.wx.name : "Random venue"}</small></button>`;
  }).join("");
  const rival = esc(NET.oppName || "Rival");
  const you = NET.aReady ? `${esc(PN.a)}: ✓ locked in` : `${esc(PN.a)}: choosing…`;
  const opp = NET.oppAReady ? `${rival}: ✓ locked in` : `${rival}: choosing…`;
  $("pvpBox").innerHTML = `<h2>Choose the venue</h2><p>Each venue has its own words and weather that hides letters. If you pick different venues, one of the two is chosen at random.</p>
    <div class="venues">${cards}</div>
    <div class="pst"><span>${you}</span><span>${opp}</span></div>
    <button id="pvLock"${NET.myRealm !== undefined && !NET.aReady ? "" : " disabled"}>${NET.aReady ? "Waiting for your rival…" : "Lock in venue"}</button>`;
  $("pvpBox").onclick = e => {
    const a = e.target.closest("[data-r]");
    if(a && !NET.aReady){ NET.myRealm = a.dataset.r === "any" ? null : +a.dataset.r; return pvpArena(); }
    if(e.target.closest("#pvLock") && NET.myRealm !== undefined && !NET.aReady){
      NET.aReady = true; NET.send({t:"arena", realm:NET.myRealm}); pvpArena();
      if(NET.host && NET.oppAReady) pvpHostStart();
    }
  };
  show("pvp");
}
function pvpHostStart(){
  if(NET.starting) return; NET.starting = true;
  setTimeout(() => { const picks = [NET.myRealm, NET.oppRealm].filter(r => r !== null && r !== undefined), realm = picks.length ? picks[Math.floor(Math.random()*picks.length)] : Math.floor(Math.random()*REALMS.length), m = {t:"go", h:[NET.myHero, NET.oppHero], realm}; NET.send(m); netStartMatch(m); }, 600);
}

// ---------- Sprite setup: shows every character the way it appears in a fight ----------
function setup(){
  const items = [];
  HEROES.forEach(h => items.push({file:PATHS.hero + h.gif, alt:"class/" + h.gif, emoji:h.icon, right:false, label:h.name}));
  REALMS.forEach(R => {
    R.gifs.forEach((g, i) => items.push({file:PATHS.enemy + R.folder + "/" + g, alt:PATHS.enemy + g, emoji:R.enemies[i], right:true, label:R.names[i]}));
    items.push({file:PATHS.enemy + R.folder + "/" + R.bossGif, alt:PATHS.enemy + R.bossGif, emoji:R.bossIcon, right:true, label:R.boss});
  });
  items.push({file:PATHS.enemy + REALMS[4].folder + "/guard.gif", alt:[PATHS.enemy + "guard.gif", PATHS.enemy + REALMS[4].folder + "/guard.png", PATHS.enemy + "guard.png"], emoji:"💂", right:true, label:"Royal Guard"});
  const draw = () => {
    $("setupBox").innerHTML = `<h2>Sprite facing</h2><p>Heroes must face right. Enemies and bosses must face left. Press Flip on any that face the wrong way. Your choices are saved.</p><div class="sgrid">`
      + items.map((it, i) => `<div class="scell"><div class="sfig">${fig(it.file, it.emoji, it.right, it.alt)}</div><small>${it.label}</small><button data-i="${i}">Flip</button></div>`).join("") + `</div>`;
  };
  $("setupBox").onclick = e => {
    const b = e.target.closest("button"); if(!b) return;
    const name = items[+b.dataset.i].file.split("/").pop();
    FLIPS[name] = !(FLIPS[name] ?? FACES_LEFT.includes(name));
    try{ localStorage.setItem("keystrikeFlips", JSON.stringify(FLIPS)); }catch(err){}
    draw();
  };
  draw(); show("setup");
}
$("bSetup").onclick = setup;
$("bSetupBack").onclick = () => show("menu");

// ---------- Turn every emoji in the page into a matching pixel sprite ----------
const EMO = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
function pixelEmoji(root){
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while(w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach(n => {
    if(n.parentNode.closest("input,script,style")) return;
    EMO.lastIndex = 0; if(!EMO.test(n.nodeValue)) return;
    let changed = false;
    const html = n.nodeValue.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(EMO, m => {
      const s = sprite(m, 16);
      if(!s.startsWith("<img")) return m;
      changed = true; return s.replace('class="spr"', 'class="emo"');
    });
    if(!changed) return;
    const span = document.createElement("span"); span.innerHTML = html;
    n.replaceWith(...[...span.childNodes]);
  });
}
if(typeof MutationObserver !== "undefined"){
  let pxBusy = false;
  new MutationObserver(() => { if(pxBusy) return; pxBusy = true; pixelEmoji(document.body); pxBusy = false; })
    .observe(document.body, {childList:true, subtree:true, characterData:true});
}

// ---------- 2. How to play: an illustrated manual. Numbered markers on the pictures match numbered step cards. ----------
// Marker boxes are in % of the picture: {n, x, y, w, h}. Hover a step card (or a marker) and its partner lights up.
const GUIDE = [
  {ch:"Hero", t:"Pick your hero", cols:3,
   media:[{src:"guide/hero.png", label:"Hero select", marks:[{n:1,x:1.5,y:61,w:31,h:37},{n:2,x:34.5,y:61,w:31,h:37},{n:3,x:67.5,y:61,w:31,h:37}]}],
   steps:[{n:1,h:"Knight",p:"+30 max HP, and you start with a Shield."},{n:2,h:"Wizard",p:"Many more golden words, and you start with a Bomb."},{n:3,h:"Rogue",p:"+15% time on every word, and you start with a Freeze."}],
   tip:"Not sure? The Wizard is a friendly first pick: golden words give you extra power-ups to practice with."},
  {ch:"Map", t:"Read the map", cols:2,
   media:[{src:"guide/realm.png", label:"Realm map", marks:[{n:1,x:36,y:23.5,w:28,h:7.5},{n:2,x:38.5,y:31.5,w:23,h:7},{n:3,x:22,y:43,w:56,h:7.5},{n:4,x:1.5,y:88,w:97,h:9}]}],
   steps:[{n:1,h:"Realms",p:"Five realms, five Lost Words. Beat the guardian at the end of each realm to win one back."},{n:2,h:"Stages",p:"Clear stages 1, 2 and 3, then face the 👑 guardian."},{n:3,h:"Status",p:"Your HP, gold 🪙, damage bonus and power-ups. You can carry 3."},{n:4,h:"Continue",p:"Press the gold button to go on."}],
   tip:"Your power-ups and upgrades come with you into every fight."},
  {ch:"Paths", t:"Choose a path", cols:5,
   media:[{src:"guide/paths.png", label:"Choose your path", marks:[{n:1,x:1.5,y:68,w:47,h:30},{n:2,x:51,y:68,w:47.5,h:30}]}],
   steps:[{icon:"⚔️",h:"Fight",p:"A normal enemy. Earn gold."},{icon:"💀",h:"Elite",p:"Tougher, but drops gold and a power-up."},{icon:"🏕️",h:"Campfire",p:"Recover 30 HP and cure poison."},{icon:"🎁",h:"Chest",p:"A free power-up. 1 in 4 is trapped (−10 HP)."},{icon:"🛒",h:"Shop",p:"Spend your gold on upgrades."}],
   tip:"Before every stage you pick one of two paths (1 and 2). Choose by what you need most: HP, gold or power-ups."},
  {ch:"Shop", t:"Rest, loot and shop", cols:2,
   media:[{src:"guide/camp.png", label:"Campfire", marks:[{n:1,x:22,y:50,w:56,h:7.5}]},{type:"vid",src:"guide/clip-shop.mp4", label:"The shop", marks:[{n:2,x:6,y:54,w:91,h:26},{n:3,x:6,y:82,w:91,h:7}]}],
   steps:[{n:1,h:"Campfire",p:"Recovers 30 HP and cures poison. Watch your HP here."},{n:2,h:"Shop stock",p:"4 random items at random prices. New stock every visit."},{n:3,h:"Reroll",p:"Don't like the stock? A reroll costs 10 🪙."},{icon:"🪙",h:"Gold",p:"Won in fights. Spend it before the guardian."}],
   tip:"Items you buy (like +15% damage) last for the rest of the run."},
  {ch:"Battle", t:"The typing battle", cols:3,
   media:[{src:"guide/battle.png", label:"A fight", marks:[{n:1,x:4,y:11.5,w:93.6,h:3},{n:2,x:5.8,y:18.5,w:44.5,h:12},{n:3,x:51.5,y:18.5,w:44.5,h:12},{n:4,x:24.4,y:30.5,w:7,h:7.5},{n:5,x:5.8,y:68,w:44.5,h:20}]}],
   steps:[{n:1,h:"Enemy attack bar",p:"Finish the word before this orange bar empties."},{n:2,h:"Your HP",p:"If it reaches 0, the run is over."},{n:3,h:"The enemy",p:"<b>Quick:</b> less time. <b>Heavy:</b> hits hard. <b>Venom:</b> poisons. <b>Drain:</b> heals itself."},{n:4,h:"Power-ups",p:"Press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> to use one."},{n:5,h:"Type the word",p:"It must be exact. A wrong or missing letter lets the enemy strike."}],
   tip:"⭐ Fast and flawless is a <b>Perfect</b> strike (+25%). 5 hits in a row start 🔥 <b>Fury</b>: your next 2 hits do double damage."},
  {ch:"Power-ups", t:"Golden words and power-ups", cols:3,
   media:[{type:"vid",src:"guide/clip-powerups.mp4", label:"Using power-ups", marks:[{n:1,x:24,y:33,w:14,h:6.5},{n:2,x:11,y:74,w:39,h:14}]}],
   steps:[{n:1,h:"Your slots",p:"Press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> or click. You can carry 3."},{n:2,h:"Golden word",p:"Gold banner and letters. Finish it to win a random power-up."},{icon:"❄️",h:"Freeze",p:"+4 seconds on the timer."},{icon:"💣",h:"Bomb",p:"Your next hit does double damage and explodes."},{icon:"💚",h:"Heal",p:"+25 HP and cures poison."},{icon:"🛡️",h:"Shield",p:"Blocks one hit."}],
   tip:"Save a Shield or Heal for boss fights."},
  {ch:"Twists", t:"Mirror words and weather", cols:2,
   media:[{type:"vid",src:"guide/clip-mirror.mp4", label:"Mirror round", marks:[{n:1,x:11.5,y:64,w:38.5,h:5.5}]},{type:"vid",src:"guide/clip-weather.mp4", label:"Weather", marks:[{n:2,x:11,y:73,w:39,h:15}]}],
   steps:[{n:1,h:"Mirror (purple banner)",p:"Type the word <b>backwards</b>, last letter first. The next letter is highlighted. +50% damage and +1.5 seconds."},{n:2,h:"Weather",p:"Hides some letters until you type them. The first, last and every third letter stay visible."}],
   tip:"Each realm has its own weather: 🍃 leaf storm, 🌪️ sandstorm, 🌨️ blizzard, 🌋 ash cloud and 🌫️ fog."},
  {ch:"Bosses", t:"Face the guardians", cols:3,
   media:[{type:"vid",src:"guide/clip-boss.mp4", label:"A boss fight", marks:[{n:1,x:51,y:20,w:40,h:12}]}],
   steps:[{icon:"🌳",h:"Elder Treant",p:"Regrows 4% HP every round."},{icon:"🏺",h:"Sand Pharaoh",p:"Curses your words: many more mirror rounds."},{icon:"🧊",h:"Frost Giant",p:"Freezes your typing box every 3rd round."},{icon:"🐲",h:"Lava Dragon",p:"Enrages at half HP: less time, harder hits."},{icon:"👑",h:"Medieval King",p:"Royal guards raise shields around him."},{icon:"⚠️",h:"SLAM",p:"Finish the word fast to interrupt the hit."}],
   tip:"Bosses start with a shield. Their ability is shown next to their name (1)."},
  {ch:"Modes", t:"Other game modes", cols:2,
   steps:[{icon:"♾️",h:"Endless",p:"Fight enemy after enemy until you fall. A boss every 5 levels, a Mega Boss every 10, and the words keep getting harder."},{icon:"⚔️",h:"PvP",p:"Two players type the same word. Click your box or press <kbd>Tab</kbd> to switch, and use <kbd>1</kbd>-<kbd>3</kbd> in your own box. The first clean finish hits; under 60% is a fumble."}],
   tip:"Adventure is the story mode. Endless and Adventure both earn Glory."},
  {ch:"Hall", t:"Glory and the Training Hall", cols:2,
   steps:[{icon:"🏆",h:"Glory",p:"Earned at the end of every solo run. Winning an Adventure earns the most."},{icon:"❤️",h:"Perks",p:"Toughness, Focus, Treasure and Might: up to level 5 each."},{icon:"🧪",h:"Supplies",p:"Pack up to 2 power-ups to start your next run with."},{icon:"👑",h:"Mastery",p:"Max every perk to unlock permanent ranks that never run out."}],
   tip:"Open the Training Hall from the main menu."},
  {ch:"Video", t:"Watch a full run", cols:1,
   media:[{type:"vid",src:"guide/full-run.mp4", label:"A whole Adventure (about 6 minutes)", full:true}],
   steps:[],
   tip:"From the Whispering Forest to the Dark Castle. You can pause, rewind and skip ahead."}
];
function guideMedia(m){
  const marks = (m.marks || []).map(k => `<span class="mk" data-n="${k.n}" style="left:${k.x}%;top:${k.y}%;width:${k.w}%;height:${k.h}%"><b>${k.n}</b></span>`).join("");
  const el = m.type === "vid"
    ? `<video src="${encodeURI(m.src)}" ${m.full ? 'controls preload="metadata"' : "autoplay loop muted playsinline"} onloadedmetadata="autoFit()"></video>`
    : `<img src="${encodeURI(m.src)}" alt="" onload="autoFit()">`;
  return `<figure class="mf${m.full ? " full" : ""}"><div class="mbar"><i></i><i></i><i></i><span>${m.type === "vid" ? "▶ DEMO" : "SCREENSHOT"} · ${m.label}</span></div><div class="mw">${el}${marks}</div></figure>`;
}
function guideStep(s){
  return `<div class="gs"${s.n ? ` data-n="${s.n}"` : ""}><span class="${s.n ? "sn" : "si"}">${s.n || s.icon}</span><div><b>${s.h}</b><p>${s.p}</p></div></div>`;
}
function howto(p = 0){
  try{ localStorage.setItem("keystrikeSeen", "1"); }catch(e){}
  p = Math.max(0, Math.min(GUIDE.length - 1, p));
  const g = GUIDE[p], last = p === GUIDE.length - 1, box = $("howtoBox");
  box.innerHTML = `<div class="gh"><span class="chip">CHAPTER ${p + 1} / ${GUIDE.length}</span><h3>${g.t}</h3><span class="gp">HOW TO PLAY</span></div>
    ${g.media ? `<div class="gmw">${g.media.map(guideMedia).join("")}</div>` : ""}
    ${g.steps.length ? `<div class="sg" style="--c:${g.cols || 3}">${g.steps.map(guideStep).join("")}</div>` : ""}
    ${g.tip ? `<div class="tipbox"><span>💡</span><div>${g.tip}</div></div>` : ""}
    <div class="gnav"><button class="ghost" data-g="prev" style="visibility:${p ? "visible" : "hidden"}">◀ Back</button>
      <span class="gtabs">${GUIDE.map((x, i) => `<span class="tb${i === p ? " on" : ""}" data-p="${i}" title="${x.ch}">${i + 1}</span>`).join("")}</span>
      <button data-g="next">${last ? "Got it" : "Next ▶"}</button></div>`;
  box.onclick = e => {
    const t = e.target.closest(".tb[data-p]"), b = e.target.closest("button");
    if(t) return howto(+t.dataset.p);
    if(!b) return;
    if(b.dataset.g === "prev") howto(p - 1);
    else if(last) show("menu"); else howto(p + 1);
  };
  // Hover a step card or a marker and its partner lights up
  box.onmouseover = e => {
    box.querySelectorAll(".hot").forEach(x => x.classList.remove("hot"));
    const t = e.target.closest("[data-n]");
    if(t) box.querySelectorAll(`[data-n="${t.dataset.n}"]`).forEach(x => x.classList.add("hot"));
  };
  show("howto"); autoFit();
}
document.addEventListener("keydown", e => {
  if(!$("howto").classList.contains("on")) return;
  const cur = [...$("howtoBox").querySelectorAll(".tb")].findIndex(i => i.classList.contains("on"));
  if(e.key === "ArrowRight") howto(cur + 1); else if(e.key === "ArrowLeft") howto(cur - 1);
});

// ---------- 6. Glory and the Training Hall (kept between runs) ----------
let META = {glory:0, rank:0, bestLevel:0, pack:[], up:{hp:0, time:0, gold:0, dmg:0}};
try{ META = Object.assign(META, JSON.parse(localStorage.getItem("keystrikeMeta") || "{}")); }catch(e){}
if(!Array.isArray(META.pack)) META.pack = [];
if(!META.rank) META.rank = 0;
const saveMeta = () => { try{ localStorage.setItem("keystrikeMeta", JSON.stringify(META)); }catch(e){} };
const UPG = [
  {k:"hp", icon:"❤️", name:"Toughness", desc:"+10 max HP per level"},
  {k:"time", icon:"⏱️", name:"Focus", desc:"+3% time per level"},
  {k:"gold", icon:"🪙", name:"Treasure", desc:"+10 starting gold per level"},
  {k:"dmg", icon:"⚔️", name:"Might", desc:"+3% damage per level"}
];
const SUPPLIES = [{k:"heal", cost:10},{k:"shield", cost:12},{k:"bomb", cost:12},{k:"freeze", cost:10}];
const allMaxed = () => UPG.every(u => (META.up[u.k] || 0) >= 5);
const rankCost = () => 100 + 40 * (META.rank || 0);
const MILESTONES = {5:3, 10:6, 15:10, 20:15};                      // Glory for reaching level N (endless)
const milestoneGlory = lv => lv % 5 ? 0 : (MILESTONES[lv] ?? 15);  // every 5 levels after 20: +15
const PERK_COST = [10, 15, 25, 35, 50];                            // Glory for level 1..5
const perkCost = lv => PERK_COST[lv] ?? 50;
const RANK_NAMES = ["Recruit","Squire","Knight","Champion","Warlord","Legend"];
const rankName = r => RANK_NAMES[Math.min(r, RANK_NAMES.length - 1)];
const rankBonusText = r => `+${5*r} max HP, +${2*r}% damage, +${2*r}% time, +${5*r} gold`;
function nextGoal(){
  const g = META.glory, U = META.up;
  const opts = UPG.filter(u => (U[u.k] || 0) < 5).map(u => ({name:u.name, cost:perkCost(U[u.k] || 0)}));
  if(allMaxed()) opts.push({name:"Mastery rank " + ((META.rank || 0) + 1), cost:rankCost()});
  if(!opts.length) return "";
  const o = opts.sort((a, b) => a.cost - b.cost)[0];
  return g >= o.cost ? `You can afford ${o.name} (${o.cost} Glory).` : `Next goal: ${o.name} for ${o.cost} Glory (${o.cost - g} more).`;
}
const UPFMT = {hp:v => `+${10*v} max HP`, time:v => `+${3*v}% time`, gold:v => `+${10*v} start gold`, dmg:v => `+${3*v}% damage`};
function hall(msg = "", flash = ""){
  const rk = META.rank || 0, U = META.up, g = META.glory, maxed = allMaxed(), nMax = UPG.filter(u => (U[u.k] || 0) >= 5).length;
  const bonus = `❤️ +${10*(U.hp || 0) + 5*rk} HP &nbsp; ⏱️ +${3*(U.time || 0) + 2*rk}% time &nbsp; 🪙 +${10*(U.gold || 0) + 5*rk} gold &nbsp; ⚔️ +${3*(U.dmg || 0) + 2*rk}% damage`;
  const perks = UPG.map(u => { const lv = U[u.k] || 0, done = lv >= 5, cost = perkCost(lv), ok = g >= cost;
    const pips = [0,1,2,3,4].map(i => `<i class="pip${i < lv ? " on" : ""}"></i>`).join("");
    const foot = done ? "Maxed" : ok ? `Buy: ${cost} Glory` : `${cost} Glory · need ${cost - g} more`;
    return `<button class="card ${done ? "sold" : ok ? "shop afford" : "shop poor"}" data-k="${u.k}"><span class="ci">${sprite(u.icon)}</span><b>${u.name}</b>
      <span class="lvl">Level ${lv} / 5</span><span class="pips">${pips}</span>
      <small>Lv ${lv}: ${UPFMT[u.k](lv)}</small>${done ? "" : `<small class="nxt">→ Lv ${lv + 1}: ${UPFMT[u.k](lv + 1)}</small>`}
      <small class="cost">${foot}</small></button>`; }).join("");
  const full = META.pack.length >= 2;
  const slots = [0, 1].map(i => { const k = META.pack[i];
    return k ? `<span class="slot full" data-u="${i}" title="Click to unpack and get your Glory back">${sprite(POWERS[k].icon)}<span><b>${POWERS[k].name}</b><small>click to unpack</small></span></span>`
             : `<span class="slot"><small>Empty slot ${i + 1}</small></span>`; }).join("");
  const sup = SUPPLIES.map(x => { const ok = g >= x.cost;
    return `<button class="card ${full ? "sold" : ok ? "shop afford" : "shop poor"}" data-s="${x.k}"><span class="ci">${sprite(POWERS[x.k].icon)}</span><b>${POWERS[x.k].name}</b><small class="cost">${full ? "Slots full" : ok ? "Pack: " + x.cost + " Glory" : x.cost + " Glory · need " + (x.cost - g) + " more"}</small></button>`; }).join("");
  const rc = rankCost();
  const mastery = maxed
    ? `<div class="mrow"><div class="mtxt"><b>${rankName(rk)} · Rank ${rk}</b><br>Now: ${rankBonusText(rk)}<br>Rank ${rk + 1} (${rankName(rk + 1)}): ${rankBonusText(rk + 1)}<br><small>Each rank adds +5 max HP, +2% damage, +2% time, +5 gold. Permanent, never runs out.</small></div>
       <button class="card ${g >= rc ? "boss afford" : "boss poor"}" data-m="1"><b>Rank ${rk} → ${rk + 1}</b><small class="cost">${g >= rc ? "Ascend: " + rc + " Glory" : rc + " Glory · need " + (rc - g) + " more"}</small></button></div>`
    : `<div class="mrow"><div class="mtxt"><b>Locked</b> · max every perk to unlock Mastery ranks: permanent upgrades that never run out.<div class="mbarx"><i style="width:${nMax*25}%"></i></div><small>${nMax} of 4 perks maxed</small></div></div>`;
  $("hallBox").innerHTML = `<h2>Training Hall</h2>
    <div class="hhead"><span class="gl">${sprite("🏆")} <b>${g}</b> Glory</span><span class="rk">${rankName(rk)} · Mastery ${rk}</span></div>
    <p class="hmsg${msg ? " flash" : ""}">${msg || "Finish runs to earn more Glory."}</p>
    <p class="goal">${nextGoal()}</p>
    <div class="hb"><b>Your bonuses:</b> ${bonus}</div>
    <div class="hsec">Perks <small>permanent upgrades, up to level 5</small></div><div class="choices cards">${perks}</div>
    <div class="hsec">Supplies <small>start your next solo run with them</small></div>
    <div class="slotrow">${slots}</div><div class="choices cards">${sup}</div>
    <div class="hsec">Mastery <small>for the true veterans</small></div>${mastery}`;
  if(flash){ const el = $("hallBox").querySelector(flash); if(el) el.classList.add("bought"); }
  $("hallBox").onclick = e => {
    const u = e.target.closest("[data-u]");
    if(u){ const i = +u.dataset.u, k = META.pack[i]; if(!k) return;
      META.glory += SUPPLIES.find(q => q.k === k).cost; META.pack.splice(i, 1); saveMeta(); return hall("Unpacked " + POWERS[k].name + ". Glory refunded."); }
    const b = e.target.closest("button"); if(!b) return;
    if(b.dataset.k){
      const k = b.dataset.k, lv = META.up[k] || 0, cost = perkCost(lv), up = UPG.find(x => x.k === k);
      if(lv >= 5) return hall("Already maxed.");
      if(META.glory < cost) return hall("Not enough Glory.");
      META.glory -= cost; META.up[k] = lv + 1; saveMeta();
      return hall(`${up.name} is now level ${lv + 1}: ${UPFMT[k](lv + 1)} (−${cost} Glory)`, `[data-k="${k}"]`);
    }
    if(b.dataset.s){
      const x = SUPPLIES.find(q => q.k === b.dataset.s);
      if(META.pack.length >= 2) return hall("Both supply slots are full. They are used up when your next run starts.");
      if(META.glory < x.cost) return hall("Not enough Glory.");
      META.glory -= x.cost; META.pack.push(x.k); saveMeta();
      return hall(`Packed ${POWERS[x.k].name} (−${x.cost} Glory)`, `.slot[data-u="${META.pack.length - 1}"]`);
    }
    if(b.dataset.m){
      if(!allMaxed()) return hall("Max every perk first.");
      if(META.glory < rankCost()) return hall("Not enough Glory.");
      META.glory -= rankCost(); META.rank = (META.rank || 0) + 1; saveMeta();
      hall(`🏆 RANK UP! ${rankName(META.rank)} · Rank ${META.rank}: ${rankBonusText(META.rank)}`, ".hhead");
    }
  };
  show("hall");
}
$("bHow").onclick = () => howto(0);
$("bl").textContent = META.bestLevel || 0;
$("bHall").onclick = () => hall();
try{ if(!localStorage.getItem("keystrikeSeen")) howto(); }catch(e){}

// If dark castle/shield.gif exists, the guards' shield uses that animation (see style.css); otherwise a CSS bubble is drawn
if(typeof Image !== "undefined"){
  const probe = new Image();
  probe.onload = () => document.documentElement.classList.add("hasShieldGif");
  probe.src = encodeURI(PATHS.enemy + "dark castle/shield.gif");
}

// ---------- PvP balance tester: run pvpBalance() in the browser console ----------
function pvpBalance(n = 20000){
  const keys = Object.keys(PVP_HEROES), rows = [];
  const duel = (ka, kb) => {
    const P = [ka, kb].map(k => { const h = PVP_HEROES[k]; return {h, hp:h.max, shield:h.inv.includes("shield"), bomb:h.inv.includes("bomb"), heal:h.inv.includes("heal"), streak:0, fury:0}; });
    while(P[0].hp > 0 && P[1].hp > 0){
      const w = Math.random() < .5 ? 0 : 1, a = P[w], d = P[1-w], ratio = .15 + Math.random()*.7;
      let dmg = Math.round(Math.round(8 + 14*ratio) * a.h.dm);
      if(a.bomb){ dmg *= 2; a.bomb = false; }
      if(a.fury > 0){ dmg *= 2; a.fury--; }
      if(ratio >= .5) dmg = Math.round(dmg * a.h.perf);
      a.streak++; d.streak = 0; if(a.streak % a.h.furyAt === 0) a.fury = 2;
      if(d.shield) d.shield = false; else d.hp -= Math.max(1, Math.round(dmg * d.h.dr));
      if(d.heal && d.hp > 0 && d.hp < 45){ d.hp = Math.min(d.h.max, d.hp + 25); d.heal = false; }
    }
    return P[0].hp > 0 ? 0 : 1;
  };
  for(let i = 0; i < keys.length; i++) for(let j = i + 1; j < keys.length; j++){
    let w = 0; for(let g = 0; g < n; g++) if(duel(keys[i], keys[j]) === 0) w++;
    rows.push({matchup:`${keys[i]} vs ${keys[j]}`, [keys[i] + " wins %"]:+(w/n*100).toFixed(1), [keys[j] + " wins %"]:+(100 - w/n*100).toFixed(1)});
  }
  console.table(rows);
}


function pvpAnnounce(){
  if(G.round === 1) bigPop((G.fight || 1) > 1 ? `FIGHT ${G.fight}!` : `${G.p[0].name} VS ${G.p[1].name}`, "gold vs");
  else if(G.round === 16) bigPop("SUDDEN DEATH!", "red");
}