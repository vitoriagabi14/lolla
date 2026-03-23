// server.js — Lolla Labs Casting Backend
require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const morgan  = require('morgan');
const path    = require('path');

const castingRoutes = require('./routes/casting');
const analiseRoutes = require('./routes/analise');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─────────────────────────────────────────────
//  Middlewares globais
// ─────────────────────────────────────────────
app.use(morgan('dev'));

app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve o front-end estático (pasta public/)
app.use(express.static(path.join(__dirname, 'public')));

// ─────────────────────────────────────────────
//  Rotas da API
// ─────────────────────────────────────────────
app.use('/api/casting', castingRoutes);
app.use('/api/analise', analiseRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    servico: 'Lolla Labs Casting API',
    versao: '1.0.0',
    ambiente: process.env.NODE_ENV || 'development',
    hora: new Date().toISOString(),
  });
});

// Fallback → serve o index.html do front-end (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─────────────────────────────────────────────
//  Tratamento de erros global
// ─────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message);

  // Erros do Multer (arquivo muito grande, tipo inválido)
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ erro: 'Arquivo muito grande. Limite: 8 MB por foto.' });
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({ erro: 'Máximo de 10 fotos permitido.' });
  }

  res.status(err.status || 500).json({
    erro: err.message || 'Erro interno do servidor.',
  });
});

// ─────────────────────────────────────────────
//  Start
// ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🔥 Lolla Labs Casting API rodando em http://localhost:${PORT}`);
  console.log(`📁 Ambiente: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🗄️  Firestore projeto: ${process.env.FIREBASE_PROJECT_ID || '(não configurado)'}\n`);
});
