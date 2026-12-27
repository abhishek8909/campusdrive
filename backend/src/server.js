require('dotenv').config();
const express = require('express');
const cors = require('cors');

const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const filesRoutes = require('./routes/files');
const tenantsRoutes = require('./routes/tenants');
const shareRoutes = require('./routes/share');

const app = express();

// Trust reverse proxy headers (Render / Vercel) so req.protocol is https
app.set('trust proxy', 1);

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true); // Allow Vercel preview deploys as well
    },
    credentials: true,
  })
);

app.use(express.json());

// Mandatory hackathon health endpoint
app.use('/', healthRoutes);

// Public expiring share links: GET /s/:token
app.use('/s', shareRoutes);

// Authenticated multi-tenant REST API
app.use('/api/auth', authRoutes);
app.use('/api/files', filesRoutes);
app.use('/api/tenants', tenantsRoutes);

// Root info route
app.get('/', (req, res) => {
  res.json({
    service: 'CampusDrive API',
    problem: 3,
    health: '/health',
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`[CampusDrive] Stateless API running on port ${PORT}`);
});
