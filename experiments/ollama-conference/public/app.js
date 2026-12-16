const participants = [
  { id: 'ouroboros', name: 'Ouroboros', role: 'Estratega pragmático', goal: 'Prioriza viabilidad, tiempo y una implementación que pueda terminarse esta semana.', thinking: 'Buscando el camino que sí puede cerrarse…', voice: (choice) => `${choice}: es la ruta más ejecutable.`, fallbackRisk: 'El alcance puede crecer.' },
  { id: 'pleroma', name: 'Pleroma', role: 'Defensor de las personas', goal: 'Prioriza utilidad cotidiana, claridad y el beneficio directo para las personas.', thinking: 'Pensando en quién recibirá realmente el beneficio…', voice: (choice) => `${choice}: ofrece el beneficio más visible.`, fallbackRisk: 'Puede no servir a todos.' },
  { id: 'samsara', name: 'Samsara', role: 'Crítico de riesgos', goal: 'Busca fallos, costes ocultos, dependencias y consecuencias no previstas.', thinking: 'Siguiendo las consecuencias antes de decidir…', voice: (choice) => `${choice}: sus riesgos parecen controlables.`, fallbackRisk: 'Hay costes todavía ocultos.' },
];

const state = { round: 0, decisions: [], summaries: Object.fromEntries(participants.map((item) => [item.id, 'Sin memoria previa.'])) };
const byId = (id) => document.getElementById(id);
const participantRoot = byId('participants');

function renderEmptyParticipants() {
  participantRoot.innerHTML = participants.map((person, index) => `<article class="participant agent-${index + 1}" id="card-${person.id}"><header><span class="agent-index">0${index + 1}</span><span>${person.name}</span></header><div class="role">${person.role}</div><div class="personal empty">“En espera.”</div><div class="answer empty">Sin opinión todavía.</div><div class="vote">SIN VOTO</div></article>`).join('');
}

function safeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
}

function parseOpinion(raw, options) {
  try {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    const parsed = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : raw);
    const normalized = options.find((option) => option.toLowerCase() === String(parsed.choice ?? '').trim().toLowerCase());
    return { choice: normalized || 'ABSTENCIÓN', confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)), reason: String(parsed.reason || 'Sin explicación válida.'), risk: String(parsed.risk || 'No indicado.') };
  } catch {
    return { choice: 'ABSTENCIÓN', confidence: 0, reason: raw || 'Respuesta vacía.', risk: 'La respuesta no respetó JSON.' };
  }
}

