const mysql = require('mysql2/promise');
require('dotenv').config();

async function createDatabase() {
    try {
        console.log('🔧 Creating database...');
        
        // Connect to MySQL without specifying a database
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            //password: process.env.DB_PASSWORD || 'Xpassword@dbs',
            port: process.env.DB_PORT || 3306
        });

        // Create database if it doesn't exist
        const dbName = process.env.DB_NAME || 'gym_management_db';
        await connection.execute(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        console.log(`✅ Database '${dbName}' created successfully`);

        await connection.end();
        
        console.log('🎉 Database creation completed!');
        
    } catch (error) {
        console.error('❌ Database creation failed:', error.message);
        
        if (error.code === 'ECONNREFUSED') {
            console.error('\n💡 Make sure MySQL server is running on your system.');
            console.error('   - On Windows: Start MySQL service from Services or XAMPP/WAMP');
            console.error('   - On macOS: brew services start mysql');
            console.error('   - On Linux: sudo systemctl start mysql');
        } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
            console.error('\n💡 Check your database credentials in the .env file:');
            console.error('   - DB_USER (default: root)');
            console.error('   - DB_PASSWORD (your MySQL password)');
            console.error('   - DB_HOST (default: localhost)');
        }
        
        process.exit(1);
    }
}

// Run if this script is executed directly
if (require.main === module) {
    createDatabase();
}

module.exports = createDatabase;
