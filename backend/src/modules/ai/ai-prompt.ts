import type { AiPromptContext } from './ai.types.js';

const BASE_PROMPT = `Sei un assistente esperto di catalogazione e e-commerce moda per il brand R.M.P.
Analizza la fotografia allegata e restituisci esclusivamente un oggetto JSON con i campi "colore", "tipoCapo", "sfondo" e "descrizione".

Regole:
- "colore": colore dominante del capo, in italiano, 1-3 parole (es. "blu navy", "verde oliva").
- "tipoCapo": categoria merceologica in italiano, 1-3 parole (es. "camicia", "pantalone in lana", "giacca". Non inventare dettagli non visibili.
- "sfondo": ambiente o sfondo della foto in italiano, 1-3 parole (es. "studio fotografico", "esterno urbano", "parete neutra").
- "descrizione": 1-2 frasi in italiano, tono professionale e sintetico da e-commerce, massimo 45 parole. Descrivi il capo, il colore, la vestibilità e il contesto visibili senza inventare materiali o dettagli non osservabili.
- Usa solo testo in italiano, senza markdown e senza testo fuori dal JSON.
- Se sono presenti dati catalogo, considerali la fonte autorevole: allinea tag e descrizione a nome stile, genere, divisione e stagione, senza contraddirli.`;

/**
 * Il catalogo viene passato come contesto autorevole solo quando la foto è
 * stata abbinata a una riga della Line List.
 */
export function buildAiPrompt(context: AiPromptContext): string {
  const item = context.lineListItem;
  const lines = [BASE_PROMPT, '', `Nome file: ${context.originalFilename}`];

  if (!item) {
    lines.push('Dati catalogo Line List: non disponibili.');
    return lines.join('\n');
  }

  lines.push('Dati catalogo Line List (fonte autorevole):');

  appendIfPresent(lines, 'Nome stile', item.styleName);
  appendIfPresent(lines, 'Genere', item.gender);
  appendIfPresent(lines, 'Divisione', item.divisionDescription);
  appendIfPresent(lines, 'Stagione', item.season);
  appendIfPresent(lines, 'Codice stile', item.styleCode);
  appendIfPresent(lines, 'Codice colore', item.colorCode);
  appendIfPresent(lines, 'Mercato', item.emea);

  return lines.join('\n');
}

function appendIfPresent(
  lines: string[],
  label: string,
  value: string | null,
): void {
  const cleaned = value?.replace(/\s+/g, ' ').trim();

  if (cleaned) {
    lines.push(`- ${label}: ${cleaned}`);
  }
}
