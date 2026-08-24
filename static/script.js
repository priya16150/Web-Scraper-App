// ─── State ──────────────────────────────────────────────────────────────────
let currentData = null;
const HISTORY_KEY = "scraper_history";

// ─── DOM References ──────────────────────────────────────────────────────────
const urlInput       = document.getElementById("url-input");
const scrapeBtn      = document.getElementById("scrape-btn");
const progressWrap   = document.getElementById("progress-wrap");
const progressFill   = document.getElementById("progress-fill");
const progressText   = document.getElementById("progress-text");
const alertBox       = document.getElementById("alert-box");
const resultsPanel   = document.getElementById("results-panel");
const historyList    = document.getElementById("history-list");
const clearHistBtn   = document.getElementById("clear-hist-btn");

// ─── Quick URL chips ─────────────────────────────────────────────────────────
document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    urlInput.value = chip.dataset.url;
    urlInput.focus();
  });
});

// ─── Type toggle UI ──────────────────────────────────────────────────────────
document.querySelectorAll(".type-toggle").forEach(toggle => {
  toggle.addEventListener("click", () => {
    const cb = toggle.querySelector("input[type=checkbox]");
    cb.checked = !cb.checked;
    toggle.classList.toggle("checked", cb.checked);
  });
});

function getSelectedTypes() {
  return [...document.querySelectorAll(".type-toggle input:checked")].map(i => i.value);
}

// ─── Scrape ───────────────────────────────────────────────────────────────────
scrapeBtn.addEventListener("click", startScrape);
urlInput.addEventListener("keydown", e => { if (e.key === "Enter") startScrape(); });

async function startScrape() {
  const url = urlInput.value.trim();
  if (!url) { showAlert("Please enter a URL to scrape.", "error"); return; }

  const types = getSelectedTypes();
  if (types.length === 0) { showAlert("Please select at least one data type.", "error"); return; }

  hideAlert();
  showProgress("Connecting to server...");
  setScrapeBtnLoading(true);
  resultsPanel.classList.remove("visible");

  animateProgress(0, 30, 600);

  try {
    updateProgressText("Fetching page...");
    animateProgress(30, 60, 800);

    const res = await fetch("/api/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, types }),
    });

    animateProgress(60, 85, 500);
    updateProgressText("Parsing data...");

    const json = await res.json();

    if (!res.ok) {
      throw new Error(json.error || "Server returned an error.");
    }

    animateProgress(85, 100, 300);
    updateProgressText("Rendering results...");

    await delay(350);
    hideProgress();
    currentData = json;
    renderResults(json);
    addToHistory(json);
    showAlert(`✅ Scraped ${json.domain} in ${json.elapsed_seconds}s`, "success");

  } catch (err) {
    hideProgress();
    showAlert(`❌ ${err.message}`, "error");
  } finally {
    setScrapeBtnLoading(false);
  }
}

// ─── Render Results ───────────────────────────────────────────────────────────
function renderResults(data) {
  const r = data.results;

  // Stats
  document.getElementById("stat-headlines").textContent  = countItems(r.headlines);
  document.getElementById("stat-links").textContent      = countItems(r.links);
  document.getElementById("stat-images").textContent     = countItems(r.images);
  document.getElementById("stat-paragraphs").textContent = countItems(r.paragraphs);
  document.getElementById("stat-tables").textContent     = countItems(r.tables);
  document.getElementById("stat-speed").textContent      = data.elapsed_seconds + "s";

  // Build tabs dynamically
  renderHeadlines(r.headlines || []);
  renderLinks(r.links || []);
  renderImages(r.images || []);
  renderParagraphs(r.paragraphs || []);
  renderTables(r.tables || []);
  renderMetadata(r.metadata || {});

  // Update tab counts
  updateTabCount("tab-headlines", countItems(r.headlines));
  updateTabCount("tab-links",     countItems(r.links));
  updateTabCount("tab-images",    countItems(r.images));
  updateTabCount("tab-paragraphs",countItems(r.paragraphs));
  updateTabCount("tab-tables",    countItems(r.tables));

  // Activate first visible tab
  const firstActive = document.querySelector(".tab-btn");
  if (firstActive) firstActive.click();

  resultsPanel.classList.add("visible");
}

