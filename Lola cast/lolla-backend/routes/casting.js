// Troque as primeiras linhas por isso:
const express    = require('express');
const { v4: uuidv4 } = require('uuid');
const { db }     = require('../config/firebase');   // sem "bucket"
const cloudinary = require('../config/cloudinary');
const upload     = require('../middleware/upload');
const streamifier = require('streamifier');

const router = express.Router();
const COLLECTION = 'candidaturas';

// Nova função de upload para o Cloudinary
async function uploadImageToStorage(file, protocolo) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `lolla-casting/${protocolo}`,
        public_id: uuidv4(),
        resource_type: 'image',
      },
      (error, result) => {
        if (error) return reject(error);
        resolve({
          url:  result.secure_url,
          path: result.public_id,
          name: file.originalname,
          size: file.size,
        });
      }
    );
    streamifier.createReadStream(file.buffer).pipe(stream);
  });
}
/**
 * Gera um protocolo no formato LL-XXXXXX
 */
function gerarProtocolo() {
  return 'LL-' + Math.floor(100000 + Math.random() * 900000);
}

// ─────────────────────────────────────────────
//  POST /api/casting
//  Recebe dados + fotos do book, salva no Firestore + Storage
// ─────────────────────────────────────────────
router.post('/', upload.array('fotos', 10), async (req, res) => {
  try {
    // 1. Valida campos obrigatórios
    const { nome, email, telefone, dataNascimento, cidade, genero, altura, peso } = req.body;
    if (!nome || !email || !telefone || !dataNascimento || !cidade || !genero || !altura || !peso) {
      return res.status(400).json({ erro: 'Campos obrigatórios faltando.' });
    }

    if (!req.files || req.files.length < 3) {
      return res.status(400).json({ erro: 'Envie pelo menos 3 fotos do book.' });
    }

    // 2. Gera protocolo único
    const protocolo = gerarProtocolo();

    // 3. Faz upload de todas as fotos em paralelo
    const fotosUpload = await Promise.all(
      req.files.map(file => uploadImageToStorage(file, protocolo))
    );

    // 4. Monta documento para o Firestore
    const candidatura = {
      protocolo,
      status: 'pendente',           // pendente | em_analise | aprovado | reprovado
      criadoEm: new Date(),
      atualizadoEm: new Date(),

      // Dados pessoais
      dados: {
        nome:           nome.trim(),
        email:          email.trim().toLowerCase(),
        telefone:       telefone.trim(),
        dataNascimento: dataNascimento.trim(),
        cidade:         cidade.trim(),
        instagram:      req.body.instagram?.trim() || null,
      },

      // Medidas
      medidas: {
        genero:    genero.trim(),
        altura:    Number(altura),
        peso:      Number(peso),
        busto:     req.body.busto     ? Number(req.body.busto)     : null,
        cintura:   req.body.cintura   ? Number(req.body.cintura)   : null,
        quadril:   req.body.quadril   ? Number(req.body.quadril)   : null,
        manequim:  req.body.manequim  || null,
        calcado:   req.body.calcado   ? Number(req.body.calcado)   : null,
        olhos:     req.body.olhos     || null,
        cabelo:    req.body.cabelo    || null,
      },

      // Experiências (array de strings)
      experiencia: req.body.experiencia
        ? (Array.isArray(req.body.experiencia) ? req.body.experiencia : [req.body.experiencia])
        : [],

      // Observações livres
      observacoes: req.body.observacoes?.trim() || null,

      // Fotos do book (URLs no Storage)
      book: fotosUpload,

      // Análise de IA (preenchida depois pelo agente)
      analise: null,
    };

    // 5. Salva no Firestore (ID do documento = protocolo)
    await db.collection(COLLECTION).doc(protocolo).set(candidatura);

    return res.status(201).json({
      sucesso: true,
      protocolo,
      mensagem: 'Candidatura recebida! Nossa equipe analisará em até 72h.',
      fotos: fotosUpload.length,
    });

  } catch (err) {
    console.error('[POST /casting]', err);
    return res.status(500).json({ erro: 'Erro interno ao processar candidatura.', detalhe: err.message });
  }
});

