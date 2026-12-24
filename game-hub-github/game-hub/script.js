const STORAGE_KEY = "gameHubLibrary";
const grid = document.getElementById("gameGrid");
const empty = document.getElementById("emptyState");
const count = document.getElementById("gameCount");
const dialog = document.getElementById("addDialog");
let games = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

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
      <button class="delete-button" onclick="deleteGame('${g.id}')">حذف</button></div></div>
    </article>`).join("");
  count.textContent = `${games.length} ${games.length === 1 ? "لعبة" : "ألعاب"}`;
  empty.hidden = games.length > 0;
  grid.hidden = shown.length === 0;
  if(games.length > 0 && shown.length === 0){ empty.hidden = false; empty.querySelector("h3").textContent = "ما لقينا اللعبة"; empty.querySelector("p").textContent = "جرّب كلمة بحث أو تصنيف مختلف."; document.getElementById("emptyAdd").hidden = true; }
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
render();
