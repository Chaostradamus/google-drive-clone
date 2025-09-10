// app.js
const express = require('express');
const prisma = require('./src/config/database');
const passport = require('./src/config/auth'); // This should import the configured passport
const sessionMiddleware = require('./src/config/session');
const authRoutes = require('./src/routes/auth');
const fileRoutes = require('./src/routes/files');
const folderRoutes = require('./src/routes/folders');
const { ensureAuthenticated } = require('./src/middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Session middleware
app.use(sessionMiddleware);

// Passport middleware - THIS IS THE FIXED PART
app.use(passport.initialize());
app.use(passport.session());

// View engine setup
app.set('view engine', 'ejs');
app.set('views', './src/views');

// Make user data available to all views
app.use((req, res, next) => {
  res.locals.user = req.user;
  res.locals.isAuthenticated = req.isAuthenticated();
  next();
});

// Routes
app.use('/auth', authRoutes);
app.use('/files', fileRoutes);
app.use('/folders', folderRoutes);

// Protected home page
app.get('/', ensureAuthenticated, (req, res) => {
  res.redirect('/files');
});

// Test database connection
app.get('/test-db', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.send('Database connection successful!');
  } catch (error) {
    res.status(500).send('Database connection failed: ' + error.message);
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});