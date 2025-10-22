// ...existing code...
// Versión para navegador: no uses require() aquí.

let model = null;
const inputEl = document.getElementById('input');
const classifyBtn = document.getElementById('classifyBtn');
const clearBtn = document.getElementById('clearBtn');
const classifyBatchBtn = document.getElementById('classifyBatchBtn');
const resultsEl = document.getElementById('results');
const statusEl = document.getElementById('status');
const thresholdEl = document.getElementById('threshold');
const thValEl = document.getElementById('thVal');
const tableContainer = document.getElementById('tableContainer');

let defaultExamples = [
  "We're dudes on computers, moron. You are quite astonishingly stupid.",
  "Please stop. If you continue to vandalize Wikipedia, as you did to Kmart, you will be blocked from editing.",
  "I respect your point of view, and when this discussion originated on 8th April I would have tended to agree with you.",
  "you suck",
  "i love u",
  "black monkey",
  "kys"
];

// Cargar modelo con el umbral actual
async function loadModel() {
  const t = parseFloat(thresholdEl.value);
  thValEl.textContent = t.toFixed(2);
  statusEl.textContent = `Cargando modelo (umbral ${t.toFixed(2)})...`;
  classifyBtn.disabled = true;
  classifyBatchBtn.disabled = true;
  try {
    model = await toxicity.load(t);
    statusEl.textContent = 'Modelo cargado. Listo para clasificar.';
    classifyBtn.disabled = false;
    classifyBatchBtn.disabled = false;
    // clasificación de ejemplo para verificar
    const preds = await model.classify(['you suck']);
    console.log('Predicciones de ejemplo:', preds);
  } catch (err) {
    statusEl.textContent = 'Error cargando el modelo: ' + (err && err.message ? err.message : err);
    console.error(err);
  }
}

// Clasificar el texto del textarea (vista individual)
async function classifyText() {
  const text = inputEl.value.trim();
  if (!text) {
    resultsEl.innerHTML = '<em>Escribe algo para clasificar.</em>';
    return;
  }
  if (!model) {
    statusEl.textContent = 'Modelo no cargado.';
    return;
  }
  statusEl.textContent = 'Clasificando...';
  classifyBtn.disabled = true;
  try {
    const predictions = await model.classify([text]);
    resultsEl.innerHTML = '';
    const threshold = parseFloat(thresholdEl.value);

    // Mostrar texto con coincidencias resaltadas (si hay spans)
    const allSpans = [];
    predictions.forEach(p => {
      const r = p.results && p.results[0];
      if (r && r.match && Array.isArray(r.match)) {
        r.match.forEach(m => {
          if (m && typeof m === 'object' && m.start != null && m.end != null) {
            allSpans.push({ start: m.start, end: m.end });
          }
        });
      }
    });
    allSpans.sort((a,b)=>a.start-b.start);
    const merged = [];
    allSpans.forEach(s => {
      if (!merged.length || s.start > merged[merged.length-1].end) merged.push({...s});
      else merged[merged.length-1].end = Math.max(merged[merged.length-1].end, s.end);
    });

    const textBox = document.createElement('div');
    textBox.className = 'pred';
    const tTitle = document.createElement('div');
    tTitle.innerHTML = '<strong>Texto:</strong>';
    textBox.appendChild(tTitle);
    const pText = document.createElement('div');

    if (merged.length === 0) {
      pText.textContent = text;
    } else {
      let last = 0;
      merged.forEach(s => {
        if (s.start > last) pText.appendChild(document.createTextNode(text.slice(last, s.start)));
        const ms = document.createElement('span');
        ms.className = 'match';
        ms.textContent = text.slice(s.start, s.end);
        pText.appendChild(ms);
        last = s.end;
      });
      if (last < text.length) pText.appendChild(document.createTextNode(text.slice(last)));
    }
    textBox.appendChild(pText);
    resultsEl.appendChild(textBox);

    // Mostrar cada etiqueta
    predictions.forEach(p => {
      const r = p.results && p.results[0];
      const prob = r && r.probabilities ? r.probabilities[1] : (r && r.probability ? r.probability : 0);
      const toxic = !!(prob >= threshold || (r && r.match && r.match.length));
      const div = document.createElement('div');
      div.className = 'pred' + (toxic ? ' positive' : '');
      const name = document.createElement('div');
      name.innerHTML = `<span class="name">${p.label}</span><span class="prob">${(prob*100).toFixed(1)}%</span>`;
      div.appendChild(name);
      const verdict = document.createElement('div');
      verdict.textContent = toxic ? 'POSITIVO (toxicity detectada)' : 'Negativo';
      div.appendChild(verdict);

      // mostrar coincidencias para esta etiqueta si trae spans
      if (r && r.match && Array.isArray(r.match)) {
        const spans = r.match.filter(m => m && typeof m === 'object' && m.start != null);
        if (spans.length) {
          const mdiv = document.createElement('div');
          mdiv.style.marginTop = '6px';
          mdiv.style.fontSize = '0.9em';
          mdiv.innerHTML = '<strong>Coincidencias:</strong> ';
          spans.forEach(s => {
            const ms = document.createElement('span');
            ms.className = 'match';
            ms.textContent = text.slice(s.start, s.end);
            ms.style.marginRight = '6px';
            mdiv.appendChild(ms);
          });
          div.appendChild(mdiv);
        }
      }

      resultsEl.appendChild(div);
    });

    statusEl.textContent = 'Clasificación completada.';
  } catch (err) {
    statusEl.textContent = 'Error al clasificar: ' + (err && err.message ? err.message : err);
    console.error(err);
  } finally {
    classifyBtn.disabled = false;
  }
}

