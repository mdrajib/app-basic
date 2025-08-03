// scripts/fixMenuOrganization.js - Fix menu organization issues
const { Menu, Organization, Role, RoleMenu, sequelize } = require('../models');
require('dotenv').config();

async function checkAndFixMenus() {
  try {
    console.log('🔍 Checking menu and organization data...\n');

    // Check organizations
    const organizations = await Organization.findAll();
    console.log(`Found ${organizations.length} organizations:`);
    organizations.forEach(org => {
      console.log(`  ID: ${org.id}, Name: ${org.name}, Email: ${org.email}`);
    });

    if (organizations.length === 0) {
      console.log('❌ No organizations found! Please create an organization first.');
      return;
    }

    const firstOrg = organizations[0];
    console.log(`\nUsing organization: ${firstOrg.name} (ID: ${firstOrg.id})\n`);

    // Check existing menus
    const existingMenus = await Menu.findAll({
      order: [['id', 'ASC']]
    });

    console.log(`Found ${existingMenus.length} existing menus:`);
    existingMenus.forEach(menu => {
      console.log(`  ID: ${menu.id}, Name: ${menu.name}, OrgID: ${menu.organizationId}`);
    });

    // Check if menus have correct organizationId
    const menusWithWrongOrg = existingMenus.filter(menu => menu.organizationId !== firstOrg.id);
    
    if (menusWithWrongOrg.length > 0) {
      console.log(`\n⚠️  Found ${menusWithWrongOrg.length} menus with incorrect organizationId`);
      console.log('Fixing organizationId for existing menus...');
      
      for (const menu of menusWithWrongOrg) {
        await menu.update({ organizationId: firstOrg.id });
        console.log(`  ✅ Updated menu ${menu.name} to use organizationId: ${firstOrg.id}`);
      }
    }

    // If no menus exist, create them
    if (existingMenus.length === 0) {
      console.log('\n📋 No menus found. Creating default menus...');
      await createDefaultMenus(firstOrg.id);
    }

    // Verify final state
    console.log('\n🔍 Final verification:');
    const finalMenus = await Menu.findAll({
      where: { organizationId: firstOrg.id },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']]
    });

    console.log(`✅ Found ${finalMenus.length} menus for organization ${firstOrg.id}:`);
    finalMenus.forEach(menu => {
      console.log(`  ID: ${menu.id}, Name: ${menu.displayName}, Active: ${menu.isActive}`);
    });

    return finalMenus;

  } catch (error) {
    console.error('❌ Error checking menus:', error);
  }
}

async function createDefaultMenus(organizationId) {
  const menuData = [
    {
      name: 'dashboard',
      displayName: 'Dashboard',
      organizationId: organizationId,
      url: '/dashboard',
      icon: 'fas fa-home',
      parentId: null,
      sortOrder: 1,
      isActive: true
    },
    {
      name: 'users',
      displayName: 'User Management',
      organizationId: organizationId,
      url: '/users',
      icon: 'fas fa-users',
      parentId: null,
      sortOrder: 2,
      isActive: true
    },
    {
      name: 'roles',
      displayName: 'Role Management',
      organizationId: organizationId,
      url: '/roles',
      icon: 'fas fa-user-shield',
      parentId: null,
      sortOrder: 3,
      isActive: true
    },
    {
      name: 'members',
      displayName: 'Member Management',
      organizationId: organizationId,
      url: '/members',
      icon: 'fas fa-id-card',
      parentId: null,
      sortOrder: 4,
      isActive: true
    },
    {
      name: 'trainers',
      displayName: 'Trainer Management',
      organizationId: organizationId,
      url: '/trainers',
      icon: 'fas fa-user-tie',
      parentId: null,
      sortOrder: 5,
      isActive: true
    },
    {
      name: 'equipment',
      displayName: 'Equipment Management',
      organizationId: organizationId,
      url: '/equipment',
      icon: 'fas fa-dumbbell',
      parentId: null,
      sortOrder: 6,
      isActive: true
    },
    {
      name: 'reports',
      displayName: 'Reports',
      organizationId: organizationId,
      url: '/reports',
      icon: 'fas fa-chart-bar',
      parentId: null,
      sortOrder: 7,
      isActive: true
    },
    {
      name: 'settings',
      displayName: 'Settings',
      organizationId: organizationId,
      url: '/settings',
      icon: 'fas fa-cog',
      parentId: null,
      sortOrder: 8,
      isActive: true
    }
  ];

  const createdMenus = await Menu.bulkCreate(menuData);
  console.log(`✅ Created ${createdMenus.length} default menus`);
  return createdMenus;
}

