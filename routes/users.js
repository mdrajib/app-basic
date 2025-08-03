const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { User, Role, Organization } = require('../models');
const { Op } = require('sequelize'); // Add this import
const { 
  authenticateToken, 
  requireMenuPermission, 
  requireAdmin,
  enforceOrganizationIsolation,
  logProtectedAction,
  apiRateLimit
} = require('../middleware/auth');

const router = express.Router();

// Apply authentication and organization isolation to all routes
router.use(authenticateToken);
router.use(enforceOrganizationIsolation);

// Configure multer for photo uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../public/uploads/profiles');
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // Generate unique filename: userId_timestamp.extension
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const extension = path.extname(file.originalname);
    cb(null, `user_${uniqueSuffix}${extension}`);
  }
});

const fileFilter = (req, file, cb) => {
  // Check if file is an image
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed!'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  }
});
 
// Email configuration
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

// Send welcome email with credentials
const sendWelcomeEmail = async (email, password, firstName, lastName, orgName, roleName) => {
  const transporter = createTransporter();
  
  const mailOptions = {
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: `Welcome to ${orgName} - Your Account Details`,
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
            <h1>🎉 Welcome to ${orgName}!</h1>
            <p>Your user account has been created</p>
          </div>
          <div class="content">
            <h2>Hello ${firstName} ${lastName}!</h2>
            <p>Your user account has been successfully created for <strong>${orgName}</strong>.</p>
            
            <div class="credentials-box">
              <h3>Your Login Credentials:</h3>
              <p><strong>Email:</strong> ${email}</p>
              <p><strong>Password:</strong></p>
              <div class="password">${password}</div>
              <p><strong>Role:</strong> ${roleName}</p>
            </div>
            
            <div class="warning">
              <strong>⚠️ Important Security Notice:</strong>
              <ul>
                <li>Please change your password after first login</li>
                <li>Store these credentials securely</li>
                <li>Never share your password with anyone</li>
              </ul>
            </div>
            
            <p>You can now access the system:</p>
            <a href="${process.env.BASE_URL || 'http://localhost:3000'}/login" class="login-button">
              Login to System
            </a>
            
            <p>If you have any questions, feel free to contact your system administrator.</p>
          </div>
          <div class="footer">
            <p>© 2024 ${orgName}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `
  };
  
  await transporter.sendMail(mailOptions);
};

// GET /users - List all users
router.get('/', 
  requireMenuPermission('users-list', 'canView'),
  logProtectedAction('View Users List'),
  async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = 10;
      const offset = (page - 1) * limit;
      const search = req.query.search || '';
      const roleFilter = req.query.role || '';
      const statusFilter = req.query.status || '';

      // Build where conditions
      const whereConditions = { 
        organizationId: req.user.organizationId 
      };

      if (search) {
        whereConditions[Op.or] = [
          { firstName: { [Op.like]: `%${search}%` } },
          { lastName: { [Op.like]: `%${search}%` } },
          { email: { [Op.like]: `%${search}%` } }
        ];
      }

      if (roleFilter) {
        whereConditions.roleId = roleFilter;
      }

      if (statusFilter) {
        whereConditions.isActive = statusFilter === 'active';
      }

      const { count, rows: users } = await User.findAndCountAll({
        where: whereConditions,
        include: [
          { 
            model: Role, 
            as: 'role',
            attributes: ['id', 'name', 'displayName']
          }
        ],
        order: [['createdAt', 'DESC']],
        limit,
        offset
      });

      // Get all roles for filter dropdown
      const roles = await Role.findAll({
        where: { 
          organizationId: req.user.organizationId,
          isActive: true 
        },
        attributes: ['id', 'name', 'displayName'],
        order: [['displayName', 'ASC']]
      });

      const totalPages = Math.ceil(count / limit);

      res.render('users/index', {
        layout: 'layouts/app',
        title: 'User Management',
        user: req.user,
        users,
        roles,
        currentPage: page,
        totalPages,
        totalUsers: count,
        search,
        roleFilter,
        statusFilter,
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (error) {
      console.error('Error fetching users:', error);
      res.status(500).render('error', {
        layout: 'layouts/app',
        title: 'Error',
        user: req.user,
        message: 'Failed to load users',
        statusCode: 500
      });
    }
  }
);

// GET /users/new - Show create user form
router.get('/new',
  requireMenuPermission('users-list', 'canCreate'),
  logProtectedAction('View Create User Form'),
  async (req, res) => {
    try {
      // Get all active roles
      const roles = await Role.findAll({
        where: { 
          organizationId: req.user.organizationId,
          isActive: true 
        },
        order: [['displayName', 'ASC']]
      });

      res.render('users/new', {
        layout: 'layouts/app',
        title: 'Add New User',
        user: req.user,
        roles,
        error: null,
        formData: {}
      });
    } catch (error) {
      console.error('Error loading new user form:', error);
      res.status(500).render('error', {
        layout: 'layouts/app',
        title: 'Error',
        user: req.user,
        message: 'Failed to load user form',
        statusCode: 500
      });
    }
  }
);

// POST /users - Create new user
router.post('/',
  requireMenuPermission('users-list', 'canCreate'),
  apiRateLimit(15 * 60 * 1000, 10), // 10 user creations per 15 minutes
  logProtectedAction('Create New User'),
  upload.single('profilePhoto'),
  async (req, res) => {
    const transaction = await User.sequelize.transaction();
    
    try {
      const { firstName, lastName, email, phone, roleId, isActive } = req.body;

      // Get roles for rendering in case of error
      const roles = await Role.findAll({
        where: { 
          organizationId: req.user.organizationId,
          isActive: true 
        },
        order: [['displayName', 'ASC']]
      });

      // Validate required fields
      if (!firstName || !lastName || !email || !roleId) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        
        await transaction.rollback();
        return res.render('users/new', {
          layout: 'layouts/app',
          title: 'Add New User',
          user: req.user,
          roles,
          error: 'First name, last name, email, and role are required',
          formData: req.body
        });
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        
        await transaction.rollback();
        return res.render('users/new', {
          layout: 'layouts/app',
          title: 'Add New User',
          user: req.user,
          roles,
          error: 'Please enter a valid email address',
          formData: req.body
        });
      }

      // Check if email already exists
      const existingUser = await User.findOne({
        where: { email: email.toLowerCase() }
      });

      if (existingUser) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        
        await transaction.rollback();
        return res.render('users/new', {
          layout: 'layouts/app',
          title: 'Add New User',
          user: req.user,
          roles,
          error: 'Email address already exists',
          formData: req.body
        });
      }

      // Verify role belongs to organization
      const role = await Role.findOne({
        where: {
          id: roleId,
          organizationId: req.user.organizationId,
          isActive: true
        }
      });

      if (!role) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        
        await transaction.rollback();
        return res.render('users/new', {
          layout: 'layouts/app',
          title: 'Add New User',
          user: req.user,
          roles,
          error: 'Invalid role selected',
          formData: req.body
        });
      }

      // Generate password
      const password = generateStrongPassword();
      const hashedPassword = await bcrypt.hash(password, 12);

      // Create user
      const newUser = await User.create({
        firstName,
        lastName,
        email: email.toLowerCase(),
        password: hashedPassword,
        phone,
        organizationId: req.user.organizationId,
        roleId,
        isActive: isActive === 'on' || isActive === true || isActive === 'true',
        profilePhoto: req.file ? `/uploads/profiles/${req.file.filename}` : null
      }, { transaction });

      await transaction.commit();

      // Send welcome email
      try {
        await sendWelcomeEmail(
          email, 
          password, 
          firstName, 
          lastName, 
          req.user.organization.name,
          role.displayName
        );
      } catch (emailError) {
        console.error('Failed to send welcome email:', emailError);
        // Don't fail the user creation if email fails
      }

      res.redirect(`/users?success=${encodeURIComponent('User created successfully. Login credentials have been sent via email.')}`);
      
    } catch (error) {
      await transaction.rollback();
      
      // Clean up uploaded file on error
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      
      console.error('Error creating user:', error);
      
      const roles = await Role.findAll({
        where: { 
          organizationId: req.user.organizationId,
          isActive: true 
        },
        order: [['displayName', 'ASC']]
      }).catch(() => []);

      res.render('users/new', {
        layout: 'layouts/app',
        title: 'Add New User',
        user: req.user,
        roles,
        error: 'Failed to create user. Please try again.',
        formData: req.body
      });
    }
  }
);

// GET /users/:id - View user details
router.get('/:id',
  requireMenuPermission('users-list', 'canView'),
  logProtectedAction('View User Details'),
  async (req, res) => {
    try {
      const userId = req.params.id;
      
      const viewUser = await User.findOne({
        where: {
          id: userId,
          organizationId: req.user.organizationId
        },
        include: [
          {
            model: Role,
            as: 'role',
            attributes: ['id', 'name', 'displayName', 'description']
          },
          {
            model: Organization,
            as: 'organization',
            attributes: ['id', 'name']
          }
        ]
      });

      if (!viewUser) {
        return res.status(404).render('error', {
          layout: 'layouts/app',
          title: 'User Not Found',
          user: req.user,
          message: 'User not found',
          statusCode: 404
        });
      }

      res.render('users/view', {
        layout: 'layouts/app',
        title: `User: ${viewUser.firstName} ${viewUser.lastName}`,
        user: req.user,
        viewUser
      });
    } catch (error) {
      console.error('Error fetching user:', error);
      res.status(500).render('error', {
        layout: 'layouts/app',
        title: 'Error',
        user: req.user,
        message: 'Failed to load user details',
        statusCode: 500
      });
    }
  }
);

// GET /users/:id/edit - Show edit user form
router.get('/:id/edit',
  requireMenuPermission('users-list', 'canEdit'),
  logProtectedAction('View Edit User Form'),
  async (req, res) => {
    try {
      const userId = req.params.id;
      
      const editUser = await User.findOne({
        where: {
          id: userId,
          organizationId: req.user.organizationId
        },
        include: [
          {
            model: Role,
            as: 'role',
            attributes: ['id', 'name', 'displayName']
          }
        ]
      });

      if (!editUser) {
        return res.status(404).render('error', {
          layout: 'layouts/app',
          title: 'User Not Found',
          user: req.user,
          message: 'User not found',
          statusCode: 404
        });
      }

      // Get all active roles
      const roles = await Role.findAll({
        where: { 
          organizationId: req.user.organizationId,
          isActive: true 
        },
        order: [['displayName', 'ASC']]
      });

      res.render('users/edit', {
        layout: 'layouts/app',
        title: `Edit User: ${editUser.firstName} ${editUser.lastName}`,
        user: req.user,
        editUser,
        roles,
        error: null
      });
    } catch (error) {
      console.error('Error fetching user for edit:', error);
      res.status(500).render('error', {
        layout: 'layouts/app',
        title: 'Error',
        user: req.user,
        message: 'Failed to load user for editing',
        statusCode: 500
      });
    }
  }
);

// PUT /users/:id - Update user
router.put('/:id',
  requireMenuPermission('users-list', 'canEdit'),
  logProtectedAction('Update User'),
  upload.single('profilePhoto'),
  async (req, res) => {
    const transaction = await User.sequelize.transaction();
    
    try {
      const userId = req.params.id;
      const { firstName, lastName, email, phone, roleId, isActive } = req.body;

      const editUser = await User.findOne({
        where: {
          id: userId,
          organizationId: req.user.organizationId
        }
      });

      if (!editUser) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        await transaction.rollback();
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      // Validate required fields
      if (!firstName || !lastName || !email || !roleId) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        await transaction.rollback();
        return res.status(400).json({ 
          success: false, 
          message: 'First name, last name, email, and role are required' 
        });
      }

      // Check if email already exists (excluding current user)
      const existingUser = await User.findOne({
        where: { 
          email: email.toLowerCase(),
          id: { [Op.ne]: userId }
        }
      });

      if (existingUser) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        await transaction.rollback();
        return res.status(400).json({ 
          success: false, 
          message: 'Email address already exists' 
        });
      }

      // Verify role belongs to organization
      const role = await Role.findOne({
        where: {
          id: roleId,
          organizationId: req.user.organizationId,
          isActive: true
        }
      });

      if (!role) {
        if (req.file) {
          await fs.unlink(req.file.path).catch(() => {});
        }
        await transaction.rollback();
        return res.status(400).json({ 
          success: false, 
          message: 'Invalid role selected' 
        });
      }

      // Handle photo upload
      let profilePhoto = editUser.profilePhoto;
      if (req.file) {
        // Delete old photo if it exists
        if (editUser.profilePhoto) {
          const oldPhotoPath = path.join(__dirname, '../public', editUser.profilePhoto);
          await fs.unlink(oldPhotoPath).catch(() => {});
        }
        profilePhoto = `/uploads/profiles/${req.file.filename}`;
      }

      // Update user
      await editUser.update({
        firstName,
        lastName,
        email: email.toLowerCase(),
        phone,
        roleId,
        isActive: isActive === 'on' || isActive === true || isActive === 'true',
        profilePhoto
      }, { transaction });

      await transaction.commit();
      res.json({ success: true, message: 'User updated successfully' });
      
    } catch (error) {
      await transaction.rollback();
      
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      
      console.error('Error updating user:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to update user' 
      });
    }
  }
);

// DELETE /users/:id - Delete user
router.delete('/:id',
  requireMenuPermission('users-list', 'canDelete'),
  logProtectedAction('Delete User'),
  async (req, res) => {
    try {
      const userId = req.params.id;

      const userToDelete = await User.findOne({
        where: {
          id: userId,
          organizationId: req.user.organizationId
        }
      });

      if (!userToDelete) {
        return res.status(404).json({ 
          success: false, 
          message: 'User not found' 
        });
      }

      // Prevent deleting yourself
      if (userToDelete.id === req.user.id) {
        return res.status(400).json({ 
          success: false, 
          message: 'You cannot delete your own account' 
        });
      }

      // Delete profile photo if it exists
      if (userToDelete.profilePhoto) {
        const photoPath = path.join(__dirname, '../public', userToDelete.profilePhoto);
        await fs.unlink(photoPath).catch(() => {});
      }

      // Delete user
      await userToDelete.destroy();

      res.json({ 
        success: true, 
        message: 'User deleted successfully' 
      });
    } catch (error) {
      console.error('Error deleting user:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to delete user' 
      });
    }
  }
);

// POST /users/:id/reset-password - Reset user password
router.post('/:id/reset-password',
  requireMenuPermission('users-list', 'canEdit'),
  logProtectedAction('Reset User Password'),
  async (req, res) => {
    try {
      const userId = req.params.id;

      const userToReset = await User.findOne({
        where: {
          id: userId,
          organizationId: req.user.organizationId
        },
        include: [
          {
            model: Role,
            as: 'role',
            attributes: ['displayName']
          }
        ]
      });

      if (!userToReset) {
        return res.status(404).json({ 
          success: false, 
          message: 'User not found' 
        });
      }

      // Generate new password
      const newPassword = generateStrongPassword();
      const hashedPassword = await bcrypt.hash(newPassword, 12);

      // Update password
      await userToReset.update({ password: hashedPassword });

      // Send email with new password
      try {
        await sendWelcomeEmail(
          userToReset.email,
          newPassword,
          userToReset.firstName,
          userToReset.lastName,
          req.user.organization.name,
          userToReset.role.displayName
        );

        res.json({ 
          success: true, 
          message: 'Password reset successfully. New credentials have been sent via email.' 
        });
      } catch (emailError) {
        console.error('Failed to send password reset email:', emailError);
        res.json({ 
          success: true, 
          message: 'Password reset successfully, but failed to send email. Please provide the new password manually.' 
        });
      }
      
    } catch (error) {
      console.error('Error resetting password:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to reset password' 
      });
    }
  }
);

module.exports = router;