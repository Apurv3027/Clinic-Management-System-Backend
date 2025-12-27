const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const Doctor = require('../models/Doctor');

// Middleware to protect routes (Check if user is logged in)
const protect = async (req, res, next) => {
    let token;

    // Check if authorization header starts with Bearer
    if (
        req.headers.authorization &&
        req.headers.authorization.startsWith('Bearer')
    ) {
        try {
            // Get token from header (Format: "Bearer <token>")
            token = req.headers.authorization.split(' ')[1];

            // Verify token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            // Check if user is Admin
            if (decoded.role === 'admin') {
                req.admin = await Admin.findById(decoded.id).select('-password');
                req.userRole = 'admin';
            }
            // Check if user is Doctor
            else if (decoded.role === 'doctor') {
                req.doctor = await Doctor.findById(decoded.id).select('-password');
                req.userRole = 'doctor';
            }

            next();
        } catch (error) {
            console.error(error);
            res.status(401).json({ message: 'Not authorized, token failed' });
        }
    }

    if (!token) {
        res.status(401).json({ message: 'Not authorized, no token' });
    }
};

// Middleware to allow only Admin
const adminOnly = (req, res, next) => {
    if (req.userRole === 'admin' && req.admin) {
        next();
    } else {
        res.status(401).json({ message: 'Not authorized as an admin' });
    }
};

// Middleware to allow only Doctor
const doctorOnly = (req, res, next) => {
    if (req.userRole === 'doctor' && req.doctor) {
        if (req.doctor.isActive) {
            next();
        } else {
            res.status(401).json({ message: 'Doctor account is deactivated. Contact Admin.' });
        }
    } else {
        res.status(401).json({ message: 'Not authorized as a doctor' });
    }
};

module.exports = { protect, adminOnly, doctorOnly };