async function testRoleCreation() {
  try {
    console.log('\n🧪 Testing role creation with permissions...\n');

    // Get first organization
    const organization = await Organization.findOne();
    if (!organization) {
      console.log('❌ No organization found');
      return;
    }

    // Get available menus
    const menus = await Menu.findAll({
      where: { 
        isActive: true,
        organizationId: organization.id
      },
      order: [['sortOrder', 'ASC']]
    });

    if (menus.length === 0) {
      console.log('❌ No menus found for testing');
      return;
    }

    console.log(`Found ${menus.length} menus to test with`);

    // Create test role
    const testRole = await Role.create({
      name: 'test_permissions_role',
      displayName: 'Test Permissions Role',
      description: 'Testing permission assignment',
      organizationId: organization.id,
      isActive: true
    });

    console.log(`✅ Created test role: ${testRole.displayName} (ID: ${testRole.id})`);

    // Create test permissions for first 3 menus
    const testPermissions = [];
    for (let i = 0; i < Math.min(3, menus.length); i++) {
      const menu = menus[i];
      testPermissions.push({
        roleId: testRole.id,
        menuId: menu.id,
        canView: true,
        canCreate: i === 0, // Only first menu gets create permission
        canEdit: i <= 1,    // First two menus get edit permission
        canDelete: false    // No delete permissions
      });
    }

    console.log('Creating test permissions...');
    const createdPermissions = await RoleMenu.bulkCreate(testPermissions);
    console.log(`✅ Created ${createdPermissions.length} test permissions`);

    // Verify the role with permissions
    const roleWithPermissions = await Role.findByPk(testRole.id, {
      include: [
        {
          model: Menu,
          as: 'menus',
          through: {
            attributes: ['canView', 'canCreate', 'canEdit', 'canDelete']
          }
        }
      ]
    });

    console.log('\n📋 Test role verification:');
    console.log(`Role: ${roleWithPermissions.displayName}`);
    console.log(`Permissions assigned: ${roleWithPermissions.menus.length} menus`);
    
    roleWithPermissions.menus.forEach(menu => {
      const perms = menu.RoleMenu;
      console.log(`  ${menu.displayName}:`);
      console.log(`    View: ${perms.canView}, Create: ${perms.canCreate}, Edit: ${perms.canEdit}, Delete: ${perms.canDelete}`);
    });

    // Clean up test data
    console.log('\n🧹 Cleaning up test data...');
    await RoleMenu.destroy({ where: { roleId: testRole.id } });
    await testRole.destroy();
    console.log('✅ Test data cleaned up');

    console.log('\n🎉 Role creation test completed successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      errno: error.errno,
      sqlMessage: error.sqlMessage
    });
  }
}

// Check database tables exist
async function checkTables() {
  try {
    console.log('🔍 Checking database tables...\n');

    const tables = ['organizations', 'menus', 'roles', 'role_menus', 'users'];
    
    for (const tableName of tables) {
      try {
        const [results] = await sequelize.query(`DESCRIBE ${tableName}`);
        console.log(`✅ Table '${tableName}' exists with ${results.length} columns`);
      } catch (error) {
        console.log(`❌ Table '${tableName}' does not exist or has issues`);
        console.log(`   Error: ${error.message}`);
      }
    }

    // Check foreign key constraints
    console.log('\n🔗 Checking foreign key constraints...');
    try {
      const [constraints] = await sequelize.query(`
        SELECT 
          TABLE_NAME,
          COLUMN_NAME,
          CONSTRAINT_NAME,
          REFERENCED_TABLE_NAME,
          REFERENCED_COLUMN_NAME
        FROM 
          INFORMATION_SCHEMA.KEY_COLUMN_USAGE 
        WHERE 
          REFERENCED_TABLE_SCHEMA = '${process.env.DB_NAME}' 
          AND TABLE_NAME = 'role_menus'
      `);
      
      console.log('Foreign key constraints for role_menus:');
      constraints.forEach(constraint => {
        console.log(`  ${constraint.COLUMN_NAME} -> ${constraint.REFERENCED_TABLE_NAME}.${constraint.REFERENCED_COLUMN_NAME}`);
      });
    } catch (error) {
      console.log('Could not check foreign key constraints:', error.message);
    }

  } catch (error) {
    console.error('❌ Error checking tables:', error);
  }
}

// Main function
async function main() {
  const action = process.argv[2];

  switch (action) {
    case 'check':
      await checkTables();
      break;
    case 'fix':
      await checkAndFixMenus();
      break;
    case 'test':
      await checkAndFixMenus();
      await testRoleCreation();
      break;
    default:
      console.log('Usage:');
      console.log('  node scripts/fixMenuOrganization.js check  - Check database tables');
      console.log('  node scripts/fixMenuOrganization.js fix    - Fix menu organization issues');
      console.log('  node scripts/fixMenuOrganization.js test   - Fix and test role creation');
      break;
  }

  await sequelize.close();
}

if (require.main === module) {
  main().catch(error => {
    console.error('Script failed:', error);
    process.exit(1);
  });
}

module.exports = { checkAndFixMenus, testRoleCreation, checkTables };