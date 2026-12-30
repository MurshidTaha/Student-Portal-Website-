require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const connectDB = require('./config/database');
const authRoutes = require('./routes/auth');
const contactRoutes = require('./routes/contact');
const courseRoutes = require('./routes/courses');
const userRoutes = require('./routes/users');
const Avatar = require('./models/Avatar');

let databaseConnection;
function ensureHostedDatabase() {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    return Promise.reject(new Error('Database or authentication configuration missing'));
  }
  if (!databaseConnection) {
    databaseConnection = connectDB().catch(error => {
      databaseConnection = undefined;
      throw error;
    });
  }
  return databaseConnection;
}

function createApp() {
  const app = express();
  if (process.env.VERCEL) app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));
  app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  if (process.env.VERCEL) {
    app.get('/', (req, res) => res.redirect('/index.html'));
    app.use(['/api', '/uploads/avatars'], async (req, res, next) => {
      try { await ensureHostedDatabase(); next(); }
      catch { res.status(503).json({ success: false, message: 'Database temporarily unavailable' }); }
    });
  }
  app.get('/api/health', (req, res) => res.json({ success: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/contact', contactRoutes);
  app.use('/api/courses', courseRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/academic', require('./routes/academics'));
  app.use('/api/messages', require('./routes/messages'));
  app.get('/uploads/avatars/:filename', async (req, res, next) => {
    try {
      const image = await Avatar.findById(req.params.filename);
      if (!image) return next();
      res.type(image.contentType).send(image.data);
    } catch (error) { next(error); }
  });
  app.use('/uploads/avatars', express.static(path.join(__dirname, 'uploads/avatars'), { dotfiles: 'deny' }));
  app.use((err, req, res, next) => {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : err.status || 500;
    res.status(status).json({ success: false, message: status < 500 ? 'Invalid request' : 'Something went wrong' });
  });
  return app;
}

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Set JWT_SECRET to at least 32 random characters.');
  await connectDB();
  const port = process.env.PORT || 5000;
  createApp().listen(port, () => console.log(`Server running on port ${port}`));
}

if (require.main === module && !process.env.VERCEL) start().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = createApp();
module.exports.createApp = createApp;
