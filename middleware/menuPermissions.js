const { Menu, RoleMenu } = require('../models');

async function menuPermissionsMiddleware(req, res, next) {
  try {
    if (!req.user) {
      return next();
    }
console.log(req.user)
    // Get all active menus for the user's organization
    const allMenus = await Menu.findAll({
      where: {
        isActive: true,
        organizationId: req.user.organizationId
      },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']]
    });

    // Get role menus and permissions for the user's role
    const roleMenus = await RoleMenu.findAll({
      where: {
        roleId: req.user.role.id
      }
    });
    console.log(roleMenus)
    // Map permissions by menuId
    const currentPermissions = {};
    roleMenus.forEach(rm => {
      currentPermissions[rm.menuId] = {
        canView: rm.canView,
        canCreate: rm.canCreate,
        canEdit: rm.canEdit,
        canDelete: rm.canDelete
      };
    });

    // Set locals for views
    res.locals.allMenus = allMenus;
    res.locals.currentPermissions = currentPermissions;

    next();
  } catch (error) {
    console.error('Error in menuPermissionsMiddleware:', error);
    next(error);
  }
}

module.exports = menuPermissionsMiddleware;
