// src/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const passport = require('../config/auth');
const prisma = require('../config/database');
const { ensureNotAuthenticated } = require('../middleware/auth');

const router = express.Router();

// Login page
router.get('/login', ensureNotAuthenticated, (req, res) => {
  res.render('auth/login', { title: 'Login' });
});

// Login processing
router.post('/login', ensureNotAuthenticated, (req, res, next) => {
  passport.authenticate('local', (err, user, info) => {
    if (err) {
      return next(err);
    }
    if (!user) {
      return res.render('auth/login', { 
        title: 'Login', 
        error: info.message,
        email: req.body.email 
      });
    }
    req.logIn(user, (err) => {
      if (err) {
        return next(err);
      }
      return res.redirect('/');
    });
  })(req, res, next);
});

// Register page
router.get('/register', ensureNotAuthenticated, (req, res) => {
  res.render('auth/register', { title: 'Register' });
});

// Register processing
router.post('/register', ensureNotAuthenticated, async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body;

    // Validation
    if (password !== confirmPassword) {
      return res.render('auth/register', {
        title: 'Register',
        error: 'Passwords do not match',
        name,
        email
      });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return res.render('auth/register', {
        title: 'Register',
        error: 'User with this email already exists',
        name,
        email
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword
      }
    });

    // Auto-login after registration
    req.logIn(user, (err) => {
      if (err) {
        return res.redirect('/login');
      }
      return res.redirect('/');
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.render('auth/register', {
      title: 'Register',
      error: 'An error occurred during registration',
      name: req.body.name,
      email: req.body.email
    });
  }
});

// Logout
router.post('/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return next(err);
    }
    res.redirect('/login');
  });
});

module.exports = router;