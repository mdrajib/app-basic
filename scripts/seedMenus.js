const { Menu } = require('../models');
require('dotenv').config();

async function seedMenus() {
  try {
    console.log('🌱 Seeding basic menu data...');

    // Check if menus already exist
    const existingMenus = await Menu.findAll();
    if (existingMenus.length > 0) {
      console.log('📋 Menus already exist. Skipping seed.');
      return;
    }

    // Basic gym management menus
    const menuData = [
      // Main Dashboard
      {
        name: 'dashboard',
        displayName: 'Dashboard',
        organizationId: 1,
        url: '/dashboard',
        icon: 'fas fa-home',
        parentId: null,
        sortOrder: 1,
        isActive: true
      },
      {
        name: 'userrolemanagement',
        displayName: 'User & Role Management',
        organizationId: 1,
        url: '#',
        icon: 'fas fa-home',
        parentId: null,
        sortOrder: 2,
        isActive: true
      },
      // User Management
      // {
      //   name: 'users',
      //   displayName: 'User Management',
      //   organizationId: 1,
      //   url: '/users',
      //   icon: 'fas fa-users',
      //   parentId: null,
      //   sortOrder: 2,
      //   isActive: true
      // },
      
      // Role Management
      // {
      //   name: 'roles',
      //   displayName: 'Role Management',
      //   organizationId: 1,
      //   url: '/roles',
      //   icon: 'fas fa-user-shield',
      //   parentId: null,
      //   sortOrder: 3,
      //   isActive: true
      // },
      
      // Member Management
      // {
      //   name: 'members',
      //   displayName: 'Member Management',
      //   organizationId: 1,
      //   url: '/members',
      //   icon: 'fas fa-id-card',
      //   parentId: null,
      //   sortOrder: 4,
      //   isActive: true
      // },
      
      // // Trainer Management
      // {
      //   name: 'trainers',
      //   displayName: 'Trainer Management',
      //   organizationId: 1,
      //   url: '/trainers',
      //   icon: 'fas fa-user-tie',
      //   parentId: null,
      //   sortOrder: 5,
      //   isActive: true
      // },
      
      // // Class Management
      // {
      //   name: 'classes',
      //   displayName: 'Class Management',
      //   organizationId: 1,
      //   url: '/classes',
      //   icon: 'fas fa-calendar-alt',
      //   parentId: null,
      //   sortOrder: 6,
      //   isActive: true
      // },
      
      // // Equipment Management
      // {
      //   name: 'equipment',
      //   displayName: 'Equipment Management',
      //   organizationId: 1,
      //   url: '/equipment',
      //   icon: 'fas fa-dumbbell',
      //   parentId: null,
      //   sortOrder: 7,
      //   isActive: true
      // },
      
      // // Membership Plans
      // {
      //   name: 'membership-plans',
      //   displayName: 'Membership Plans',
      //   organizationId: 1,
      //   url: '/membership-plans',
      //   icon: 'fas fa-tags',
      //   parentId: null,
      //   sortOrder: 8,
      //   isActive: true
      // },
      
      // // Billing & Payments
      // {
      //   name: 'billing',
      //   displayName: 'Billing & Payments',
      //   organizationId: 1,
      //   url: '/billing',
      //   icon: 'fas fa-credit-card',
      //   parentId: null,
      //   sortOrder: 9,
      //   isActive: true
      // },
      
      // // Reports
      // {
      //   name: 'reports',
      //   displayName: 'Reports',
      //   organizationId: 1,
      //   url: '/reports',
      //   icon: 'fas fa-chart-bar',
      //   parentId: null,
      //   sortOrder: 10,
      //   isActive: true
      // },
      
      // // Settings
      // {
      //   name: 'settings',
      //   displayName: 'Settings',
      //   organizationId: 1,
      //   url: '/settings',
      //   icon: 'fas fa-cog',
      //   parentId: null,
      //   sortOrder: 11,
      //   isActive: true
      // }
    ];

    // Create menus
    const createdMenus = await Menu.bulkCreate(menuData);
    console.log(`✅ Successfully created ${createdMenus.length} menus`);

    // Create some sub-menus for certain parent menus
    const parentMenus = await Menu.findAll();
    const usersMenu = parentMenus.find(m => m.name === 'userrolemanagement');
    const reportsMenu = parentMenus.find(m => m.name === 'reports');
    const settingsMenu = parentMenus.find(m => m.name === 'settings');

    const subMenuData = [];

    // User Management sub-menus
    if (usersMenu) {
      subMenuData.push(
        {
          name: 'users-list',
          displayName: 'All Users',
          organizationId: 1,
          url: '/users',
          icon: 'fas fa-list',
          parentId: usersMenu.id,
          sortOrder: 1,
          isActive: true
        },
        {
          name: 'roles-add',
          displayName: 'User Roles',
          organizationId: 1,
          url: '/roles',
          icon: 'fas fa-user-plus',
          parentId: usersMenu.id,
          sortOrder: 2,
          isActive: true
        }
      );
    }

    // Reports sub-menus
    // if (reportsMenu) {
    //   subMenuData.push(
    //     {
    //       name: 'reports-membership',
    //       displayName: 'Membership Reports',
    //       organizationId: 1,
    //       url: '/reports/membership',
    //       icon: 'fas fa-chart-line',
    //       parentId: reportsMenu.id,
    //       sortOrder: 1,
    //       isActive: true
    //     },
    //     {
    //       name: 'reports-revenue',
    //       displayName: 'Revenue Reports',
    //       organizationId: 1,
    //       url: '/reports/revenue',
    //       icon: 'fas fa-dollar-sign',
    //       parentId: reportsMenu.id,
    //       sortOrder: 2,
    //       isActive: true
    //     },
    //     {
    //       name: 'reports-attendance',
    //       displayName: 'Attendance Reports',
    //       organizationId: 1,
    //       url: '/reports/attendance',
    //       icon: 'fas fa-calendar-check',
    //       parentId: reportsMenu.id,
    //       sortOrder: 3,
    //       isActive: true
    //     }
    //   );
    // }

    // // Settings sub-menus
    // if (settingsMenu) {
    //   subMenuData.push(
    //     {
    //       name: 'settings-organization',
    //       displayName: 'Organization Settings',
    //       organizationId: 1,
    //       url: '/settings/organization',
    //       icon: 'fas fa-building',
    //       parentId: settingsMenu.id,
    //       sortOrder: 1,
    //       isActive: true
    //     },
    //     {
    //       name: 'settings-system',
    //       displayName: 'System Settings',
    //       organizationId: 1,
    //       url: '/settings/system',
    //       icon: 'fas fa-server',
    //       parentId: settingsMenu.id,
    //       sortOrder: 2,
    //       isActive: true
    //     }
    //   );
    // }

    if (subMenuData.length > 0) {
      const createdSubMenus = await Menu.bulkCreate(subMenuData);
      console.log(`✅ Successfully created ${createdSubMenus.length} sub-menus`);
    }

    console.log('🎉 Menu seeding completed successfully!');
    console.log('📝 You can now assign menu permissions to roles');

  } catch (error) {
    console.error('❌ Error seeding menus:', error);
  }
}

// Run if this script is executed directly
if (require.main === module) {
  seedMenus().then(() => {
    process.exit(0);
  }).catch((error) => {
    console.error('Seeding failed:', error);
    process.exit(1);
  });
}

module.exports = seedMenus;