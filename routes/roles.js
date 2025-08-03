const express = require('express');
const jwt = require('jsonwebtoken');
const { Role, Organization, User, Menu, RoleMenu } = require('../models');
const { 
  authenticateToken, 
  requireMenuPermission, 
  requireAdmin,
  enforceOrganizationIsolation,
  logProtectedAction,
  apiRateLimit
} = require('../middleware/auth');


const router = express.Router();

router.use(authenticateToken);

router.use(enforceOrganizationIsolation);

// Middleware to check authentication
// const authenticateToken = async (req, res, next) => {
//   try {
//     const token = req.cookies.token;
//     if (!token) {
//       return res.redirect('/login');
//     }

//     const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default_secret');
//     const user = await User.findByPk(decoded.userId, {
//       include: [
//         { 
//           model: Organization, 
//           as: 'organization',
//           attributes: ['id', 'name', 'email', 'phone', 'address', 'website', 'isActive']
//         },
//         { 
//           model: Role, 
//           as: 'role',
//           attributes: ['id', 'name', 'displayName', 'description', 'isActive']
//         }
//       ]
//     });

//     if (!user) {
//       return res.redirect('/login');
//     }

//     req.user = user;
//     next();
//   } catch (error) {
//     console.error('Authentication error:', error);
//     res.redirect('/login');
//   }
// };

// Check if user is admin
// const isAdmin = (req, res, next) => {
//   if (req.user.role.name !== 'admin') {
//     return res.status(403).render('error', {
//       layout: 'layouts/app',
//       title: 'Access Denied',
//       user: req.user,
//       message: 'Access denied. Admin privileges required.',
//       statusCode: 403
//     });
//   }
//   next();
// };

// GET /roles - List all roles
router.get('/',requireMenuPermission('roles-add', 'canView'),
  logProtectedAction('View Roles List'),  async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 10;
    const offset = (page - 1) * limit;

    const { count, rows: roles } = await Role.findAndCountAll({
      where: { organizationId: req.user.organizationId },
      include: [
        {
          model: User,
          as: 'users',
          attributes: ['id'],
          required: false
        }
      ],
      order: [['createdAt', 'DESC']],
      limit,
      offset
    });

    const totalPages = Math.ceil(count / limit);

    res.render('roles/index', {
      layout: 'layouts/app',
      title: 'Role Management',
      user: req.user,
      roles,
      currentPage: page,
      totalPages,
      totalRoles: count
    });
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).render('error', {
      layout: 'layouts/app',
      title: 'Error',
      user: req.user,
      message: 'Failed to load roles',
      statusCode: 500
    });
  }
});

// GET /roles/new - Show create role form
router.get('/new',requireMenuPermission('roles-add', 'canCreate'),
  logProtectedAction('View Role Details'), async (req, res) => {
  try {
    // Get all active menus for permission assignment
    const menus = await Menu.findAll({
      where: { 
        isActive: true,
        organizationId: req.user.organizationId
      },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']]
    });

    res.render('roles/new', {
      layout: 'layouts/app',
      title: 'Add New Role',
      user: req.user,
      error: null,
      formData: {},
      menus
    });
  } catch (error) {
    console.error('Error loading new role form:', error);
    res.status(500).render('error', {
      layout: 'layouts/app',
      title: 'Error',
      user: req.user,
      message: 'Failed to load role form',
      statusCode: 500
    });
  }
});

