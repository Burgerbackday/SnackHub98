import { parseConferenceOpinionOutput } from './llm-output';
import { anomalySystemPrompt } from './burning-one-anomaly';

export type ConferenceOpinion = {
  id: 'ouroboros' | 'pleroma' | 'samsara';
  name: string;
  role: string;
  choice: string;
  confidence: number;
  reason: string;
  risk: string;
};

export type ConferenceDecision = {
  winner: string;
  opinions: ConferenceOpinion[];
  tally: Record<string, { votes: number; confidence: number }>;
};

const participants = [
  { id: 'ouroboros' as const, name: 'Ouroboros', role: 'Estratega pragmático', goal: 'Prioriza viabilidad, tiempo y una implementación que pueda terminarse pronto.', fallback: (choice: string) => `${choice}: es la ruta más ejecutable.`, risk: 'El alcance puede crecer.' },
  { id: 'pleroma' as const, name: 'Pleroma', role: 'Defensor de las personas', goal: 'Prioriza utilidad cotidiana, claridad y beneficio directo para las personas.', fallback: (choice: string) => `${choice}: ofrece el beneficio más visible.`, risk: 'Puede no servir a todos.' },
  { id: 'samsara' as const, name: 'Samsara', role: 'Crítico de riesgos', goal: 'Busca fallos, costes ocultos, dependencias y consecuencias no previstas.', fallback: (choice: string) => `${choice}: sus riesgos parecen controlables.`, risk: 'Hay costes todavía ocultos.' },
];

export async function runConference(input: {
  endpoint: string;
  model: string;
  scenario: string;
  facts: string[];
  choices: string[];
  language?: 'es' | 'en';
  onThinking?: (id: ConferenceOpinion['id']) => void;
  onLoadProgress?: (progress: number) => void;
  anomalyExposure?: number;
}): Promise<ConferenceDecision> {
  const endpoint = input.endpoint.replace(/\/$/, '');
  if (!endpoint) throw new Error(input.language === 'es' ? 'Configura el wrapper LAN desde AI Engine Wizard.' : 'Configure the LAN wrapper in AI Engine Wizard.');
  const opinions: ConferenceOpinion[] = [];

  for (const person of participants) {
    input.onThinking?.(person.id);
    const prior = opinions.map((item) => `${item.name} eligió ${item.choice}: ${item.reason}`).join('\n') || 'Nadie ha hablado todavía.';
    const languageRule = input.language === 'en' ? 'Speak in simple English.' : 'Habla en español sencillo.';
    const system = `Eres ${person.name}, ${person.role}, en una conferencia ficticia. ${person.goal}\n${languageRule} No inventes hechos. Explica tu opinión personal con dos o tres frases breves. Señala un riesgo corto. Los hechos obligatorios dominan cualquier opinión.\n${anomalySystemPrompt(input.anomalyExposure ?? 0, input.language ?? 'es')}`;
    const prompt = `Situación: ${input.scenario}\nHechos obligatorios:\n- ${input.facts.join('\n- ')}\nOpciones permitidas:\n- ${input.choices.join('\n- ')}\nOpiniones anteriores:\n${prior}\nElige ahora desde tu propio rol.`;
    let content: string;
    if (endpoint.startsWith('local://')) {
      const { generateLocalOpinion } = await import('./local-llm');
      content = await generateLocalOpinion({ system, prompt, choices: input.choices, onLoadProgress: input.onLoadProgress });
    } else {
      const response = await fetch(`${endpoint}/api/conference-turn`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ system, prompt, choices: input.choices }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `El wrapper respondió ${response.status}`);
      content = data.content ?? '';
    }
    let parsed;
    try { parsed = parseConferenceOpinionOutput(content, input.choices); }
    catch { parsed = { choice: input.choices[0], confidence: 0, reason: '', risk: '' }; }
    opinions.push({
      id: person.id,
      name: person.name,
      role: person.role,
      choice: parsed.choice,
      confidence: parsed.confidence,
      reason: parsed.reason.trim().length >= 15 ? parsed.reason : person.fallback(parsed.choice),
      risk: parsed.risk.trim().length >= 12 ? parsed.risk : person.risk,
    });
  }

  const tally = Object.fromEntries(input.choices.map((choice) => [choice, { votes: 0, confidence: 0 }]));
  for (const opinion of opinions) {
    tally[opinion.choice].votes += 1;
    tally[opinion.choice].confidence += opinion.confidence;
  }
  const ranking = Object.entries(tally).sort((a, b) => b[1].votes - a[1].votes || b[1].confidence - a[1].confidence);
  const tied = ranking.length > 1 && ranking[0][1].votes === ranking[1][1].votes && ranking[0][1].confidence === ranking[1][1].confidence;
  return { winner: tied ? 'SIN CONSENSO' : ranking[0][0], opinions, tally };
}

