require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const { sequelize, testConnection } = require('./config/database');
const logger = require('./config/logger');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const bookingReminderService = require('./services/bookingReminderService');
const { migrateLegacySchema } = require('./utils/legacySchemaMigration');

const authRoutes = require('./routes/auth');
const propertyRoutes = require('./routes/properties');
const hallRoutes = require('./routes/halls');
const bookingRoutes = require('./routes/bookings');
const calendarRoutes = require('./routes/calendar');
const paymentRoutes = require('./routes/payments');
const documentRoutes = require('./routes/documents');
const uploadRoutes = require('./routes/uploads');
const dashboardRoutes = require('./routes/dashboard');
const notificationRoutes = require('./routes/notifications');
const searchRoutes = require('./routes/search');
const auditLogRoutes = require('./routes/auditLogs');
const reportRoutes = require('./routes/reports');
const staffRoutes = require('./routes/staff');
const settingsRoutes = require('./routes/settings');

const app = express();
const server = http.createServer(app);

const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:3000', 'http://localhost:3001'];

const io = new Server(server, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  }
});

app.use(helmet());
app.use(cors({
  origin: corsOrigins,
  credentials: true
}));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const globalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests' }
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { success: false, message: 'Too many login attempts. Please try again later.' }
});

const paymentLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many payment requests' }
});

const uploadLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many upload requests' }
});

app.use('/api', globalLimiter);
app.use('/api/auth/login', loginLimiter);
app.use('/api/payments', paymentLimiter);
app.use('/api/uploads', uploadLimiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const socketEmitter = require('./services/socketEmitter');
socketEmitter.init(io);

const EventSubscriber = require('./services/eventSubscriber');
EventSubscriber.registerAll();

app.use((req, res, next) => {
  req.io = io;
  req.socketEmitter = socketEmitter;
  next();
});

const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('./config/jwt');

io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) {
    return next(new Error('Authentication required'));
  }
  try {
    const decoded = jwt.verify(token, jwtConfig.secret);
    socket.userId = decoded.id;
    socket.userRole = decoded.role;
    next();
  } catch (err) {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const userId = socket.userId;
  socket.join(`user_${userId}`);

  socket.on('join-hall', (hallId) => {
    socket.join(`hall_${hallId}`);
  });

  socket.on('leave-hall', (hallId) => {
    socket.leave(`hall_${hallId}`);
  });

  socket.on('disconnect', () => {
    socket.rooms.forEach(room => {
      if (room !== socket.id) {
        socket.leave(room);
      }
    });
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/halls', hallRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/services', require('./routes/services'));

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 3001;

const startServer = async () => {
  try {
    await testConnection();
    await migrateLegacySchema(sequelize);

    server.listen(PORT, () => {
      bookingReminderService.start();
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = { app, server, io };