function countItems(arr) {
  if (!arr || typeof arr === "object" && arr.error) return 0;
  return Array.isArray(arr) ? arr.length : Object.keys(arr).length;
}

function updateTabCount(id, count) {
  const btn = document.getElementById(id);
  if (btn) btn.querySelector(".count").textContent = count;
}

// Headlines
function renderHeadlines(items) {
  const el = document.getElementById("pane-headlines");
  if (!items.length) { el.innerHTML = emptyState("📰", "No headlines found"); return; }
  el.innerHTML = items.map(h => `
    <div class="headline-item ${h.level}">
      <div class="headline-tag">${h.level}</div>
      <div class="headline-text">${escHtml(h.text)}</div>
    </div>`).join("");
}

// Links
function renderLinks(items) {
  const el = document.getElementById("pane-links");
  if (!items.length) { el.innerHTML = emptyState("🔗", "No links found"); return; }
  el.innerHTML = `
    <input class="search-input" id="link-search" placeholder="🔍  Filter links..." oninput="filterLinks(this.value)">
    <div id="links-container">
      ${items.map(l => linkItem(l)).join("")}
    </div>`;
  el._allLinks = items;
}

function linkItem(l) {
  return `<div class="link-item">
    <span class="link-text">${escHtml(l.text)}</span>
    <a class="link-url" href="${escHtml(l.url)}" target="_blank" rel="noopener">${escHtml(l.url)}</a>
  </div>`;
}

function filterLinks(query) {
  const container = document.getElementById("links-container");
  const el = document.getElementById("pane-links");
  if (!el._allLinks) return;
  const q = query.toLowerCase();
  const filtered = el._allLinks.filter(l =>
    l.text.toLowerCase().includes(q) || l.url.toLowerCase().includes(q)
  );
  container.innerHTML = filtered.map(linkItem).join("") || emptyState("🔍", "No links match your search");
}

// Images
function renderImages(items) {
  const el = document.getElementById("pane-images");
  if (!items.length) { el.innerHTML = emptyState("🖼️", "No images found"); return; }
  el.innerHTML = `<div class="images-grid">${
    items.map(img => `
      <div class="img-card">
        <img src="${escHtml(img.src)}" alt="${escHtml(img.alt)}" loading="lazy" onerror="this.style.display='none'">
        <div class="img-alt" title="${escHtml(img.alt)}">${escHtml(img.alt)}</div>
      </div>`).join("")
  }</div>`;
}

// Paragraphs
function renderParagraphs(items) {
  const el = document.getElementById("pane-paragraphs");
  if (!items.length) { el.innerHTML = emptyState("📄", "No paragraphs found"); return; }
  el.innerHTML = items.map(p => `<div class="para-item">${escHtml(p.text)}</div>`).join("");
}

// Tables
function renderTables(items) {
  const el = document.getElementById("pane-tables");
  if (!items.length) { el.innerHTML = emptyState("📊", "No tables found"); return; }
  el.innerHTML = items.map((t, i) => {
    const headers = t.headers.length
      ? `<thead><tr>${t.headers.map(h => `<th>${escHtml(h)}</th>`).join("")}</tr></thead>`
      : "";
    const rows = t.rows.map(r => `<tr>${r.map(c => `<td>${escHtml(c)}</td>`).join("")}</tr>`).join("");
    return `<p style="font-size:.78rem;color:var(--text-muted);margin-bottom:6px;">Table ${i+1} — ${t.rows.length} rows</p>
      <div class="table-wrap"><table>${headers}<tbody>${rows}</tbody></table></div>`;
  }).join("");
}

// Metadata
function renderMetadata(meta) {
  const el = document.getElementById("pane-metadata");
  if (!Object.keys(meta).length) { el.innerHTML = emptyState("🏷️", "No metadata found"); return; }
  const skip = ["og_image"];
  el.innerHTML = `<div class="meta-grid">
    ${Object.entries(meta).filter(([k]) => !skip.includes(k)).map(([k, v]) => `
      <div class="meta-card">
        <div class="meta-key">${escHtml(k.replace(/_/g," "))}</div>
        <div class="meta-val">${escHtml(v)}</div>
      </div>`).join("")}
    ${meta.og_image && meta.og_image !== "N/A" ? `
      <div class="meta-card">
        <div class="meta-key">OG Image</div>
        <img class="meta-img" src="${escHtml(meta.og_image)}" alt="OG image" onerror="this.style.display='none'">
      </div>` : ""}
  </div>`;
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.pane).classList.add("active");
  });
});

