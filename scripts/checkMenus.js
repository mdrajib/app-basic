// Create a new file: scripts/checkMenus.js
const { Menu } = require('../models');
require('dotenv').config();

async function checkMenus() {
  try {
    console.log('🔍 Checking menu data...');
    
    const allMenus = await Menu.findAll({
      order: [['id', 'ASC']]
    });
    
    console.log(`\n📋 Found ${allMenus.length} total menus:`);
    allMenus.forEach(menu => {
      console.log(`- ID: ${menu.id}, Org: ${menu.organizationId}, Name: ${menu.name}, Display: ${menu.displayName}, Active: ${menu.isActive}`);
    });
    
    // Check menus by organization
    const organizations = [...new Set(allMenus.map(m => m.organizationId))];
    
    for (const orgId of organizations) {
      const orgMenus = allMenus.filter(m => m.organizationId === orgId && m.isActive);
      console.log(`\n🏢 Organization ${orgId} has ${orgMenus.length} active menus:`);
      orgMenus.forEach(menu => {
        console.log(`  - ID: ${menu.id}, Name: ${menu.name}`);
      });
    }
    
    console.log('\n✅ Menu check completed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error checking menus:', error);
    process.exit(1);
  }
}

checkMenus();