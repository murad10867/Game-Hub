const STORAGE_KEY = "gameHubLibrary";
const grid = document.getElementById("gameGrid");
const empty = document.getElementById("emptyState");
const count = document.getElementById("gameCount");
const dialog = document.getElementById("addDialog");
let games = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

// تسجيل الدخول: هنا بصمة كلمة المرور فقط، وليست كلمة المرور نفسها.
// لتغييرها: افتح الموقع ثم Console، ونفّذ: await hashPassword("كلمة المرور الجديدة") وضع الناتج في PASSWORD_HASH.
const SESSION_KEY = "gameHubLoggedIn";
const PASSWORD_SALT = "a4b7346545b7dcdcaf0b6cbeb77fa309";
const PASSWORD_HASH = "88ae83c7abbe26a440f2c55c6a7670148e425fd1576d587f750e501847b65424";
const loginDialog = document.getElementById("loginDialog");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");
let loggedIn = sessionStorage.getItem(SESSION_KEY) === "1";

function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(games)); render(); }
function render(){
  const term = document.getElementById("searchInput").value.trim().toLowerCase();
  const category = document.getElementById("categoryFilter").value;
  const shown = games.filter(g => g.name.toLowerCase().includes(term) && (category === "all" || g.category === category));
  grid.innerHTML = shown.map(g => `
    <article class="game-card">
      <div class="game-cover">${g.image ? `<img src="${escapeAttr(g.image)}" alt="${escapeAttr(g.name)}" onerror="this.remove()">` : "🎮"}</div>
      <div class="game-info"><h3>${escapeHtml(g.name)}</h3>
      <p>${escapeHtml(g.description || "جاهزة لتكون ضمن مجموعتك")}</p>
      <span class="tag">${escapeHtml(g.category)}</span>
      <div class="card-actions">${g.url ? `<a class="play-link" href="${escapeAttr(g.url)}" target="_blank" rel="noopener">فتح اللعبة ↗</a>` : `<a class="play-link" href="#" onclick="return false" title="أضف رابط اللعبة عند تعديل الكود">قريباً</a>`}
      ${loggedIn ? `<button class="delete-button" onclick="deleteGame('${g.id}')">حذف</button>` : ""}</div></div>
    </article>`).join("");
  document.getElementById("openAdd").hidden = !loggedIn;
  loginButton.textContent = loggedIn ? "خروج" : "تسجيل الدخول";
  count.textContent = `${games.length} ${games.length === 1 ? "لعبة" : "ألعاب"}`;
  empty.hidden = games.length > 0;
  grid.hidden = shown.length === 0;
  if(games.length > 0 && shown.length === 0){ empty.hidden = false; empty.querySelector("h3").textContent = "ما لقينا اللعبة"; empty.querySelector("p").textContent = "جرّب كلمة بحث أو تصنيف مختلف."; document.getElementById("emptyAdd").hidden = true; }
  else if(!loggedIn){ empty.querySelector("h3").textContent = "ما فيه ألعاب حتى الآن"; empty.querySelector("p").textContent = "سجّل الدخول لتتمكن من إضافة الألعاب."; document.getElementById("emptyAdd").hidden = true; }
  else { empty.querySelector("h3").textContent = "مكتبتك تنتظرك!"; empty.querySelector("p").textContent = "ما أضفت أي لعبة حتى الآن. اضغط «أضف لعبة» وابدأ بتكوين مجموعتك."; document.getElementById("emptyAdd").hidden = false; }
}
function deleteGame(id){ if(confirm("هل تريد حذف هذه اللعبة؟")){ games = games.filter(g => g.id !== id); save(); } }
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeAttr(s){return escapeHtml(s);}
function openDialog(){dialog.showModal();}
document.getElementById("openAdd").addEventListener("click",openDialog);
document.getElementById("emptyAdd").addEventListener("click",openDialog);
document.getElementById("closeDialog").addEventListener("click",()=>dialog.close());
document.getElementById("searchInput").addEventListener("input",render);
document.getElementById("categoryFilter").addEventListener("change",render);
document.getElementById("gameForm").addEventListener("submit",e=>{
  e.preventDefault(); const f=new FormData(e.currentTarget);
  games.unshift({id:Date.now().toString(),name:f.get("name").trim(),category:f.get("category"),image:f.get("image").trim(),url:f.get("url").trim(),description:f.get("description").trim()});
  save(); e.currentTarget.reset(); dialog.close();
});

async function hashPassword(password){
  const salt = Uint8Array.from(PASSWORD_SALT.match(/../g), h => parseInt(h, 16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt, iterations:600000}, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
}
function setLoggedIn(value){
  loggedIn = value;
  if(value) sessionStorage.setItem(SESSION_KEY, "1"); else sessionStorage.removeItem(SESSION_KEY);
  render();
}
loginButton.addEventListener("click",()=>{
  if(loggedIn){ setLoggedIn(false); return; }
  loginError.hidden = true; document.getElementById("loginForm").reset(); loginDialog.showModal();
});
document.getElementById("closeLogin").addEventListener("click",()=>loginDialog.close());
document.getElementById("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const input = e.currentTarget.elements.password, button = e.currentTarget.querySelector(".submit-button");
  loginError.hidden = true; button.disabled = true; button.textContent = "جارٍ التحقق...";
  try {
    if(await hashPassword(input.value) === PASSWORD_HASH){ input.value = ""; loginDialog.close(); setLoggedIn(true); }
    else { loginError.hidden = false; input.select(); }
  } finally { button.disabled = false; button.textContent = "دخول"; }
});
render();
