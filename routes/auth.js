// routes/auth.js (Updated with protection)
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { Organization, User, Role } = require('../models');
const { authenticateToken, redirectIfAuthenticated } = require('../middleware/auth');

const router = express.Router();

// Email transporter configuration
const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
};

// Generate strong password
const generateStrongPassword = () => {
  const length = 12;
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
  let password = "";
  
  password += "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[Math.floor(Math.random() * 26)];
  password += "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)];
  password += "0123456789"[Math.floor(Math.random() * 10)];
  password += "!@#$%^&*"[Math.floor(Math.random() * 8)];
  
  for (let i = 4; i < length; i++) {
    password += charset[Math.floor(Math.random() * charset.length)];
  }
  
  return password.split('').sort(() => Math.random() - 0.5).join('');
};

// Generate 6-digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Store OTP temporarily (in production, use Redis or database)
const otpStore = new Map();

// Send OTP email
const sendOTPEmail = async (email, otp, orgName) => {
  const transporter = createTransporter();
  
  const mailOptions = {
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Verify Your Gym Registration - OTP Code',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .otp-box { background: white; border: 2px dashed #667eea; padding: 20px; text-align: center; margin: 20px 0; border-radius: 10px; }
          .otp-code { font-size: 32px; font-weight: bold; color: #667eea; letter-spacing: 5px; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🏋️ Gym Management System</h1>
            <p>Registration Verification</p>
          </div>
          <div class="content">
            <h2>Welcome to Gym Management System!</h2>
            <p>Thank you for registering <strong>${orgName}</strong> with our gym management system.</p>
            <p>To complete your registration, please use the following OTP code:</p>
            
            <div class="otp-box">
              <div class="otp-code">${otp}</div>
              <p style="margin: 10px 0 0 0; color: #666;">This code expires in 10 minutes</p>
            </div>
            
            <p><strong>Important:</strong> Once verified, we'll create your administrator account and send the login credentials to this email address.</p>
            
            <p>If you didn't request this registration, please ignore this email.</p>
          </div>
          <div class="footer">
            <p>© 2024 Gym Management System. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `
  };
  
  await transporter.sendMail(mailOptions);
};

// Send welcome email with credentials
const sendWelcomeEmail = async (email, password, orgName, firstName, lastName) => {
  const transporter = createTransporter();
  
  const mailOptions = {
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Welcome to Gym Management System - Your Account Details',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .credentials-box { background: white; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
          .password { background: #f3f4f6; padding: 10px; border-radius: 5px; font-family: monospace; font-size: 16px; font-weight: bold; }
          .login-button { display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
          .warning { background: #fef3cd; border: 1px solid #fbbf24; padding: 15px; border-radius: 5px; margin: 15px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎉 Welcome to Gym Management!</h1>
            <p>Your account has been created successfully</p>
          </div>
          <div class="content">
            <h2>Hello ${firstName} ${lastName}!</h2>
            <p>Congratulations! Your gym "<strong>${orgName}</strong>" has been successfully registered with our system.</p>
            
            <div class="credentials-box">
              <h3>Your Login Credentials:</h3>
              <p><strong>Email:</strong> ${email}</p>
              <p><strong>Password:</strong></p>
              <div class="password">${password}</div>
            </div>
            
            <div class="warning">
              <strong>⚠️ Important Security Notice:</strong>
              <ul>
                <li>Please change your password after first login</li>
                <li>Store these credentials securely</li>
                <li>Never share your password with anyone</li>
              </ul>
            </div>
            
            <p>You can now access your gym management dashboard:</p>
            <a href="${process.env.BASE_URL || 'http://localhost:3000'}/login" class="login-button">
              Login to Dashboard
            </a>
            
            <h3>What's Next?</h3>
            <ul>
              <li>Complete your organization profile</li>
              <li>Add your gym members</li>
              <li>Set up trainers and classes</li>
              <li>Configure membership plans</li>
            </ul>
            
            <p>If you have any questions, feel free to contact our support team.</p>
          </div>
          <div class="footer">
            <p>© 2024 Gym Management System. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `
  };
  
  await transporter.sendMail(mailOptions);
};

// PROTECTED ROUTES (Redirect to dashboard if already logged in)

// Home route - redirect to dashboard if logged in, otherwise to login
router.get('/', redirectIfAuthenticated, (req, res) => {
  res.redirect('/login');
});

// Show login page (redirect to dashboard if already logged in)
router.get('/login', redirectIfAuthenticated, (req, res) => {
  res.render('login', { 
    layout: 'layouts/auth',
    title: 'Login - Gym Management',
    error: null 
  });
});

// Show registration page (redirect to dashboard if already logged in)
router.get('/register', redirectIfAuthenticated, (req, res) => {
  res.render('register', { 
    layout: 'layouts/auth',
    title: 'Register Organization - Gym Management',
    bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
    error: null, 
    success: null,
    showOTPForm: false,
    registrationData: null
  });
});

// Show OTP verification page (redirect to dashboard if already logged in)
router.get('/verify-otp', redirectIfAuthenticated, (req, res) => {
  const email = req.query.email;
  if (!email || !otpStore.has(email)) {
    return res.redirect('/register');
  }
  
  res.render('verify-otp', { 
    layout: 'layouts/auth',
    title: 'Verify Email - Gym Management',
    bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
    error: null,
    email: email
  });
});

// AUTHENTICATION HANDLERS

// Handle organization registration (Step 1: Send OTP)
router.post('/register', redirectIfAuthenticated, async (req, res) => {
  try {
    const { orgName, orgEmail, orgPhone, orgAddress, orgWebsite } = req.body;

    // Check if organization email already exists
    const existingOrg = await Organization.findOne({ where: { email: orgEmail } });
    if (existingOrg) {
      return res.render('register', { 
        layout: 'layouts/auth',
        title: 'Register Organization - Gym Management',
        bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
        error: 'Organization email already exists', 
        success: null,
        showOTPForm: false,
        registrationData: null
      });
    }

    // Generate OTP
    const otp = generateOTP();
    const otpExpiry = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Store OTP and registration data temporarily
    otpStore.set(orgEmail, {
      otp,
      expiry: otpExpiry,
      registrationData: { orgName, orgEmail, orgPhone, orgAddress, orgWebsite }
    });

    // Send OTP email
    await sendOTPEmail(orgEmail, otp, orgName);

    // Redirect to OTP verification page
    res.redirect(`/verify-otp?email=${encodeURIComponent(orgEmail)}`);

  } catch (error) {
    console.error('Registration error:', error);
    res.render('register', { 
      layout: 'layouts/auth',
      title: 'Register Organization - Gym Management',
      bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
      error: 'Registration failed. Please try again.', 
      success: null,
      showOTPForm: false,
      registrationData: null
    });
  }
});

// Handle OTP verification (Step 2: Complete Registration)
router.post('/verify-otp', redirectIfAuthenticated, async (req, res) => {
  try {
    const { email, otp } = req.body;

    // Check if OTP exists and is valid
    const otpData = otpStore.get(email);
    if (!otpData) {
      return res.render('verify-otp', { 
        layout: 'layouts/auth',
        title: 'Verify Email - Gym Management',
        bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
        error: 'OTP expired or invalid. Please register again.',
        email: email
      });
    }

    // Check if OTP is expired
    if (Date.now() > otpData.expiry) {
      otpStore.delete(email);
      return res.render('verify-otp', { 
        layout: 'layouts/auth',
        title: 'Verify Email - Gym Management',
        bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
        error: 'OTP has expired. Please register again.',
        email: email
      });
    }

    // Check if OTP matches
    if (otpData.otp !== otp) {
      return res.render('verify-otp', { 
        layout: 'layouts/auth',
        title: 'Verify Email - Gym Management',
        bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
        error: 'Invalid OTP. Please try again.',
        email: email
      });
    }

    // OTP is valid, proceed with registration
    const { registrationData } = otpData;
    const { orgName, orgEmail, orgPhone, orgAddress, orgWebsite } = registrationData;

    // Generate admin credentials
    const adminPassword = generateStrongPassword();
    const hashedPassword = await bcrypt.hash(adminPassword, 12);

    // Create organization
    const organization = await Organization.create({
      name: orgName,
      email: orgEmail,
      phone: orgPhone,
      address: orgAddress,
      website: orgWebsite
    });

    // Create admin role for the organization
    const adminRole = await Role.create({
      name: 'admin',
      displayName: 'Administrator',
      description: 'Organization administrator with full access',
      organizationId: organization.id
    });

    // Create admin user with organization email
    const adminUser = await User.create({
      firstName: 'Admin',
      lastName: 'User',
      email: orgEmail,
      password: hashedPassword,
      organizationId: organization.id,
      roleId: adminRole.id
    });

    // Send welcome email with credentials
    await sendWelcomeEmail(orgEmail, adminPassword, orgName, 'Admin', 'User');

    // Clean up OTP
    otpStore.delete(email);

    // Redirect to success page
    res.render('registration-success', { 
      layout: 'layouts/auth',
      title: 'Registration Successful - Gym Management',
      bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
      orgName: orgName,
      email: orgEmail
    });

  } catch (error) {
    console.error('OTP verification error:', error);
    res.render('verify-otp', { 
      layout: 'layouts/auth',
      title: 'Verify Email - Gym Management',
      bodyClass: 'bg-gradient-to-br from-green-900 via-blue-900 to-purple-900 min-h-screen py-12 px-4',
      error: 'Verification failed. Please try again.',
      email: req.body.email
    });
  }
});

// Handle user login
router.post('/login', redirectIfAuthenticated, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user with organization and role
    const user = await User.findOne({
      where: { email, isActive: true },
      include: [
        { model: Organization, as: 'organization' },
        { model: Role, as: 'role' }
      ]
    });

    if (!user) {
      return res.render('login', { 
        layout: 'layouts/auth',
        title: 'Login - Gym Management',
        error: 'Invalid email or password' 
      });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.render('login', { 
        layout: 'layouts/auth',
        title: 'Login - Gym Management',
        error: 'Invalid email or password' 
      });
    }

    // Check if organization is active
    if (!user.organization.isActive) {
      return res.render('login', { 
        layout: 'layouts/auth',
        title: 'Login - Gym Management',
        error: 'Your organization account has been suspended. Please contact support.' 
      });
    }

    // Update last login
    await user.update({ lastLogin: new Date() });

    // Create JWT token
    const token = jwt.sign(
      { 
        userId: user.id, 
        organizationId: user.organizationId,
        roleId: user.roleId 
      },
      process.env.JWT_SECRET || 'default_secret',
      { expiresIn: '24h' }
    );

    // Set cookie and redirect
    res.cookie('token', token, { 
      httpOnly: true, 
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });
    
    // Redirect to intended page or dashboard
    const redirectTo = req.cookies.redirectTo || '/dashboard';
    
    // Clear the redirect cookie
    res.clearCookie('redirectTo');
    
    res.redirect(redirectTo);

  } catch (error) {
    console.error('Login error:', error);
    res.render('login', { 
      layout: 'layouts/auth',
      title: 'Login - Gym Management',
      error: 'Login failed. Please try again.' 
    });
  }
});

// PROTECTED ROUTES (Require authentication)

// Dashboard route
router.get('/dashboard', authenticateToken, async (req, res) => {
  try {
    res.render('dashboard', { 
      layout: 'layouts/app',
      title: `Dashboard - ${req.user.organization.name}`,
      user: req.user 
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).render('error', {
      layout: 'layouts/app',
      title: 'Error',
      user: req.user,
      message: 'Failed to load dashboard',
      statusCode: 500
    });
  }
});

// Logout route
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.clearCookie('redirectTo');
  res.redirect('/login');
});

// Logout GET route (for convenience)
router.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.clearCookie('redirectTo');
  res.redirect('/login');
});

module.exports = router;