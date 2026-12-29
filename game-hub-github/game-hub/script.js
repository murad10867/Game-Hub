const STORAGE_KEY = "gameHubLibrary";
const grid = document.getElementById("gameGrid");
const empty = document.getElementById("emptyState");
const count = document.getElementById("gameCount");
const dialog = document.getElementById("addDialog");
const addError = document.getElementById("addError");
const loginDialog = document.getElementById("loginDialog");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");
const keyDialog = document.getElementById("keyDialog");
const keyError = document.getElementById("keyError");
const notice = document.getElementById("notice");

// القائمة المشتركة: يقرأ الزوار ملف games.json ومجلد images، ويحفظهما صاحب المكتبة في مستودعه على GitHub.
const REPO = "murad10867/Game-Hub";
const SITE_PATH = "game-hub-github/game-hub";
let games = [];
let listState = "loading"; // loading أو ready أو error
const justPublished = new Map(); // صور نُشرت للتو ولم تصل إلى الموقع بعد

// تسجيل الدخول: هنا بصمة كلمة المرور فقط، وليست كلمة المرور نفسها.
// لتغييرها: افتح الموقع ثم Console، ونفّذ: await hashPassword("كلمة المرور الجديدة") وضع الناتج في PASSWORD_HASH.
const SESSION_KEY = "gameHubSession";
const PUBLISH_KEY = "gameHubPublishKey";
const PASSWORD_SALT = "a4b7346545b7dcdcaf0b6cbeb77fa309";
const PASSWORD_HASH = "88ae83c7abbe26a440f2c55c6a7670148e425fd1576d587f750e501847b65424";
let loggedIn = sessionStorage.getItem(SESSION_KEY) !== null;
let publishKey = null; // مفتاح GitHub بعد فك تشفيره، ولا يوجد إلا أثناء الدخول
let afterKey = null;

function render(){
  const term = document.getElementById("searchInput").value.trim().toLowerCase();
  const category = document.getElementById("categoryFilter").value;
  const shown = games.filter(g => g.name.toLowerCase().includes(term) && (category === "all" || g.category === category));
  grid.innerHTML = shown.map(g => `
    <article class="game-card">
      <div class="game-cover">${g.image ? `<img src="${escapeAttr(justPublished.get(g.image) || g.image)}" alt="${escapeAttr(g.name)}" onload="fitImage(this)" onerror="retryImage(this)">` : "🎮"}</div>
      <div class="game-info"><h3>${escapeHtml(g.name)}</h3>
      <p>${escapeHtml(g.description || "جاهزة لتكون ضمن مجموعتك")}</p>
      <span class="tag">${escapeHtml(g.category)}</span>
      <div class="card-actions">${/^https?:\/\//i.test(g.url) ? `<a class="play-link" href="${escapeAttr(g.url)}" target="_blank" rel="noopener">فتح اللعبة ↗</a>` : `<a class="play-link" href="#" onclick="return false" title="أضف رابط اللعبة عند تعديل الكود">قريباً</a>`}
      ${loggedIn ? `<button class="delete-button" onclick="deleteGame('${g.id}', this)">حذف</button>` : ""}</div></div>
    </article>`).join("");
  document.getElementById("openAdd").hidden = !loggedIn;
  loginButton.textContent = loggedIn ? "خروج" : "تسجيل الدخول";
  count.textContent = listState === "ready" ? `${games.length} ${games.length === 1 ? "لعبة" : "ألعاب"}` : "...";
  const [title, text] =
    listState === "loading" ? ["جارٍ تحميل الألعاب...", ""] :
    listState === "error" ? ["تعذّر تحميل الألعاب", "تحقق من الإنترنت ثم حدّث الصفحة."] :
    games.length > 0 ? ["ما لقينا اللعبة", "جرّب كلمة بحث أو تصنيف مختلف."] :
    loggedIn ? ["مكتبتك تنتظرك!", "ما أضفت أي لعبة حتى الآن. اضغط «أضف لعبة» وابدأ بتكوين مجموعتك."] :
    ["ما فيه ألعاب حتى الآن", "ستظهر الألعاب هنا بعد إضافتها."];
  empty.querySelector("h3").textContent = title;
  empty.querySelector("p").textContent = text;
  empty.hidden = shown.length > 0;
  grid.hidden = shown.length === 0;
  document.getElementById("emptyAdd").hidden = !(loggedIn && listState === "ready" && games.length === 0);
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeAttr(s){return escapeHtml(s);}

let noticeTimer;
function notify(text){
  notice.textContent = text; notice.hidden = false;
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice.hidden = true; }, 8000);
}
function busy(button, text){
  const label = button.textContent;
  button.disabled = true; button.textContent = text;
  return () => { button.disabled = false; button.textContent = label; };
}