// ─────────────────────────────────────────────
//  GET /api/casting
//  Lista todas as candidaturas (painel do agente)
//  Query params: status, limit, page
// ─────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { status, limit = 20, page = 1 } = req.query;
    let query = db.collection(COLLECTION).orderBy('criadoEm', 'desc');

    if (status) query = query.where('status', '==', status);

    const limitNum = Math.min(Number(limit), 100);
    query = query.limit(limitNum);

    // Paginação simples via offset
    if (page > 1) {
      query = query.offset((page - 1) * limitNum);
    }

    const snapshot = await query.get();
    const candidaturas = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      // Converte Timestamps do Firestore para ISO string
      criadoEm:    doc.data().criadoEm?.toDate?.()?.toISOString?.() || doc.data().criadoEm,
      atualizadoEm: doc.data().atualizadoEm?.toDate?.()?.toISOString?.() || doc.data().atualizadoEm,
    }));

    // Contagem total (sem filtros de paginação)
    const totalSnap = await db.collection(COLLECTION)
      .where('status', '==', status || 'pendente').count().get();

    return res.json({
      candidaturas,
      total: totalSnap.data().count,
      pagina: Number(page),
      limite: limitNum,
    });

  } catch (err) {
    console.error('[GET /casting]', err);
    return res.status(500).json({ erro: 'Erro ao buscar candidaturas.' });
  }
});

// ─────────────────────────────────────────────
//  GET /api/casting/:protocolo
//  Detalhes de uma candidatura
// ─────────────────────────────────────────────
router.get('/:protocolo', async (req, res) => {
  try {
    const doc = await db.collection(COLLECTION).doc(req.params.protocolo).get();

    if (!doc.exists) {
      return res.status(404).json({ erro: 'Candidatura não encontrada.' });
    }

    const data = doc.data();
    return res.json({
      id: doc.id,
      ...data,
      criadoEm:    data.criadoEm?.toDate?.()?.toISOString?.()    || data.criadoEm,
      atualizadoEm: data.atualizadoEm?.toDate?.()?.toISOString?.() || data.atualizadoEm,
    });

  } catch (err) {
    console.error('[GET /casting/:protocolo]', err);
    return res.status(500).json({ erro: 'Erro ao buscar candidatura.' });
  }
});

// ─────────────────────────────────────────────
//  PATCH /api/casting/:protocolo/status
//  Atualiza status pelo agente (aprovado / reprovado / em_analise)
// ─────────────────────────────────────────────
router.patch('/:protocolo/status', async (req, res) => {
  try {
    const { status, analise } = req.body;
    const statusValidos = ['pendente', 'em_analise', 'aprovado', 'reprovado'];

    if (!status || !statusValidos.includes(status)) {
      return res.status(400).json({ erro: `Status inválido. Use: ${statusValidos.join(', ')}` });
    }

    const update = { status, atualizadoEm: new Date() };
    if (analise) update.analise = analise;

    await db.collection(COLLECTION).doc(req.params.protocolo).update(update);

    return res.json({ sucesso: true, protocolo: req.params.protocolo, status });

  } catch (err) {
    console.error('[PATCH /casting/:protocolo/status]', err);
    return res.status(500).json({ erro: 'Erro ao atualizar status.' });
  }
});

// ─────────────────────────────────────────────
//  DELETE /api/casting/:protocolo
//  Remove candidatura + fotos do Storage
// ─────────────────────────────────────────────
router.delete('/:protocolo', async (req, res) => {
  try {
    const protocolo = req.params.protocolo;
    const doc = await db.collection(COLLECTION).doc(protocolo).get();

    if (!doc.exists) {
      return res.status(404).json({ erro: 'Candidatura não encontrada.' });
    }

    // Remove fotos do Storage
    const { book = [] } = doc.data();
    await Promise.all(book.map(foto => bucket.file(foto.path).delete().catch(() => {})));

    // Remove documento do Firestore
    await db.collection(COLLECTION).doc(protocolo).delete();

    return res.json({ sucesso: true, mensagem: `Candidatura ${protocolo} removida.` });

  } catch (err) {
    console.error('[DELETE /casting/:protocolo]', err);
    return res.status(500).json({ erro: 'Erro ao remover candidatura.' });
  }
});

module.exports = router;