// Clasificar varios ejemplos y mostrar tabla como en la imagen
async function classifyBatch(examples = defaultExamples) {
  if (!model) {
    statusEl.textContent = 'Modelo no cargado.';
    return;
  }
  statusEl.textContent = 'Clasificando lote...';
  classifyBatchBtn.disabled = true;
  try {
    // llamar una vez con todo el array
    const predictions = await model.classify(examples);
    // predictions: array por etiqueta; cada p.results es array por entrada
    // construir cabecera de tabla
    const labels = predictions.map(p => p.label);
    const threshold = parseFloat(thresholdEl.value);

    const table = document.createElement('table');
    table.className = 'demo';
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const thText = document.createElement('th');
    thText.textContent = 'text';
    headerRow.appendChild(thText);
    labels.forEach(l => {
      const th = document.createElement('th');
      th.textContent = l;
      headerRow.appendChild(th);
    });
    const thToxic = document.createElement('th');
    thToxic.textContent = 'toxicity';
    headerRow.appendChild(thToxic);
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    // por cada ejemplo (índice i) crear fila
    for (let i = 0; i < examples.length; i++) {
      const row = document.createElement('tr');
      const tdText = document.createElement('td');
      tdText.textContent = examples[i];
      row.appendChild(tdText);

      let anyToxic = false;

      for (let p = 0; p < predictions.length; p++) {
        const pred = predictions[p];
        const r = pred.results && pred.results[i];
        // r may be undefined -> null
        const td = document.createElement('td');

        if (!r) {
          td.textContent = 'null';
          td.className = 'null';
        } else {
          // r.match can be null/false/true or array of spans (newer API)
          let isMatch = false;
          if (Array.isArray(r.match)) {
            // spans -> non-empty means match
            isMatch = r.match.length > 0;
          } else if (typeof r.match === 'boolean') {
            isMatch = r.match;
          } else if (r.match == null) {
            isMatch = false;
          }
          const prob = r.probabilities ? r.probabilities[1] : (r.probability || 0);
          const positive = isMatch || (prob >= threshold);
          if (positive) {
            td.textContent = 'true';
            td.className = 'true';
            anyToxic = true;
          } else {
            td.textContent = 'false';
            td.className = 'false';
          }
          // mostrar probabilidad al pasar el mouse (title)
          td.title = `prob ${(prob*100).toFixed(1)}%`;
          // si r.match es null (no spans info) y no match, mostrar 'null' visual alternativa:
          if (r.match == null && !isMatch) {
            // indicar que no hay spans disponibles -> se mantiene false pero con título
          }
        }
        row.appendChild(td);
      }

      const tdFinal = document.createElement('td');
      tdFinal.textContent = anyToxic ? 'true' : 'false';
      tdFinal.className = anyToxic ? 'true' : 'false';
      row.appendChild(tdFinal);

      tbody.appendChild(row);
    }

    table.appendChild(tbody);
    tableContainer.innerHTML = ''; // limpiar
    tableContainer.appendChild(table);
    statusEl.textContent = 'Clasificación por lote completada.';
  } catch (err) {
    statusEl.textContent = 'Error en clasificación por lote: ' + (err && err.message ? err.message : err);
    console.error(err);
  } finally {
    classifyBatchBtn.disabled = false;
  }
}

// Eventos
classifyBtn.addEventListener('click', classifyText);
clearBtn.addEventListener('click', () => {
  inputEl.value = '';
  resultsEl.innerHTML = '';
  tableContainer.innerHTML = '';
});
classifyBatchBtn.addEventListener('click', () => classifyBatch());

// Recargar modelo si cambia el umbral
let reloadTimer = null;
thresholdEl.addEventListener('input', () => {
  thValEl.textContent = parseFloat(thresholdEl.value).toFixed(2);
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(loadModel, 600);
});

// Inicializar
loadModel();
// ...existing code...