// ---------- القائمة المشتركة ----------
async function github(path, key, method = "GET", body){
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {method, cache:"no-store", body:body && JSON.stringify(body),
      headers:{Accept:"application/vnd.github+json", "Content-Type":"application/json", Authorization:`Bearer ${key}`}});
  } catch { throw new Error("تعذّر الاتصال بـ GitHub. تحقق من الإنترنت وحاول مرة أخرى."); }
  if(r.ok) return r.json();
  const error = new Error(
    r.status === 401 ? "المفتاح غير صحيح أو انتهت صلاحيته. أنشئ مفتاحًا جديدًا." :
    r.status === 403 || r.status === 404 ? "المفتاح لا يستطيع الحفظ في Game-Hub. تأكد أنك اخترت المستودع، وأن صلاحية Contents هي Read and write." :
    `لم يقبل GitHub الطلب (${r.status}). حاول مرة أخرى بعد قليل.`);
  error.status = r.status;
  throw error;
}
async function readShared(ref){
  let file;
  try { file = await github(`contents/${SITE_PATH}/games.json?ref=${ref}`, publishKey); }
  catch(error){ if(error.status === 404) return []; throw error; } // الملف غير موجود بعد
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content), c => c.charCodeAt(0)))); }
  catch { throw new Error("ملف games.json في المستودع فيه خطأ، لذلك لم يتغيّر شيء. صحّحه على GitHub ثم حاول مرة أخرى."); }
}
async function publish(change, message, files = []){ // القائمة وملفات الصور في خطوة واحدة
  for(let attempt = 1; ; attempt++){
    const head = (await github("git/ref/heads/main", publishKey)).object.sha;
    const base = (await github(`git/commits/${head}`, publishKey)).tree.sha;
    const next = change(await readShared(head));
    const list = {path:`${SITE_PATH}/games.json`, mode:"100644", type:"blob", content:JSON.stringify(next, null, 2) + "\n"};
    const tree = await github("git/trees", publishKey, "POST", {base_tree:base, tree:[list, ...files]});
    const commit = await github("git/commits", publishKey, "POST", {message, tree:tree.sha, parents:[head]});
    try { await github("git/refs/heads/main", publishKey, "PATCH", {sha:commit.sha}); }
    catch(error){ if((error.status === 409 || error.status === 422) && attempt < 3) continue; throw error; } // تغيّر المستودع للتو، فنعيد من البداية
    games = next; listState = "ready"; render();
    return;
  }
}
async function loadGames(){
  const sources = [async () => { const r = await fetch("games.json", {cache:"no-cache"}); if(!r.ok) throw new Error(r.status); return r.json(); }];
  if(publishKey) sources.unshift(() => readShared("main"));
  for(const read of sources){
    try { games = await read(); listState = "ready"; render(); return; } catch {}
  }
  if(listState === "loading") listState = "error";
  render();
}
async function offerLocalGames(){ // ألعاب أُضيفت قبل القائمة المشتركة، وما زالت في هذا المتصفح فقط
  const local = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  if(local.length === 0) return;
  if(confirm(`في هذا المتصفح ألعاب لم تُنشر بعد (${local.length}). هل تريد نشرها لكل الزوار؟`)){
    try { await publish(list => [...local.filter(g => !list.some(s => s.id === g.id)), ...list], "نشر الألعاب المحفوظة في المتصفح"); }
    catch(error){ fail(error, notify); return; }
    notify("نُشرت ألعابك، وستظهر لكل الزوار خلال دقيقة أو دقيقتين.");
  }
  localStorage.setItem(STORAGE_KEY + "Backup", JSON.stringify(local));
  localStorage.removeItem(STORAGE_KEY);
}
function fail(error, show, retry){
  if(error.status !== 401){ show(error.message); return; }
  localStorage.removeItem(PUBLISH_KEY); publishKey = null; // المفتاح لم يعد صالحًا
  dialog.close(); openKeyDialog(retry, error.message);
}