// POST /roles - Create new role
router.post('/', requireMenuPermission('roles-add', 'canCreate'),
  apiRateLimit(15 * 60 * 1000, 5), // 5 role creations per 15 minutes
  logProtectedAction('Create New Role'), async (req, res) => {
  const transaction = await Role.sequelize.transaction();
  
  try {
    const { name, displayName, description, isActive, permissions } = req.body;
  
    // console.log('📋 Creating new role with data:', {
    //   name,
    //   displayName,
    //   description,
    //   isActive,
    //   permissionsType: typeof permissions,
    //   permissionsKeys: permissions ? Object.keys(permissions) : 'none',
    //   isJsonRequest: req.headers['content-type'] === 'application/json'
    // });

    // Get all menus for rendering in case of error (for form-based requests)
    const menus = await Menu.findAll({
      where: { 
        isActive: true,
        organizationId: req.user.organizationId
      },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']]
    });

    // Validate required fields
    if (!name || !displayName) {
      const errorMessage = 'Name and Display Name are required';
      
      if (req.headers['content-type'] === 'application/json') {
        await transaction.rollback();
        return res.status(400).json({ 
          success: false, 
          message: errorMessage 
        });
      } else {
        await transaction.rollback();
        return res.render('roles/new', {
          layout: 'layouts/app',
          title: 'Add New Role',
          user: req.user,
          error: errorMessage,
          formData: req.body,
          menus
        });
      }
    }

    // Check if role name already exists in organization
    const existingRole = await Role.findOne({
      where: {
        name: name.toLowerCase(),
        organizationId: req.user.organizationId
      }
    });

    if (existingRole) {
      const errorMessage = 'Role name already exists';
      
      if (req.headers['content-type'] === 'application/json') {
        await transaction.rollback();
        return res.status(400).json({ 
          success: false, 
          message: errorMessage 
        });
      } else {
        await transaction.rollback();
        return res.render('roles/new', {
          layout: 'layouts/app',
          title: 'Add New Role',
          user: req.user,
          error: errorMessage,
          formData: req.body,
          menus
        });
      }
    }

    // Create role
    const role = await Role.create({
      name: name.toLowerCase(),
      displayName,
      description,
      organizationId: req.user.organizationId,
      isActive: isActive === 'on' || isActive === true || isActive === 'true'
    }, { transaction });

    //console.log('✅ Created role:', role.id);

    // Process role menu permissions
    if (permissions && typeof permissions === 'object') {
      const roleMenuData = [];
      
      // Get valid menu IDs for this organization
      const validMenuIds = menus.map(menu => menu.id);
      //console.log('📋 Valid menu IDs for organization:', validMenuIds);
      
      // Process each menu permission
      for (const [menuIdStr, menuPermissions] of Object.entries(permissions)) {
        const menuId = parseInt(menuIdStr);
        
        // Skip if not a valid menu ID
        if (!validMenuIds.includes(menuId)) {
          //console.log(`⚠️  Skipping invalid menu ID: ${menuId}`);
          continue;
        }

        // Check if any permissions are granted for this menu
        const hasAnyPermission = menuPermissions && (
          menuPermissions.canView === true || 
          menuPermissions.canCreate === true || 
          menuPermissions.canEdit === true || 
          menuPermissions.canDelete === true ||
          menuPermissions.canView === 'on' || 
          menuPermissions.canCreate === 'on' || 
          menuPermissions.canEdit === 'on' || 
          menuPermissions.canDelete === 'on'
        );

        if (hasAnyPermission) {
          const permissionEntry = {
            roleId: role.id,
            menuId: menuId,
            canView: menuPermissions.canView === true || menuPermissions.canView === 'on',
            canCreate: menuPermissions.canCreate === true || menuPermissions.canCreate === 'on',
            canEdit: menuPermissions.canEdit === true || menuPermissions.canEdit === 'on',
            canDelete: menuPermissions.canDelete === true || menuPermissions.canDelete === 'on'
          };
          
          roleMenuData.push(permissionEntry);
          //console.log(`✅ Adding permission for menu ${menuId}:`, permissionEntry);
        }
      }

      //console.log('📋 Role menu data to insert:', roleMenuData.length, 'entries');

      // Insert permissions if any
      if (roleMenuData.length > 0) {
        await RoleMenu.bulkCreate(roleMenuData, { transaction });
        //console.log('✅ Successfully created', roleMenuData.length, 'role menu permissions');
      } else {
        //console.log('ℹ️  No permissions to insert - role created without menu permissions');
      }
    } else {
      //console.log('ℹ️  No permissions object provided');
    }

    await transaction.commit();
    //console.log('🎉 Role creation completed successfully');
    
    // Return appropriate response based on request type
    if (req.headers['content-type'] === 'application/json') {
      res.json({ 
        success: true, 
        message: 'Role created successfully',
        roleId: role.id,
        redirectUrl: `/roles?success=Role created successfully`
      });
    } else {
      res.redirect('/roles?success=Role created successfully');
    }
    
  } catch (error) {
    await transaction.rollback();
    //console.error('❌ Error creating role:', error);
    
    const errorMessage = 'Failed to create role. Please try again.';
    
    if (req.headers['content-type'] === 'application/json') {
      res.status(500).json({ 
        success: false, 
        message: errorMessage,
        error: error.message 
      });
    } else {
      // Get menus for error rendering
      const menus = await Menu.findAll({
        where: { 
          isActive: true,
          organizationId: req.user.organizationId 
        },
        order: [['sortOrder', 'ASC'], ['name', 'ASC']]
      }).catch(() => []);

      res.render('roles/new', {
        layout: 'layouts/app',
        title: 'Add New Role',
        user: req.user,
        error: errorMessage,
        formData: req.body,
        menus
      });
    }
  }
});