async function callModel(system, prompt, choices) {
  const result = await fetch('/api/conference-turn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: byId('model').value.trim(), system, prompt, choices }) });
  const data = await result.json();
  if (!result.ok) throw new Error(data.error || `Error HTTP ${result.status}`);
  return data;
}

function decide(opinions, options) {
  const tally = Object.fromEntries(options.map((option) => [option, { votes: 0, confidence: 0 }]));
  for (const opinion of opinions) if (tally[opinion.choice]) { tally[opinion.choice].votes += 1; tally[opinion.choice].confidence += opinion.confidence; }
  const ranking = Object.entries(tally).sort((a, b) => b[1].votes - a[1].votes || b[1].confidence - a[1].confidence);
  const tied = ranking.length > 1 && ranking[0][1].votes === ranking[1][1].votes && ranking[0][1].confidence === ranking[1][1].confidence;
  return { winner: tied || ranking[0][1].votes === 0 ? 'SIN CONSENSO' : ranking[0][0], tally };
}

async function runRound() {
  const scenario = byId('scenario').value.trim();
  const options = byId('options').value.split('\n').map((line) => line.trim()).filter(Boolean);
  const facts = byId('facts').value.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!scenario || options.length < 2 || facts.length === 0) return setStatus('Completa la situación, al menos dos opciones y un hecho.', true);

  byId('run').disabled = true;
  state.round += 1;
  byId('round').textContent = `Ronda ${state.round}`;
  const opinions = [];
  const logs = [];

  try {
    for (const person of participants) {
      setStatus(`${person.name} está pensando…`);
      document.querySelectorAll('.participant').forEach((card) => card.classList.remove('thinking'));
      const activeCard = byId(`card-${person.id}`);
      activeCard.classList.add('thinking');
      activeCard.querySelector('.personal').textContent = `“${person.thinking}”`;
      activeCard.querySelector('.answer').textContent = 'PROCESANDO…';
      const prior = opinions.map((item) => `${item.name} votó ${item.choice}: ${item.reason}`).join('\n') || 'Nadie ha hablado todavía.';
      const system = `Eres ${person.name}, ${person.role}, en una conferencia ficticia. ${person.goal}\nHabla en español sencillo. No inventes hechos. Decide según tu personalidad y explica tu opinión personal con dos o tres frases breves y concretas. Señala un riesgo con una frase corta. Los hechos obligatorios dominan cualquier opinión. El formato de la respuesta ya está controlado por el sistema.`;
      const prompt = `Ronda ${state.round}.\nSituación: ${scenario}\nHechos que debes respetar:\n- ${facts.join('\n- ')}\nPuedes escoger solamente una de estas opciones:\n- ${options.join('\n- ')}\nDecisiones anteriores: ${state.decisions.join('; ') || 'ninguna'}\nTu recuerdo: ${state.summaries[person.id]}\nLo que dijeron antes en esta ronda:\n${prior}\nElige ahora una opción desde tu propio rol.`;
      const result = await callModel(system, prompt, options);
      const parsed = parseOpinion(result.content, options);
      if (parsed.reason === 'Sin explicación válida.' || parsed.reason.trim().length < 15) parsed.reason = person.voice(parsed.choice);
      if (parsed.risk === 'No indicado.' || parsed.risk.trim().length < 12) parsed.risk = person.fallbackRisk;
      const opinion = { ...parsed, name: person.name, id: person.id };
      opinions.push(opinion);
      state.summaries[person.id] = `En la ronda ${state.round} elegiste ${opinion.choice} porque ${opinion.reason}`;
      logs.push({ participant: person.name, prompt, raw: result.content, parsed: opinion, metrics: result.metrics });
      const card = byId(`card-${person.id}`);
      card.classList.remove('thinking');
      card.querySelector('.answer').innerHTML = `<strong>Razón:</strong> ${safeText(opinion.reason)}<br><br><strong>Riesgo:</strong> ${safeText(opinion.risk)}`;
      card.querySelector('.personal').textContent = `“${opinion.reason || 'Mantengo reservas.'}”`;
      card.querySelector('.vote').textContent = `${opinion.choice} · ${Math.round(opinion.confidence * 100)}%`;
    }
    const result = decide(opinions, options);
    byId('consensus-indicator').textContent = result.winner === 'SIN CONSENSO' ? 'SIN CONSENSO' : 'DECISIÓN ACEPTADA';
    state.decisions.push(`Ronda ${state.round}: ${result.winner}`);
    byId('decision').innerHTML = `<strong>${safeText(result.winner)}</strong><p>Resultado calculado por el wrapper, no por el modelo.</p><ul>${Object.entries(result.tally).map(([option, score]) => `<li>${safeText(option)}: ${score.votes} voto(s), confianza acumulada ${score.confidence.toFixed(2)}</li>`).join('')}</ul>`;
    byId('debug').textContent = JSON.stringify(logs, null, 2);
    setStatus(`Ronda ${state.round} terminada. Decisión: ${result.winner}`);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error), true);
  } finally {
    byId('run').disabled = false;
  }
}

function setStatus(message, error = false) { byId('status').textContent = message; byId('status').className = `status ${error ? 'error' : 'ok'}`; }
function clearConference() { state.round = 0; state.decisions = []; state.summaries = Object.fromEntries(participants.map((item) => [item.id, 'Sin memoria previa.'])); byId('round').textContent = 'Ronda 0'; byId('consensus-indicator').textContent = 'EN ESPERA'; byId('decision').textContent = 'Ejecuta una ronda para comparar las tres opiniones.'; byId('decision').className = 'empty'; byId('debug').textContent = 'Sin actividad.'; renderEmptyParticipants(); setStatus('Conferencia reiniciada.'); }

byId('run').addEventListener('click', runRound);
byId('clear').addEventListener('click', clearConference);
setInterval(() => { byId('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }, 1000);
renderEmptyParticipants();
fetch('/api/health').then((result) => result.json()).then((health) => setStatus(health.ok && health.installed ? `Ollama listo · ${health.model}` : health.ok ? `Ollama funciona, pero no encontró ${health.model}` : health.error, !health.ok || !health.installed)).catch((error) => setStatus(error.message, true));
