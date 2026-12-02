// Дашборд навчального архіву — чистий JavaScript (fetch)

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Помилка ${res.status}: ${url}`);
  return res.json();
}

async function loadSummary() {
  const s = await getJSON("/api/summary");
  document.getElementById("kpi-total").textContent = s.total_docs;
  document.getElementById("kpi-mb").textContent = s.total_mb;
  document.getElementById("kpi-large").textContent = s.large_docs;
  document.getElementById("kpi-sections").textContent = s.sections;
}

async function loadSections() {
  const data = await getJSON("/api/sections");
  const max = Math.max(1, ...data.map(d => d.docs_count));
  const chart = document.getElementById("chart-sections");
  chart.innerHTML = "";
  data.forEach(d => {
    const row = document.createElement("div");
    row.className = "hbar";
    const hot = d.docs_count > 2 ? " hot" : "";
    row.innerHTML = `
      <span title="${d.total_mb} МБ">${d.name}</span>
      <div class="hbar-track"><div class="hbar-fill${hot}" style="width:${d.docs_count / max * 100}%"></div></div>
      <span class="hbar-val">${d.docs_count}</span>`;
    chart.appendChild(row);
  });

  // заповнення списків розділів (фільтр і форма)
  const filter = document.getElementById("f-section");
  const formSel = document.getElementById("a-section");
  const current = filter.value;
  filter.innerHTML = '<option value="">Усі</option>';
  formSel.innerHTML = "";
  data.forEach(d => {
    filter.add(new Option(d.name, d.id));
    formSel.add(new Option(d.name, d.id));
  });
  filter.value = current;
}

async function loadTimeline() {
  const data = await getJSON("/api/timeline");
  const max = Math.max(1, ...data.map(d => d.docs_count));
  const chart = document.getElementById("chart-timeline");
  chart.innerHTML = "";
  data.forEach(d => {
    const col = document.createElement("div");
    col.className = "vbar";
    col.innerHTML = `
      <span class="vbar-val">${d.docs_count}</span>
      <div class="vbar-fill" style="height:${d.docs_count / max * 75}%"></div>
      <span class="vbar-lbl">${d.month}</span>`;
    chart.appendChild(col);
  });
}

async function loadDocs() {
  const section = document.getElementById("f-section").value;
  const size = document.getElementById("f-size").value || 0;
  let url = `/api/docs?min_size=${encodeURIComponent(size)}`;
  if (section) url += `&section_id=${encodeURIComponent(section)}`;

  const docs = await getJSON(url);
  const body = document.getElementById("docs-body");
  body.innerHTML = "";
  if (docs.length === 0) {
    body.innerHTML = '<tr><td colspan="5">Документів не знайдено</td></tr>';
    return;
  }
  docs.forEach(d => {
    const tr = document.createElement("tr");
    if (d.size_mb >= 10) tr.className = "big";
    tr.innerHTML = `
      <td>${d.id}</td>
      <td></td>
      <td>${d.section}</td>
      <td class="num">${d.size_mb}</td>
      <td>${d.archived_at}</td>`;
    tr.children[1].textContent = d.title; // захист від HTML-ін'єкцій у назві
    body.appendChild(tr);
  });
}

async function addDoc(event) {
  event.preventDefault();
  const msg = document.getElementById("a-msg");
  const payload = {
    title: document.getElementById("a-title").value.trim(),
    size_mb: Number(document.getElementById("a-size").value),
    section_id: Number(document.getElementById("a-section").value),
  };
  const res = await fetch("/api/docs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    msg.textContent = "Документ додано";
    msg.style.color = "#556b2f";
    event.target.reset();
    await refreshAll();
  } else {
    msg.textContent = "Помилка додавання";
    msg.style.color = "#b23a2a";
  }
}

async function refreshAll() {
  try {
    await Promise.all([loadSummary(), loadSections(), loadTimeline()]);
    await loadDocs();
    document.getElementById("updated").textContent =
      "Оновлено: " + new Date().toLocaleTimeString("uk-UA");
  } catch (e) {
    document.getElementById("updated").textContent = e.message;
  }
}

document.getElementById("f-section").addEventListener("change", loadDocs);
document.getElementById("f-size").addEventListener("input", loadDocs);
document.getElementById("add-form").addEventListener("submit", addDoc);

refreshAll();
