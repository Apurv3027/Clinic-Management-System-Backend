const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const Admin = require('../models/Admin');
const Doctor = require('../models/Doctor');
const sendEmail = require('../utils/sendEmail');

// Generate Token
const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

// Transporter for Email
const transporter = nodemailer.createTransport({
    service: 'gmail', // You can use other services or SMTP
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// @desc    Unified Login (Admin or Doctor)
// @route   POST /api/auth/login
// @access  Public
router.post('/login', async (req, res) => {
    const { email, password } = req.body;

    // 1. Try finding in Admin
    const admin = await Admin.findOne({ email });
    if (admin && (await admin.matchPassword(password))) {
        return res.json({
            _id: admin._id,
            email: admin.email,
            role: 'admin',
            token: generateToken(admin._id, 'admin'),
        });
    }

    // 2. Try finding in Doctor
    const doctor = await Doctor.findOne({ email });
    if (doctor && (await doctor.matchPassword(password))) {
        // if (!doctor.isActive) {
        //     return res.status(401).json({ message: 'Account is deactivated. Contact Admin.' });
        // }
        if (doctor.status !== 'approved') {
            return res.status(401).json({ message: `Account is ${doctor.status}. Please wait for approval.` });
        }
        return res.json({
            _id: doctor._id,
            name: doctor.name,
            email: doctor.email,
            email: doctor.email,
            role: 'doctor',
            isActive: doctor.isActive, // Included for frontend logic
            token: generateToken(doctor._id, 'doctor'),
        });
    }

    res.status(401).json({ message: 'Invalid email or password' });
});

// @desc    Forgot Password - Send OTP
// @route   POST /api/auth/forgot-password
// @access  Public
router.post('/forgot-password', async (req, res) => {
    const { email } = req.body;
    let user = await Admin.findOne({ email });
    let model = 'Admin';

    if (!user) {
        user = await Doctor.findOne({ email });
        model = 'Doctor';
    }

    if (!user) {
        return res.status(404).json({ message: 'User not found with this email' });
    }

    // Generate 6 digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Set OTP and Expiry (10 minutes)
    user.resetPasswordOtp = otp;
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;
    await user.save();

    console.log(`Sending OTP ${otp} to ${email}`); // For debugging if email fails

    try {

        if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
            await sendEmail({
                email: email,
                subject: 'Password Reset OTP - Clinic Management',
                message: `Your OTP for password reset is: ${otp}. It is valid for 10 minutes.`,
                html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #4A90E2; padding: 20px; color: white; text-align: center;">
                        <h2 style="margin: 0;">Password Reset</h2>
                    </div>
                    <div style="padding: 20px; background-color: #f9f9f9;">
                        <p style="font-size: 16px; color: #333;">Hello,</p>
                        <p style="font-size: 16px; color: #333;">You (or someone else) have requested to reset your password.</p>
                        <div style="background-color: #fff; padding: 15px; border-radius: 5px; border: 1px solid #ddd; margin: 20px 0; text-align: center;">
                            <p style="margin: 0; font-size: 14px; color: #666;">Your OTP Code is:</p>
                            <h1 style="margin: 10px 0; font-size: 32px; color: #4A90E2; letter-spacing: 5px;">${otp}</h1>
                            <p style="margin: 0; font-size: 14px; color: #666;">Valid for 10 minutes</p>
                        </div>
                        <p style="font-size: 14px; color: #555;">If you did not request this, please ignore this email.</p>
                    </div>
                    <div style="background-color: #eeeeee; padding: 10px; text-align: center; font-size: 12px; color: #777;">
                        &copy; ${new Date().getFullYear()} Clinic Management System
                    </div>
                </div>
                `
            });
            res.json({ message: 'OTP sent to email successfully' });
        } else {
            res.json({ message: 'OTP generated (Email mocked check console)', mockOtp: otp });
        }
    } catch (error) {
        console.error("Email Error:", error);
        res.status(500).json({ message: 'Email could not be sent', error: error.message });
    }
});

// @desc    Verify OTP
// @route   POST /api/auth/verify-otp
// @access  Public
router.post('/verify-otp', async (req, res) => {
    const { email, otp } = req.body;
    let user = await Admin.findOne({ email });

    if (!user) {
        user = await Doctor.findOne({ email });
    }

    if (!user) {
        return res.status(404).json({ message: 'User not found' });
    }

    if (user.resetPasswordOtp === otp && user.resetPasswordExpire > Date.now()) {
        res.json({ message: 'OTP Verified successfully' });
    } else {
        res.status(400).json({ message: 'Invalid or expired OTP' });
    }
});

// @desc    Reset Password
// @route   POST /api/auth/reset-password
// @access  Public
router.post('/reset-password', async (req, res) => {
    const { email, otp, newPassword } = req.body;
    let user = await Admin.findOne({ email });

    if (!user) {
        user = await Doctor.findOne({ email });
    }

    if (!user) {
        return res.status(404).json({ message: 'User not found' });
    }

    if (user.resetPasswordOtp === otp && user.resetPasswordExpire > Date.now()) {
        // Encrypt new password directly here if pre-save hook issue, but pre-save handles it if modified
        // However, assigning directly might trigger pre-save hashing
        user.password = newPassword;

        // Clear OTP
        user.resetPasswordOtp = undefined;
        user.resetPasswordExpire = undefined;

        await user.save();
        res.json({ message: 'Password reset successfully. You can login now.' });
    } else {
        res.status(400).json({ message: 'Invalid or expired OTP' });
    }
});

module.exports = router;
