const sequelize = require('../config/database');

// Import models
const Organization = require('./Organization');
const Role = require('./Role');
const User = require('./User');
const Menu = require('./Menu');
const RoleMenu = require('./RoleMenu');

// Define relationships

// Organization relationships
Organization.hasMany(Role, { foreignKey: 'organizationId', as: 'roles' });
Organization.hasMany(User, { foreignKey: 'organizationId', as: 'users' });

// Role relationships
Role.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
Role.hasMany(User, { foreignKey: 'roleId', as: 'users' });
Role.belongsToMany(Menu, { 
  through: RoleMenu, 
  foreignKey: 'roleId', 
  otherKey: 'menuId', 
  as: 'menus' 
});

// User relationships
User.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
User.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

// Menu relationships
Menu.belongsTo(Menu, { foreignKey: 'parentId', as: 'parent' });
Menu.hasMany(Menu, { foreignKey: 'parentId', as: 'children' });
Menu.belongsToMany(Role, { 
  through: RoleMenu, 
  foreignKey: 'menuId', 
  otherKey: 'roleId', 
  as: 'roles' 
});

// RoleMenu relationships
RoleMenu.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
RoleMenu.belongsTo(Menu, { foreignKey: 'menuId', as: 'menu' });

module.exports = {
  sequelize,
  Organization,
  Role,
  User,
  Menu,
  RoleMenu
};