// server.js (Updated with User Management Routes)
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const expressLayouts = require('express-ejs-layouts');
const methodOverride = require('method-override');
require('dotenv').config();

const menuPermissionsMiddleware = require('./middleware/menuPermissions');
const { authenticateToken } = require('./middleware/auth');

const { sequelize } = require('./models');
const authRoutes = require('./routes/auth');
const roleRoutes = require('./routes/roles');
const userRoutes = require('./routes/users');

const app = express();

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(express.static('public'));

// Method override middleware for PUT/DELETE requests
app.use(methodOverride('_method'));

// Layout middleware
app.use(expressLayouts);
app.set('layout', 'layouts/app');
app.set('layout extractScripts', true);
app.set('layout extractStyles', true);

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Don't cache sensitive pages
  if (req.path.includes('/dashboard') || req.path.includes('/roles') || req.path.includes('/users')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  
  next();
});

// Request logging middleware (optional)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.originalUrl} - ${req.ip}`);
    next();
  });
}

// Apply authentication and menu permissions middleware for protected routes
app.use(['/dashboard', '/roles', '/users'], authenticateToken, menuPermissionsMiddleware);

// Routes
app.use('/', authRoutes);
app.use('/roles', roleRoutes);
app.use('/users', userRoutes);

// Add more protected routes here as you create them:
// app.use('/members', require('./routes/members'));
// app.use('/trainers', require('./routes/trainers'));
// app.use('/equipment', require('./routes/equipment'));
// app.use('/reports', require('./routes/reports'));
// app.use('/settings', require('./routes/settings'));

// Test route for JavaScript functionality (remove in production)


// 404 handler for protected routes
app.use((req, res, next) => {
  // Check if this is an API request
  if (req.path.startsWith('/api/') || req.xhr || req.headers.accept?.includes('application/json')) {
    return res.status(404).json({
      success: false,
      message: 'Endpoint not found'
    });
  }

  // Check if user is authenticated for proper 404 page
  const token = req.cookies.token;
  let user = null;
  
  if (token) {
    try {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default_secret');
      // For 404 pages, we'll just use basic user info without full DB lookup
      user = { id: decoded.userId, organizationId: decoded.organizationId };
    } catch (error) {
      // Invalid token, user will be null
    }
  }

  res.status(404).render('error', {
    layout: user ? 'layouts/app' : 'layouts/auth',
    title: 'Page Not Found',
    user: user,
    message: 'The page you are looking for does not exist.',
    statusCode: 404
  });
});

// Global error handling middleware
app.use((err, req, res, next) => {
  console.error('🚨 Unhandled error:', err);
  
  // Don't leak error details in production
  const isDevelopment = process.env.NODE_ENV !== 'production';
  const errorMessage = isDevelopment ? err.message : 'An internal server error occurred.';
  
  if (req.xhr || req.headers.accept?.includes('application/json')) {
    res.status(500).json({
      success: false,
      message: errorMessage,
      ...(isDevelopment && { stack: err.stack })
    });
  } else {
    res.status(500).render('error', {
      layout: req.user ? 'layouts/app' : 'layouts/auth',
      title: 'Server Error',
      message: errorMessage,
      statusCode: 500,
      user: req.user || null
    });
  }
});

// Graceful shutdown handling
process.on('SIGTERM', async () => {
  console.log('🛑 SIGTERM received, shutting down gracefully...');
  try {
    await sequelize.close();
    console.log('📦 Database connection closed.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
});

process.on('SIGINT', async () => {
  console.log('🛑 SIGINT received, shutting down gracefully...');
  try {
    await sequelize.close();
    console.log('📦 Database connection closed.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
});

// Database sync and server start
const startServer = async () => {
  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');
    
    // Sync database (be careful with this in production)
    const syncOptions = process.env.NODE_ENV === 'production' 
      ? { alter: false, force: false } 
      : { force: false };
      
    await sequelize.sync(syncOptions);
    console.log('✅ Database synchronized successfully.');
    
    // Start server
    const PORT = process.env.PORT || 3000;
    const server = app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📱 Application: http://localhost:${PORT}`);
      console.log(`🔐 Login: http://localhost:${PORT}/login`);
      console.log(`📝 Register: http://localhost:${PORT}/register`);
      console.log(`👥 Role Management: http://localhost:${PORT}/roles`);
      console.log(`👤 User Management: http://localhost:${PORT}/users`);
      console.log(`🎯 Dashboard: http://localhost:${PORT}/dashboard`);
      
      if (process.env.NODE_ENV !== 'production') {
        console.log(`🧪 Test JavaScript: http://localhost:${PORT}/test-js`);
      }
      
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🔑 Session Management: JWT Cookies`);
      console.log(`📸 File Uploads: Enabled for profile photos`);
    });

    // Handle server errors
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use. Please try a different port.`);
        process.exit(1);
      } else {
        console.error('❌ Server error:', error);
        process.exit(1);
      }
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    
    if (error.name === 'SequelizeConnectionError') {
      console.error('\n💡 Database connection failed. Please check:');
      console.error('   - MySQL server is running');
      console.error('   - Database credentials in .env file');
      console.error('   - Database exists and is accessible');
    }
    
    process.exit(1);
  }
};

startServer();