// ---------- صورة اللعبة ----------
const imageInput = document.getElementById("imageInput");
const imagePreview = document.getElementById("imagePreview");
let image = null; // الصورة المختارة بعد تصغيرها: {blob, url}
function setImage(next){
  image = next; imageInput.value = "";
  imagePreview.hidden = !next; imagePreview.src = next ? next.url : "";
  document.getElementById("imageHint").hidden = !!next;
  document.getElementById("imageRemove").hidden = !next;
}
async function chooseImage(file){
  addError.hidden = true;
  try { setImage(await shrinkImage(file)); }
  catch { addError.textContent = "تعذّر فتح هذه الصورة. جرّب صورة PNG أو JPG."; addError.hidden = false; }
}
async function shrinkImage(file){ // 800 بكسل تكفي للبطاقة، وإعادة الحفظ تحذف بيانات الموقع الجغرافي من صور الجوال
  const source = new Image(), original = URL.createObjectURL(file);
  try {
    source.src = original; await source.decode();
    const scale = Math.min(1, 800 / Math.max(source.naturalWidth, source.naturalHeight));
    const canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
    canvas.width = Math.round(source.naturalWidth * scale); canvas.height = Math.round(source.naturalHeight * scale);
    pen.imageSmoothingQuality = "high"; pen.drawImage(source, 0, 0, canvas.width, canvas.height);
    const save = type => new Promise(done => canvas.toBlob(done, type, .88));
    let blob = await save(canvas.width * canvas.height < 40000 ? "image/png" : "image/webp");
    if(blob.type === "image/png" && blob.size > 200000) blob = await save("image/jpeg"); // بعض المتصفحات لا تحفظ webp
    return {blob, url:URL.createObjectURL(blob)};
  } finally { URL.revokeObjectURL(original); }
}
async function uploadImage(blob){
  const data = await new Promise((done, failed) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = failed; r.readAsDataURL(blob); });
  return (await github("git/blobs", publishKey, "POST", {content:data.split(",")[1], encoding:"base64"})).sha;
}
async function imageRemoval(game){ // حذف ملف الصورة مع اللعبة، إن كان موجودًا
  if(!game?.image?.startsWith("images/")) return [];
  const path = `${SITE_PATH}/${game.image}`;
  try { await github(`contents/${path}?ref=main`, publishKey); }
  catch(error){ if(error.status === 404) return []; throw error; }
  return [{path, mode:"100644", type:"blob", sha:null}];
}
function fitImage(img){ img.classList.toggle("icon", img.naturalWidth < 120); } // الصور الصغيرة جدًا تظهر كأيقونة
function retryImage(img){ // الصورة الجديدة تصل إلى الموقع بعد دقيقة، وحتى ذلك الحين نقرأها من GitHub
  const path = img.getAttribute("src");
  if(path.startsWith("images/")) img.src = `https://raw.githubusercontent.com/${REPO}/main/${SITE_PATH}/${path}`; else img.remove();
}
imageInput.addEventListener("change",()=>{ if(imageInput.files[0]) chooseImage(imageInput.files[0]); });
imagePreview.addEventListener("load",()=>fitImage(imagePreview));
document.getElementById("imageRemove").addEventListener("click",()=>setImage(null));
document.addEventListener("paste",e=>{
  const file = [...e.clipboardData.files].find(f => f.type.startsWith("image/"));
  if(!dialog.open || !file || (e.target.matches("input,textarea") && e.clipboardData.getData("text/plain"))) return;
  e.preventDefault(); chooseImage(file);
});

// ---------- الإضافة والحذف ----------
function withKey(action){ if(publishKey) action(); else openKeyDialog(action); }
function openDialog(){ withKey(() => { addError.hidden = true; dialog.showModal(); }); }
function deleteGame(id, button){
  withKey(async () => {
    if(!confirm("هل تريد حذف هذه اللعبة؟ ستختفي عند كل الزوار.")) return;
    const done = busy(button, "جارٍ الحذف...");
    try { await publish(list => list.filter(g => g.id !== id), "حذف لعبة", await imageRemoval(games.find(g => g.id === id))); notify("حُذفت اللعبة، وستختفي عند الزوار خلال دقيقة أو دقيقتين."); }
    catch(error){ done(); fail(error, notify); }
  });
}
document.getElementById("openAdd").addEventListener("click",openDialog);
document.getElementById("emptyAdd").addEventListener("click",openDialog);
document.getElementById("closeDialog").addEventListener("click",()=>dialog.close());
document.getElementById("searchInput").addEventListener("input",render);
document.getElementById("categoryFilter").addEventListener("change",render);
document.getElementById("gameForm").addEventListener("submit",async e=>{
  e.preventDefault(); const form = e.currentTarget, f = new FormData(form);
  const id = Date.now().toString(), chosen = image;
  const path = chosen ? `images/${id}.${{"image/webp":"webp", "image/png":"png", "image/jpeg":"jpg"}[chosen.blob.type]}` : "";
  const game = {id,name:f.get("name").trim(),category:f.get("category"),image:path,url:f.get("url").trim(),description:f.get("description").trim()};
  const done = busy(form.querySelector(".submit-button"), "جارٍ النشر...");
  addError.hidden = true;
  try {
    const files = chosen ? [{path:`${SITE_PATH}/${path}`, mode:"100644", type:"blob", sha:await uploadImage(chosen.blob)}] : [];
    if(chosen) justPublished.set(path, chosen.url);
    await publish(list => [game, ...list], `إضافة لعبة: ${game.name}`, files);
    form.reset(); setImage(null); dialog.close();
    notify("نُشرت اللعبة، وستظهر لكل الزوار خلال دقيقة أو دقيقتين.");
  } catch(error){ fail(error, text => { addError.textContent = text; addError.hidden = false; }, openDialog); }
  finally { done(); }
});

