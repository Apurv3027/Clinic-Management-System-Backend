const nodemailer = require('nodemailer');

const sendEmail = async (options) => {
    // 0. Check for credentials
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.warn("Skipping email: EMAIL_USER or EMAIL_PASS not set in .env");
        return;
    }

    // 1. Create a transporter
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    // 2. Define email options
    const mailOptions = {
        // Gmail will always send from the authenticated account
        from: options.from || `Clinic Management <${process.env.EMAIL_USER}>`,
        to: options.email,
        subject: options.subject,
        text: options.message, // Fallback plain text
        html: options.html, // HTML content
    };

    // Set reply-to so admin can reply directly to the doctor
    if (options.replyTo) {
        mailOptions.replyTo = options.replyTo;
    }

    // 3. Send email
    try {
        await transporter.sendMail(mailOptions);
        console.log(`Email sent to ${options.email}`);
    } catch (error) {
        console.error("Nodemailer Error:", error);
        // We don't throw here to prevent crashing the main request
    }
};

module.exports = sendEmail;