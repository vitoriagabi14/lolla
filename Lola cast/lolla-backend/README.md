# 🔥 Lolla Labs — Casting Digital Backend

Node.js + Firebase Firestore + Firebase Storage + Anthropic API

---

## Pré-requisitos

- Node.js 18+
- Conta no [Firebase](https://console.firebase.google.com/) (gratuito para começar)
- Chave da [API Anthropic](https://console.anthropic.com/)

---

## 1. Configurar o Firebase

### 1.1 Criar projeto
1. Acesse https://console.firebase.google.com/
2. Clique em **"Criar projeto"** → dê um nome (ex: `lolla-casting`)
3. Desative o Google Analytics se quiser → **Criar projeto**

### 1.2 Ativar Firestore
1. No menu lateral → **Firestore Database** → **Criar banco de dados**
2. Escolha **"Iniciar no modo de produção"** (você pode ajustar as regras depois)
3. Selecione a região **`southamerica-east1`** (São Paulo) → **Ativar**

### 1.3 Ativar Storage
1. No menu lateral → **Storage** → **Começar**
2. Aceite as regras padrão → selecione **`southamerica-east1`** → **Concluído**

### 1.4 Gerar Service Account (chave do Admin SDK)
1. ⚙️ **Configurações do projeto** (ícone de engrenagem) → **Contas de serviço**
2. Clique em **"Gerar nova chave privada"** → **Gerar chave**
3. Será baixado um arquivo `.json` com as credenciais

---

## 2. Instalar e configurar

```bash
# Clone / copie a pasta do projeto
cd lolla-backend

# Instale as dependências
npm install

# Crie o arquivo de variáveis de ambiente
cp .env.example .env
```

Abra o `.env` e preencha com os dados do `.json` baixado:

```env
FIREBASE_PROJECT_ID=lolla-casting          # campo "project_id" do JSON
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@lolla-casting.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nSUA CHAVE\n-----END PRIVATE KEY-----\n"
FIREBASE_STORAGE_BUCKET=lolla-casting.appspot.com

ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxx
PORT=3000
```

> **Dica:** O `FIREBASE_PRIVATE_KEY` deve estar entre aspas duplas e manter os `\n` literais.

---

## 3. Rodar o servidor

```bash
# Desenvolvimento (com auto-reload)
npm run dev

# Produção
npm start
```

Acesse: **http://localhost:3000**

---

## 4. Estrutura do Projeto

```
lolla-backend/
├── server.js              # Entrada — Express + middlewares + rotas
├── .env.example           # Template de variáveis de ambiente
├── package.json
│
├── config/
│   └── firebase.js        # Inicializa Admin SDK (Firestore + Storage)
│
├── middleware/
│   └── upload.js          # Multer — validação e upload em memória
│
├── routes/
│   ├── casting.js         # CRUD de candidaturas
│   └── analise.js         # Geração e busca de análise de IA
│
└── public/
    └── index.html         # Front-end completo (servido estaticamente)
```

---

## 5. Rotas da API

| Método | Rota | Descrição |
|--------|------|-----------|
| `POST` | `/api/casting` | Envia candidatura + fotos |
| `GET` | `/api/casting` | Lista candidaturas (`?status=pendente&page=1&limit=20`) |
| `GET` | `/api/casting/:protocolo` | Detalhe de uma candidatura |
| `PATCH` | `/api/casting/:protocolo/status` | Atualiza status (`aprovado`, `reprovado`, etc.) |
| `DELETE` | `/api/casting/:protocolo` | Remove candidatura + fotos do Storage |
| `POST` | `/api/analise/:protocolo` | Gera análise de IA e salva no Firestore |
| `GET` | `/api/analise/:protocolo` | Retorna análise salva |
| `GET` | `/api/health` | Health check |

### Exemplo: enviar candidatura via curl

```bash
curl -X POST http://localhost:3000/api/casting \
  -F "nome=Ana Silva" \
  -F "email=ana@email.com" \
  -F "telefone=+5511999990000" \
  -F "dataNascimento=2000-05-15" \
  -F "cidade=São Paulo, SP" \
  -F "genero=Feminino" \
  -F "altura=175" \
  -F "peso=60" \
  -F "experiencia=Editorial" \
  -F "experiencia=Comercial" \
  -F "fotos=@foto1.jpg" \
  -F "fotos=@foto2.jpg" \
  -F "fotos=@foto3.jpg"
```

---

## 6. Estrutura do documento no Firestore

```
candidaturas/{protocolo}
├── protocolo: "LL-382941"
├── status: "pendente" | "em_analise" | "aprovado" | "reprovado"
├── criadoEm: Timestamp
├── atualizadoEm: Timestamp
├── dados: { nome, email, telefone, dataNascimento, cidade, instagram }
├── medidas: { genero, altura, peso, busto, cintura, quadril, manequim, calcado, olhos, cabelo }
├── experiencia: ["Editorial", "Comercial"]
├── observacoes: "..."
├── book: [{ url, path, name, size }, ...]
└── analise: { avaliacao, destaques[], recomendacoes[], scores{}, notaGeral, geradoEm }
```

---

## 7. Deploy (sugestões)

| Plataforma | Como |
|------------|------|
| **Railway** | `railway up` — detecta Node automaticamente |
| **Render** | Conecte o repositório → Build: `npm install` · Start: `npm start` |
| **Fly.io** | `fly launch` → `fly deploy` |
| **VPS (Ubuntu)** | PM2: `pm2 start server.js --name lolla-casting` |

Configure as variáveis de ambiente na plataforma escolhida (nunca suba o `.env` para o git).

---

## 8. Segurança em Produção

- Adicione autenticação nas rotas do painel (`/api/casting` GET/PATCH/DELETE) usando Firebase Auth ou JWT
- Configure o CORS com o domínio exato em `ALLOWED_ORIGIN`
- Ajuste as **Firestore Security Rules** para bloquear leitura/escrita direta do cliente
- Habilite rate limiting com `express-rate-limit`
