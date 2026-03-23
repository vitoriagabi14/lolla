// middleware/upload.js
const multer = require('multer');

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_MB  = 8;

const storage = multer.memoryStorage(); // mantém os arquivos em memória antes de enviar ao Storage

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Formato inválido: ${file.mimetype}. Use JPG, PNG ou WEBP.`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_SIZE_MB * 1024 * 1024, // bytes
    files: 10,
  },
});

module.exports = upload;
