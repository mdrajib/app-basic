// middleware/auth.js
const jwt = require('jsonwebtoken');
const { User, Organization, Role, Menu, RoleMenu } = require('../models');

// Main authentication middleware
const authenticateToken = async (req, res, next) => {
  try {
    const token = req.cookies.token;
    
    if (!token) {
      // Store the intended URL in a cookie for redirect after login
      if (req.method === 'GET' && !req.xhr && !req.path.startsWith('/api/')) {
        res.cookie('redirectTo', req.originalUrl, { 
          httpOnly: true, 
          maxAge: 10 * 60 * 1000, // 10 minutes
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        });
      }
      return res.redirect('/login');
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default_secret');
    
    // Get user with complete information
    const user = await User.findByPk(decoded.userId, {
      include: [
        { 
          model: Organization, 
          as: 'organization',
          attributes: ['id', 'name', 'email', 'phone', 'address', 'website', 'isActive']
        },
        { 
          model: Role, 
          as: 'role',
          attributes: ['id', 'name', 'displayName', 'description', 'isActive'],
          include: [
            {
              model: Menu,
              as: 'menus',
              through: {
                attributes: ['canView', 'canCreate', 'canEdit', 'canDelete']
              },
              attributes: ['id', 'name', 'displayName', 'url', 'icon', 'parentId']
            }
          ]
        }
      ]
    });

    if (!user || !user.isActive) {
      res.clearCookie('token');
      return res.redirect('/login');
    }

    if (!user.organization || !user.organization.isActive) {
      res.clearCookie('token');
      return res.render('error', {
        layout: 'layouts/auth',
        title: 'Account Suspended',
        message: 'Your organization account has been suspended. Please contact support.',
        statusCode: 403
      });
    }

    // Attach user to request
    req.user = user;
    
    // Create permissions map for easy access
    req.userPermissions = createPermissionsMap(user.role.menus);
    
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.clearCookie('token');
    return res.redirect('/login');
  }
};

// Helper function to create permissions map
const createPermissionsMap = (menus) => {
  const permissions = {};
  
  if (menus && menus.length > 0) {
    menus.forEach(menu => {
      permissions[menu.name] = {
        canView: menu.RoleMenu.canView,
        canCreate: menu.RoleMenu.canCreate,
        canEdit: menu.RoleMenu.canEdit,
        canDelete: menu.RoleMenu.canDelete
      };
    });
  }
  
  return permissions;
};

// Menu permission middleware factory
const requireMenuPermission = (menuName, permission = 'canView') => {
  return (req, res, next) => {
    // Check if user is admin (admin has all permissions)
    if (req.user.role.name === 'admin') {
      return next();
    }

    // Check specific permission
    const hasPermission = req.userPermissions[menuName] && 
                         req.userPermissions[menuName][permission];

    if (!hasPermission) {
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to perform this action.'
        });
      }

      return res.status(403).render('error', {
        layout: 'layouts/app',
        title: 'Access Denied',
        user: req.user,
        message: `You do not have ${permission.replace('can', '').toLowerCase()} permission for ${menuName}.`,
        statusCode: 403
      });
    }

    next();
  };
};

// Role-based access control
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role.name)) {
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(403).json({
          success: false,
          message: 'Insufficient role permissions.'
        });
      }

      return res.status(403).render('error', {
        layout: 'layouts/app',
        title: 'Access Denied',
        user: req.user,
        message: 'Your role does not have access to this resource.',
        statusCode: 403
      });
    }
    next();
  };
};

// Admin only middleware
const requireAdmin = (req, res, next) => {
  if (req.user.role.name !== 'admin') {
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(403).json({
        success: false,
        message: 'Admin access required.'
      });
    }

    return res.status(403).render('error', {
      layout: 'layouts/app',
      title: 'Admin Access Required',
      user: req.user,
      message: 'This action requires administrator privileges.',
      statusCode: 403
    });
  }
  next();
};

// Prevent authenticated users from accessing auth pages
const redirectIfAuthenticated = async (req, res, next) => {
  try {
    const token = req.cookies.token;
    
    if (token) {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default_secret');
      const user = await User.findByPk(decoded.userId, {
        include: [
          { model: Organization, as: 'organization' },
          { model: Role, as: 'role' }
        ]
      });

      if (user && user.isActive && user.organization.isActive) {
        // User is authenticated, get redirect URL from cookie and redirect to dashboard
        const redirectTo = req.cookies.redirectTo || '/dashboard';
        
        // Clear the redirect cookie
        res.clearCookie('redirectTo');
        
        return res.redirect(redirectTo);
      }
    }
  } catch (error) {
    // Token is invalid, clear it and continue
    res.clearCookie('token');
  }
  
  next();
};

// Organization isolation middleware (ensures users only access their org data)
const enforceOrganizationIsolation = (req, res, next) => {
  // Add organization filter to query parameters
  req.organizationFilter = { organizationId: req.user.organizationId };
  next();
};

// API rate limiting middleware (optional)
const apiRateLimit = (windowMs = 15 * 60 * 1000, max = 100) => {
  const requests = new Map();
  
  return (req, res, next) => {
    const key = `${req.ip}_${req.user?.id || 'anonymous'}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    // Clean old entries
    if (requests.has(key)) {
      const userRequests = requests.get(key).filter(time => time > windowStart);
      requests.set(key, userRequests);
    } else {
      requests.set(key, []);
    }
    
    const userRequests = requests.get(key);
    
    if (userRequests.length >= max) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please try again later.'
      });
    }
    
    userRequests.push(now);
    next();
  };
};

// Logging middleware for protected actions
const logProtectedAction = (action) => {
  return (req, res, next) => {
    console.log(`🔒 Protected Action: ${action} by ${req.user.email} (${req.user.role.name}) at ${new Date().toISOString()}`);
    next();
  };
};

module.exports = {
  authenticateToken,
  requireMenuPermission,
  requireRole,
  requireAdmin,
  redirectIfAuthenticated,
  enforceOrganizationIsolation,
  apiRateLimit,
  logProtectedAction,
  createPermissionsMap
};