// GET /roles/:id - View role details
router.get('/:id', requireMenuPermission('roles-add', 'canView'),
  logProtectedAction('View Role Details'),  async (req, res) => {
  try {
    const role = await Role.findOne({
      where: {
        id: req.params.id,
        organizationId: req.user.organizationId
      },
      include: [
        {
          model: User,
          as: 'users',
          attributes: ['id', 'firstName', 'lastName', 'email', 'isActive', 'lastLogin']
        },
        {
          model: Menu,
          as: 'menus',
          through: {
            attributes: ['canView', 'canCreate', 'canEdit', 'canDelete']
          },
          attributes: ['id', 'name', 'displayName', 'url', 'icon', 'parentId']
        }
      ]
    });

    if (!role) {
      return res.status(404).render('error', {
        layout: 'layouts/app',
        title: 'Role Not Found',
        user: req.user,
        message: 'Role not found',
        statusCode: 404
      });
    }

    // Get all menus to show which permissions are assigned
    const allMenus = await Menu.findAll({
      where: { 
        isActive: true,
        organizationId: req.user.organizationId
      },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']]
    });

    res.render('roles/view', {
      layout: 'layouts/app',
      title: `Role: ${role.displayName}`,
      user: req.user,
      role,
      allMenus
    });
  } catch (error) {
    //console.error('Error fetching role:', error);
    res.status(500).render('error', {
      layout: 'layouts/app',
      title: 'Error',
      user: req.user,
      message: 'Failed to load role details',
      statusCode: 500
    });
  }
});

// GET /roles/:id/edit - Show edit role form
router.get('/:id/edit', requireMenuPermission('roles-add', 'canEdit'),
  logProtectedAction('View Role Details'),  async (req, res) => {
  try {
    const role = await Role.findOne({
      where: {
        id: req.params.id,
        organizationId: req.user.organizationId
      },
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
    });

    if (!role) {
      return res.status(404).render('error', {
        layout: 'layouts/app',
        title: 'Role Not Found',
        user: req.user,
        message: 'Role not found',
        statusCode: 404
      });
    }

    // Prevent editing admin role if it's the only admin role
    if (role.name === 'admin') {
      const adminRoleCount = await Role.count({
        where: {
          name: 'admin',
          organizationId: req.user.organizationId
        }
      });

      if (adminRoleCount === 1) {
        return res.redirect(`/roles?error=Cannot edit the only admin role`);
      }
    }

    // Get all menus for permission assignment
    const allMenus = await Menu.findAll({
      where: { 
        isActive: true,
        organizationId: req.user.organizationId
      },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']]
    });

    // Create a map of current permissions for easy access in template
    const currentPermissions = {};
    role.menus.forEach(menu => {
      currentPermissions[menu.id] = {
        canView: menu.RoleMenu.canView,
        canCreate: menu.RoleMenu.canCreate,
        canEdit: menu.RoleMenu.canEdit,
        canDelete: menu.RoleMenu.canDelete
      };
    });

    res.render('roles/edit', {
      layout: 'layouts/app',
      title: `Edit Role: ${role.displayName}`,
      user: req.user,
      role,
      error: null,
      allMenus,
      currentPermissions
    });
  } catch (error) {
    //console.error('Error fetching role for edit:', error);
    res.status(500).render('error', {
      layout: 'layouts/app',
      title: 'Error',
      user: req.user,
      message: 'Failed to load role for editing',
      statusCode: 500
    });
  }
});

