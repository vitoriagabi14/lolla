// routes/analise.js
// Rota que roda a análise de IA server-side e salva no Firestore
const express = require('express');
const { db }  = require('../config/firebase');

const router  = express.Router();
const COLLECTION = 'candidaturas';

// ─────────────────────────────────────────────
//  POST /api/analise/:protocolo
//  Gera análise de IA e persiste no documento
// ─────────────────────────────────────────────
router.post('/:protocolo', async (req, res) => {
  try {
    const docRef = db.collection(COLLECTION).doc(req.params.protocolo);
    const doc    = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ erro: 'Candidatura não encontrada.' });
    }

    const cand = doc.data();

    // Se já tem análise salva, retorna sem chamar a API novamente
    if (cand.analise && !req.query.forcar) {
      return res.json({ sucesso: true, analise: cand.analise, cache: true });
    }

    // Monta prompt
    const { dados, medidas, experiencia, observacoes, book } = cand;
    const prompt = `Você é um agente especialista em casting de moda da Lolla Labs, agência premium brasileira.
Analise este perfil de candidatura e forneça avaliação profissional detalhada.

PERFIL:
- Nome: ${dados.nome}
- Cidade: ${dados.cidade}
- Gênero/Categoria: ${medidas.genero}
- Altura: ${medidas.altura}cm | Peso: ${medidas.peso}kg
- Medidas: Busto ${medidas.busto || 'N/I'}cm | Cintura ${medidas.cintura || 'N/I'}cm | Quadril ${medidas.quadril || 'N/I'}cm
- Manequim: ${medidas.manequim || 'N/I'} | Calçado: ${medidas.calcado || 'N/I'}
- Olhos: ${medidas.olhos || 'N/I'} | Cabelo: ${medidas.cabelo || 'N/I'}
- Experiência: ${(experiencia || []).join(', ') || 'Nenhuma selecionada'}
- Fotos no book: ${(book || []).length}
- Observações: ${observacoes || 'Nenhuma'}

Responda SOMENTE com um objeto JSON válido (sem markdown, sem \`\`\`):
{
  "avaliacao": "2-3 parágrafos sobre o perfil, adequação ao mercado brasileiro, análise das características",
  "destaques": ["destaque 1", "destaque 2", "destaque 3", "destaque 4"],
  "recomendacoes": ["recomendação 1", "recomendação 2", "recomendação 3"],
  "scores": {
    "perfilComercial": { "nota": 8, "descricao": "breve justificativa" },
    "versatilidade":   { "nota": 7, "descricao": "breve justificativa" },
    "potencialEditorial": { "nota": 9, "descricao": "breve justificativa" },
    "aptidaoDigital":  { "nota": 8, "descricao": "breve justificativa" }
  },
  "notaGeral": 8
}`;

    // Chama a API Anthropic
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Anthropic API error ${response.status}: ${err}`);
    }

    const aiData  = await response.json();
    const rawText = aiData.content?.find(b => b.type === 'text')?.text || '{}';

    let analise;
    try {
      analise = JSON.parse(rawText.replace(/```json|```/g, '').trim());
    } catch {
      analise = { avaliacao: rawText, destaques: [], recomendacoes: [], scores: {}, notaGeral: null };
    }

    analise.geradoEm = new Date().toISOString();

    // Persiste no Firestore
    await docRef.update({
      analise,
      status: 'em_analise',
      atualizadoEm: new Date(),
    });

    return res.json({ sucesso: true, analise, cache: false });

  } catch (err) {
    console.error('[POST /analise/:protocolo]', err);
    return res.status(500).json({ erro: 'Erro ao gerar análise.', detalhe: err.message });
  }
});

// ─────────────────────────────────────────────
//  GET /api/analise/:protocolo
//  Retorna a análise já salva
// ─────────────────────────────────────────────
router.get('/:protocolo', async (req, res) => {
  try {
    const doc = await db.collection(COLLECTION).doc(req.params.protocolo).get();
    if (!doc.exists) return res.status(404).json({ erro: 'Candidatura não encontrada.' });

    const { analise } = doc.data();
    if (!analise) return res.status(404).json({ erro: 'Análise ainda não gerada.' });

    return res.json({ sucesso: true, analise });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao buscar análise.' });
  }
});

module.exports = router;
