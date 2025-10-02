// utils/mailer.js (ESM)
import nodemailer from 'nodemailer';



/**
 * Helper function to check for missing environment variables
 * @param {string} name - The name of the environment variable to validate.
 * @throws {Error} Throws an error if the environment variable is missing.
 * @returns {string} The value of the environment variable.
 */

/**
 * Validate and parse SMTP configuration from environment variables
 */
function getSMTPConfig() {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const secure = process.env.SMTP_SECURE ? String(process.env.SMTP_SECURE).toLowerCase() === 'true' : port === 465;

  return { host, port, secure };
}

const { host, port, secure } = getSMTPConfig();

// Build transporter for both modes
let transporter;

if (host === 'smtp-relay.gmail.com') {
  // Google SMTP Relay: auth-less, IP allowlisted in Admin Console
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    tls: { ciphers: 'TLSv1.2' }
  });
} else {
  // Default SMTP setup with credentials (e.g., Gmail with App Password)
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Optional: Verifies SMTP connection at startup
 * @returns {Promise<boolean>} - Resolves to true if connection is successful.
 * @throws {Error} - Throws an error if connection fails.
 */
export async function verifyMailer() {
  try {
    await transporter.verify();
    return true;
  } catch (err) {
    console.error('SMTP verification failed:', err.message || err);
    throw err;
  }
}

/**
 * Send a contact email
 * @param {Object} data - The contact email data.
 * @param {string} data.name - The name of the person sending the message.
 * @param {string} data.email - The email of the person sending the message.
 * @param {string} data.message - The contact message content.
 * @returns {Promise} - Resolves when the email is sent.
 */
export async function sendContactEmail({ name, email, message }) {
  const CONTACT_TO = process.env.CONTACT_EMAIL_TO;
  const fromName = process.env.CONTACT_EMAIL_FROM || 'Website Contact';
  const fromAddress = process.env.SMTP_USER || `no-reply@${(CONTACT_TO.split('@')[1] || 'magiccatsoftware.ca')}`;
  
  const subject = `📩 New contact from ${name}`;
  
  // Escape the HTML characters in the message to prevent XSS attacks
  const escapedMsg = message.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const html = `
    <div style="font:14px/1.5 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial;">
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Message:</strong></p>
      <pre style="white-space:pre-wrap;background:#f6f6f6;padding:12px;border-radius:6px">${escapedMsg}</pre>
    </div>
  `;
  const text = `Name: ${name}\nEmail: ${email}\n\n${message}`;

  return transporter.sendMail({
    from: `"${fromName}" <${fromAddress}>`,  // Aligns with authenticated domain
    to: process.env.CONTACT_EMAIL_TO,                  // Your support inbox
    subject,
    text,
    html,
    replyTo: `"${name}" <${email}>`,         // Reply goes to the sender
  });
}