// In routes/roles.js - Update the PUT route
router.put('/:id', requireMenuPermission('roles-add', 'canEdit'),
  logProtectedAction('View Role Details'),  async (req, res) => {
  const transaction = await Role.sequelize.transaction();
  
  try {
    const { name, displayName, description, isActive, permissions } = req.body;

    // Find the role first
    const role = await Role.findOne({
      where: {
        id: req.params.id,
        organizationId: req.user.organizationId
      }
    });

    if (!role) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Role not found' });
    }
    
    // Validate required fields
    if (!name || !displayName) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Name and Display Name are required' });
    }

    // Update role
    await role.update({
      name: name.toLowerCase(),
      displayName,
      description,
      isActive: isActive === 'on' || isActive === true || isActive === 'true'
    }, { transaction });

    // Delete existing permissions
    await RoleMenu.destroy({
      where: { roleId: role.id },
      transaction
    });

    // Create new permissions
    if (permissions && typeof permissions === 'object') {
      const roleMenuData = [];
      
      for (const menuId in permissions) {
        const menuPermissions = permissions[menuId];
        if (menuPermissions && (
          menuPermissions.canView || 
          menuPermissions.canCreate || 
          menuPermissions.canEdit || 
          menuPermissions.canDelete
        )) {
          roleMenuData.push({
            roleId: role.id,
            menuId: parseInt(menuId),
            canView: menuPermissions.canView === true || menuPermissions.canView === 'on',
            canCreate: menuPermissions.canCreate === true || menuPermissions.canCreate === 'on',
            canEdit: menuPermissions.canEdit === true || menuPermissions.canEdit === 'on',
            canDelete: menuPermissions.canDelete === true || menuPermissions.canDelete === 'on'
          });
        }
      }

      if (roleMenuData.length > 0) {
        await RoleMenu.bulkCreate(roleMenuData, { transaction });
      }
    }

    await transaction.commit();
    res.json({ success: true, message: 'Role updated successfully' });
    
  } catch (error) {
    await transaction.rollback();
    //console.error('Error updating role:', error);
    res.status(500).json({ success: false, message: 'Failed to update role' });
  }
});

// DELETE /roles/:id - Delete role
router.delete('/:id', requireMenuPermission('roles-add', 'canDelete'),
  logProtectedAction('View Role Details'),  async (req, res) => {
  try {
    const role = await Role.findOne({
      where: {
        id: req.params.id,
        organizationId: req.user.organizationId
      },
      include: [
        {
          model: User,
          as: 'users',
          attributes: ['id']
        }
      ]
    });

    if (!role) {
      return res.status(404).json({ 
        success: false, 
        message: 'Role not found' 
      });
    }

    // Prevent deleting admin role
    if (role.name === 'admin') {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot delete admin role' 
      });
    }

    // Check if role has users assigned
    if (role.users && role.users.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Cannot delete role. ${role.users.length} user(s) are assigned to this role.` 
      });
    }

    // Delete role
    await role.destroy();

    res.json({ 
      success: true, 
      message: 'Role deleted successfully' 
    });
  } catch (error) {
    //console.error('Error deleting role:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to delete role' 
    });
  }
});

module.exports = router;