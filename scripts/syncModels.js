require('dotenv').config();
const sequelize = require('../config/database');

// Import all models to register them with sequelize
require('../models/Role');
require('../models/User');
require('../models/Menu');
require('../models/RoleMenu');
require('../models/Organization');

async function syncModels() {
  try {
    await sequelize.sync({ alter: true });
    console.log('✅ Database tables synced successfully.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Failed to sync database tables:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  syncModels();
}

module.exports = syncModels;