// ─── Export ───────────────────────────────────────────────────────────────────
document.getElementById("export-json").addEventListener("click", () => {
  if (!currentData) return;
  const blob = new Blob([JSON.stringify(currentData, null, 2)], { type: "application/json" });
  downloadBlob(blob, `scrape_${sanitizeName(currentData.domain)}.json`);
});

document.getElementById("export-csv").addEventListener("click", () => {
  if (!currentData) return;
  let csv = "Type,Content,URL\n";

  (currentData.results.headlines || []).forEach(h =>
    csv += `"headline","${esc(h.level + ": " + h.text)}",""\n`);
  (currentData.results.links || []).forEach(l =>
    csv += `"link","${esc(l.text)}","${esc(l.url)}"\n`);
  (currentData.results.paragraphs || []).forEach(p =>
    csv += `"paragraph","${esc(p.text)}",""\n`);
  (currentData.results.images || []).forEach(img =>
    csv += `"image","${esc(img.alt)}","${esc(img.src)}"\n`);

  const blob = new Blob([csv], { type: "text/csv" });
  downloadBlob(blob, `scrape_${sanitizeName(currentData.domain)}.csv`);
});

function esc(s) { return String(s).replace(/"/g, '""'); }
function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ─── History ──────────────────────────────────────────────────────────────────
function addToHistory(data) {
  let hist = getHistory();
  hist.unshift({ url: data.url, domain: data.domain, time: new Date().toISOString() });
  hist = hist.slice(0, 15);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(hist));
  renderHistory();
}

function getHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; }
}

function renderHistory() {
  const hist = getHistory();
  if (!hist.length) {
    historyList.innerHTML = `<div class="history-empty">No scraping history yet.<br>Try scraping a website!</div>`;
    return;
  }
  historyList.innerHTML = hist.map(h => `
    <div class="history-item" onclick="loadFromHistory('${escHtml(h.url)}')">
      <span class="h-domain">${escHtml(h.domain)}</span>
      <span class="h-time">${formatTime(h.time)}</span>
    </div>`).join("");
}

function loadFromHistory(url) {
  urlInput.value = url;
  startScrape();
}

clearHistBtn.addEventListener("click", () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ─── Progress Helpers ─────────────────────────────────────────────────────────
function showProgress(msg) {
  progressWrap.classList.add("visible");
  updateProgressText(msg);
  progressFill.style.width = "0%";
}
function hideProgress() { progressWrap.classList.remove("visible"); }
function updateProgressText(t) { progressText.textContent = t; }

function animateProgress(from, to, duration) {
  const start = performance.now();
  function step(now) {
    const elapsed = now - start;
    const pct = Math.min((elapsed / duration), 1);
    progressFill.style.width = (from + (to - from) * easeOut(pct)) + "%";
    if (pct < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

// ─── Alert Helpers ────────────────────────────────────────────────────────────
function showAlert(msg, type) {
  alertBox.textContent = msg;
  alertBox.className = `alert ${type} visible`;
}
function hideAlert() { alertBox.classList.remove("visible"); }

// ─── Button Loading State ─────────────────────────────────────────────────────
function setScrapeBtnLoading(loading) {
  scrapeBtn.disabled = loading;
  scrapeBtn.innerHTML = loading
    ? `<span>⏳</span> Scraping...`
    : `<span>🕷️</span> Scrape`;
}

// ─── Utilities ────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function sanitizeName(s) { return s.replace(/[^a-z0-9]/gi, "_").substring(0, 30); }
function emptyState(icon, msg) {
  return `<div class="empty-state"><div class="big-icon">${icon}</div>${msg}</div>`;
}
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ─── Init ─────────────────────────────────────────────────────────────────────
renderHistory();
