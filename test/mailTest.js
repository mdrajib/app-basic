const nodemailer = require('nodemailer');
require('dotenv').config();

async function testEmailConfiguration() {
  console.log('🔧 Testing Email Configuration...\n');
  
  // Check environment variables
  console.log('Environment Variables:');
  console.log('SMTP_HOST:', process.env.SMTP_HOST || 'NOT SET');
  console.log('SMTP_PORT:', process.env.SMTP_PORT || 'NOT SET');
  console.log('SMTP_USER:', process.env.SMTP_USER || 'NOT SET');
  console.log('SMTP_PASS:', process.env.SMTP_PASS ? `Set (${process.env.SMTP_PASS.length} characters)` : 'NOT SET');
  console.log('SMTP_FROM:', process.env.SMTP_FROM || 'NOT SET');
  console.log('');

  // Check for required variables
  const requiredVars = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'];
  const missing = requiredVars.filter(varName => !process.env[varName]);
  
  if (missing.length > 0) {
    console.log('❌ Missing required environment variables:', missing.join(', '));
    console.log('\n📝 Please add these to your .env file:');
    missing.forEach(varName => {
      console.log(`${varName}=your_value_here`);
    });
    return;
  }

  try {
    // Create transporter
    console.log('📧 Creating email transporter...');
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      },
      tls: {
        rejectUnauthorized: false
      }
    });

    // Verify connection
    console.log('🔍 Verifying SMTP connection...');
    await transporter.verify();
    console.log('✅ SMTP connection verified successfully!');

    // Send test email
    console.log('📨 Sending test email...');
    const testEmail = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: 'mdrajibd2k@gmail.com', // Send to yourself
      subject: 'Gym Management System - Email Test',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; text-align: center;">
            <h1>🏋️ Email Configuration Test</h1>
          </div>
          <div style="padding: 20px; background: #f9f9f9;">
            <h2>Congratulations!</h2>
            <p>Your email configuration is working correctly.</p>
            <p><strong>Configuration Details:</strong></p>
            <ul>
              <li>SMTP Host: ${process.env.SMTP_HOST}</li>
              <li>SMTP Port: ${process.env.SMTP_PORT}</li>
              <li>SMTP User: ${process.env.SMTP_USER}</li>
              <li>Test Time: ${new Date().toLocaleString()}</li>
            </ul>
            <p>You can now proceed with gym registrations!</p>
          </div>
        </div>
      `
    };

    const result = await transporter.sendMail(testEmail);
    console.log('✅ Test email sent successfully!');
    console.log('📬 Message ID:', result.messageId);
    console.log('\n🎉 Email configuration is working correctly!');
    console.log('💡 Check your email inbox for the test message.');

  } catch (error) {
    console.log('❌ Email configuration failed:');
    console.log('Error:', error.message);
    
    // Common error solutions
    if (error.code === 'EAUTH') {
      console.log('\n💡 Authentication Error Solutions:');
      console.log('1. For Gmail: Make sure you\'re using an App Password, not your regular password');
      console.log('2. Enable 2-Factor Authentication first');
      console.log('3. Generate App Password: https://myaccount.google.com/apppasswords');
      console.log('4. Use the 16-character app password (remove spaces)');
    } else if (error.code === 'ENOTFOUND') {
      console.log('\n💡 Connection Error Solutions:');
      console.log('1. Check your internet connection');
      console.log('2. Verify SMTP_HOST is correct');
      console.log('3. Check if your firewall blocks SMTP connections');
    } else if (error.code === 'ECONNECTION') {
      console.log('\n💡 Port Error Solutions:');
      console.log('1. Try SMTP_PORT=465 with secure=true');
      console.log('2. Or SMTP_PORT=587 with secure=false');
      console.log('3. Check if your ISP blocks SMTP ports');
    }
  }
}

// Run the test
testEmailConfiguration().catch(console.error);