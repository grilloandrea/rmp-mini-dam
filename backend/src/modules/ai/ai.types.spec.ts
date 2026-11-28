import { AiAnalysisError, parseAiAnalysis } from './ai.types.js';

describe('parseAiAnalysis', () => {
  it('valida e normalizza la risposta JSON di Gemini', () => {
    const result = parseAiAnalysis(
      JSON.stringify({
        colore: '  Blu   Navy ',
        tipoCapo: 'Camicia in Lino',
        sfondo: 'Studio Fotografico',
        descrizione: '  Camicia leggera dal taglio rilassato.  ',
      }),
    );

    expect(result).toEqual({
      colore: 'blu navy',
      tipoCapo: 'camicia in lino',
      sfondo: 'studio fotografico',
      descrizione: 'Camicia leggera dal taglio rilassato.',
    });
  });

  it('accetta JSON racchiuso in code fence markdown', () => {
    const result = parseAiAnalysis(
      '```json\n{"colore":"verde","tipoCapo":"giacca","sfondo":"esterno","descrizione":"Giacca verde."}\n```',
    );

    expect(result.colore).toBe('verde');
    expect(result.descrizione).toBe('Giacca verde.');
  });

  it('rifiuta una risposta priva dei campi richiesti', () => {
    expect(() =>
      parseAiAnalysis('{"colore":"blu","tipoCapo":"camicia"}'),
    ).toThrow(AiAnalysisError);
  });

  it('rifiuta una risposta che non è JSON', () => {
    expect(() => parseAiAnalysis('Ecco la descrizione: camicia blu')).toThrow(
      AiAnalysisError,
    );
  });

  it('rifiuta una risposta vuota', () => {
    expect(() => parseAiAnalysis('   ')).toThrow(AiAnalysisError);
  });
});