// ---------- تسجيل الدخول ----------
const toHex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
const fromHex = hex => Uint8Array.from(hex.match(/../g), h => parseInt(h, 16));
async function derive(password){ // النصف الأول بصمة للتحقق، والثاني يشفّر مفتاح GitHub
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt:fromHex(PASSWORD_SALT), iterations:600000}, key, 512));
}
async function hashPassword(password){ return (await derive(password)).slice(0, 64); }
function sessionCipher(){ return crypto.subtle.importKey("raw", fromHex(sessionStorage.getItem(SESSION_KEY)), "AES-GCM", false, ["encrypt", "decrypt"]); }
async function storeKey(key){
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({name:"AES-GCM", iv}, await sessionCipher(), new TextEncoder().encode(key));
  localStorage.setItem(PUBLISH_KEY, toHex(iv) + toHex(data));
}
async function readKey(){
  const saved = localStorage.getItem(PUBLISH_KEY);
  if(!saved) return null;
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:fromHex(saved.slice(0, 24))}, await sessionCipher(), fromHex(saved.slice(24)))); }
  catch { return null; } // تغيّرت كلمة المرور، فنطلب المفتاح من جديد
}
async function startSession(){
  publishKey = await readKey();
  render(); await loadGames();
  if(publishKey) await offerLocalGames();
}
loginButton.addEventListener("click",()=>{
  if(loggedIn){ sessionStorage.removeItem(SESSION_KEY); loggedIn = false; publishKey = null; render(); return; }
  loginError.hidden = true; document.getElementById("loginForm").reset(); loginDialog.showModal();
});
document.getElementById("closeLogin").addEventListener("click",()=>loginDialog.close());
document.getElementById("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const input = e.currentTarget.elements.password, done = busy(e.currentTarget.querySelector(".submit-button"), "جارٍ التحقق...");
  loginError.hidden = true;
  let secret;
  try { secret = await derive(input.value); } finally { done(); }
  if(secret.slice(0, 64) !== PASSWORD_HASH){ loginError.hidden = false; input.select(); return; }
  input.value = ""; loginDialog.close();
  sessionStorage.setItem(SESSION_KEY, secret.slice(64)); loggedIn = true;
  await startSession();
});

// ---------- مفتاح GitHub (مرة واحدة على كل جهاز) ----------
function openKeyDialog(action, message){
  afterKey = action; document.getElementById("keyForm").reset();
  keyError.textContent = message || ""; keyError.hidden = !message;
  keyDialog.showModal();
}
document.getElementById("closeKey").addEventListener("click",()=>keyDialog.close());
document.getElementById("keyForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const input = e.currentTarget.elements.key, key = input.value.trim(), done = busy(e.currentTarget.querySelector(".submit-button"), "جارٍ التحقق...");
  keyError.hidden = true;
  try {
    if(!/^(github_pat|gh[a-z])_\w+$/.test(key)) throw new Error("هذا ليس مفتاح GitHub. انسخ المفتاح كاملًا، ويبدأ بـ github_pat_");
    await github("git/blobs", key, "POST", {content:"game-hub", encoding:"utf-8"}); // تجربة كتابة لا تغيّر أي ملف
    await storeKey(key);
  } catch(error){ keyError.textContent = error.message; keyError.hidden = false; input.select(); return; }
  finally { done(); }
  publishKey = key; input.value = ""; keyDialog.close();
  await loadGames(); await offerLocalGames();
  if(afterKey) afterKey();
});

render();
if(loggedIn) startSession(); else loadGames();
