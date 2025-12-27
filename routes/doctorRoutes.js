const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit'); // Import Visit Model
const { protect, doctorOnly } = require('../middleware/authMiddleware');
const sendEmail = require('../utils/sendEmail');

// Generate Token
const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

// @desc    Auth Doctor & get token
// @route   POST /api/doctor/login
router.post('/apply', async (req, res) => {
    try {
        const { name, email, mobile, password } = req.body;

        if (!name || !email || !mobile || !password) {
            return res.status(400).json({ message: 'All fields are required' });
        }

        const doctorExists = await Doctor.findOne({ email });

        if (doctorExists) {
            return res.status(400).json({ message: 'Doctor with this email already exists' });
        }

        const doctor = await Doctor.create({
            name,
            email,
            mobile,
            password,
            status: 'pending',
            isActive: true
        });

        if (doctor) {
            res.status(201).json({
                _id: doctor._id,
                name: doctor.name,
                email: doctor.email,
                status: doctor.status,
                message: 'Application submitted successfully. Please wait for admin approval.',
            });
        } else {
            res.status(400).json({ message: 'Invalid doctor data' });
        }
    } catch (error) {
        console.error("Registration Error:", error);
        res.status(500).json({ message: 'Server Error: ' + error.message });
    }
});

// @desc    Auth Doctor & get token
// @route   POST /api/doctor/login
// @desc    Request Account Activation
// @route   POST /api/doctor/request-activation
router.post('/request-activation', protect, async (req, res) => {
    try {
        const doctor = req.doctor;
        if (!doctor) return res.status(404).json({ message: 'Doctor not found' });

        // Send email to Admin
        await sendEmail({
            email: process.env.ADMIN_EMAIL || process.env.EMAIL_USER,
            subject: `Action Required: Doctor Activation Request - ${doctor.name}`,
            message: `Doctor ${doctor.name} (${doctor.email}) has requested account activation.\n\nPlease login to the admin panel to review and activate their account.`,
            html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                <div style="background-color: #4A90E2; padding: 20px; color: white; text-align: center;">
                    <h2 style="margin: 0;">Account Activation Request</h2>
                </div>
                <div style="padding: 20px; background-color: #f9f9f9;">
                    <p style="font-size: 16px; color: #333;">Hello Admin,</p>
                    <p style="font-size: 16px; color: #333;"><strong>Dr. ${doctor.name}</strong> has requested to reactivate their account.</p>
                    <div style="background-color: #white; padding: 15px; border-radius: 5px; border: 1px solid #ddd; margin: 20px 0;">
                        <p style="margin: 5px 0;"><strong>Name:</strong> ${doctor.name}</p>
                        <p style="margin: 5px 0;"><strong>Email:</strong> ${doctor.email}</p>
                        <p style="margin: 5px 0;"><strong>Status:</strong> Pending Activation</p>
                    </div>
                    <p style="font-size: 16px; color: #333;">Please login to the admin dashboard to review and take action.</p>
                    <div style="text-align: center; margin-top: 30px;">
                        <a href="http://localhost:5173/admin/doctors" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">Go to Admin Panel</a>
                    </div>
                </div>
                <div style="background-color: #eeeeee; padding: 10px; text-align: center; font-size: 12px; color: #777;">
                    &copy; ${new Date().getFullYear()} Clinic Management System
                </div>
            </div>
            `,
            replyTo: doctor.email,
            from: doctor.email
        });
        res.json({ message: 'Activation request sent to admin successfully.' });
    } catch (error) {
        console.error("Activation Request Error:", error);
        res.status(500).json({ message: 'Failed to send request.' });
    }
});

router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const doctor = await Doctor.findOne({ email });

    if (doctor && (await doctor.matchPassword(password))) {
        // Allow login even if inactive, frontend handles redirection
        // if (!doctor.isActive) return res.status(401).json({ message: 'Account deactivated.' });

        res.json({
            _id: doctor._id,
            name: doctor.name,
            email: doctor.email,
            isActive: doctor.isActive, // Send this field
            role: 'doctor', // Ensure role is sent
            token: generateToken(doctor._id, 'doctor'),
        });
    } else {
        res.status(401).json({ message: 'Invalid credentials' });
    }
});

// ================= PATIENT PROFILE ROUTES =================

// @desc    Add or Update Patient Profile
// @route   POST /api/doctor/patients
router.post('/patients', protect, doctorOnly, async (req, res) => {
    const { name, mobile, age, gender, image } = req.body;

    // Check if patient exists for this doctor (by mobile)
    let patient = await Patient.findOne({ mobile, doctorId: req.doctor._id });

    if (patient) {
        // Update existing details if changed
        patient.name = name;
        patient.age = age;
        patient.gender = gender;
        if (image) patient.image = image; // Update image if provided
        await patient.save();
        return res.json(patient);
    }

    // Create new patient
    patient = new Patient({
        doctorId: req.doctor._id,
        name,
        mobile,
        age,
        gender,
        image: image || ''
    });
    const createdPatient = await patient.save();
    res.status(201).json(createdPatient);
});

// @desc    Get All Patients
// @route   GET /api/doctor/patients
router.get('/patients', protect, doctorOnly, async (req, res) => {
    const patients = await Patient.find({ doctorId: req.doctor._id }).sort({ createdAt: -1 });
    res.json(patients);
});

// @desc    Update Patient Profile (Specific ID)
// @route   PUT /api/doctor/patients/:id
router.put('/patients/:id', protect, doctorOnly, async (req, res) => {
    const { name, mobile, age, gender, image } = req.body;

    const patient = await Patient.findOne({ _id: req.params.id, doctorId: req.doctor._id });

    if (patient) {
        patient.name = name || patient.name;
        patient.mobile = mobile || patient.mobile;
        patient.age = age || patient.age;
        patient.gender = gender || patient.gender;
        if (image !== undefined) patient.image = image; // Allow clearing image if empty string sent? Or just update. 

        const updatedPatient = await patient.save();
        res.json(updatedPatient);
    } else {
        res.status(404).json({ message: 'Patient not found' });
    }
});

// @desc    Search Patients
// @route   GET /api/doctor/search
router.get('/search', protect, doctorOnly, async (req, res) => {
    const keyword = req.query.keyword;
    if (!keyword) return res.json([]);

    const patients = await Patient.find({
        doctorId: req.doctor._id,
        $or: [
            { name: { $regex: keyword, $options: 'i' } },
            { mobile: { $regex: keyword, $options: 'i' } }
        ]
    }).limit(10);
    res.json(patients);
});

// ================= VISIT ROUTES =================

// @desc    Add New Visit
// @route   POST /api/doctor/visits
router.post('/visits', protect, doctorOnly, async (req, res) => {
    const { patientId, description, medicines, amount, paymentMode } = req.body;

    const patient = await Patient.findById(patientId);
    if (!patient || patient.doctorId.toString() !== req.doctor._id.toString()) {
        return res.status(404).json({ message: 'Patient not found' });
    }

    const visit = new Visit({
        patientId,
        doctorId: req.doctor._id,
        description,
        medicines,
        amount,
        paymentMode
    });

    const createdVisit = await visit.save();
    res.status(201).json(createdVisit);
});

// @desc    Get All Visits (Recent History)
// @route   GET /api/doctor/visits
router.get('/visits', protect, doctorOnly, async (req, res) => {
    // Populate patient details
    const visits = await Visit.find({ doctorId: req.doctor._id })
        .populate('patientId', 'name mobile age gender')
        .sort({ visitDate: -1 }); // Newest first
    res.json(visits);
});

// @desc    Get Specific Patient History
// @route   GET /api/doctor/patients/:id/history
router.get('/patients/:id/history', protect, doctorOnly, async (req, res) => {
    const visits = await Visit.find({
        doctorId: req.doctor._id,
        patientId: req.params.id
    }).sort({ visitDate: -1 });
    res.json(visits);
});

// ================= DASHBOARD ROUTE =================

// @desc    Get Doctor Dashboard Stats
// @route   GET /api/doctor/dashboard
router.get('/dashboard', protect, doctorOnly, async (req, res) => {
    const doctorId = req.doctor._id;

    // 1. Total Patients (Unique Profiles)
    const totalPatients = await Patient.countDocuments({ doctorId });

    // 3. Earnings Calculations
    let monthlyEarnings = {}; // Format: "YYYY-MM": amount
    let yearlyEarnings = {};  // Format: "YYYY": amount
    let paymentModeStats = { Cash: 0, UPI: 0 };
    let monthlyPaymentMode = {}; // Format: "YYYY-MM": { Cash: 0, UPI: 0 }

    const allVisits = await Visit.find({ doctorId });

    allVisits.forEach(visit => {
        const amount = visit.amount || 0;
        const date = new Date(visit.visitDate);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const yearKey = `${date.getFullYear()}`;
        const mode = visit.paymentMode || 'Cash';

        // Monthly
        if (!monthlyEarnings[monthKey]) monthlyEarnings[monthKey] = 0;
        monthlyEarnings[monthKey] += amount;

        // Yearly
        if (!yearlyEarnings[yearKey]) yearlyEarnings[yearKey] = 0;
        yearlyEarnings[yearKey] += amount;

        // Payment Mode Global
        if (paymentModeStats[mode] !== undefined) {
            paymentModeStats[mode] += amount;
        }

        // Payment Mode Monthly
        if (!monthlyPaymentMode[monthKey]) monthlyPaymentMode[monthKey] = { Cash: 0, UPI: 0 };
        if (monthlyPaymentMode[monthKey][mode] !== undefined) {
            monthlyPaymentMode[monthKey][mode] += amount;
        }
    });

    // 4. Today's Stats
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todaysVisits = allVisits.filter(v => new Date(v.visitDate) >= startOfDay);
    const todaysPatients = todaysVisits.length;
    const todaysEarnings = todaysVisits.reduce((acc, v) => acc + v.amount, 0);

    // 5. Current Month Total (Simple)
    const currentMonthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const currentMonthEarnings = monthlyEarnings[currentMonthKey] || 0;

    res.json({
        totalPatients,
        todaysPatients,
        todaysEarnings,
        monthlyEarnings: currentMonthEarnings, // Keep existing field compatible for simple cards
        totalEarnings: allVisits.reduce((acc, v) => acc + v.amount, 0), // Added total earnings

        // Detailed Stats for Reports
        stats: {
            monthlyEarnings,
            yearlyEarnings,
            paymentModeStats,
            monthlyPaymentMode
        },

        last7DaysStats: await getLast7DaysStats(doctorId),
        recentVisits: await Visit.find({ doctorId })
            .sort({ visitDate: -1 })
            .limit(5)
            .populate('patientId', 'name'),
        paymentModeStats: Object.keys(paymentModeStats).map(key => ({ name: key, value: paymentModeStats[key] })) // Keep existing format for pie chart
    });
});

// Helper to get last 7 days stats
async function getLast7DaysStats(doctorId) {
    const dates = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push(d.toISOString().split('T')[0]);
    }

    const stats = await Promise.all(dates.map(async (date) => {
        const start = new Date(date);
        start.setHours(0, 0, 0, 0);
        const end = new Date(date);
        end.setHours(23, 59, 59, 999);

        const count = await Visit.countDocuments({
            doctorId,
            visitDate: { $gte: start, $lte: end }
        });

        return { date: date.slice(5), count }; // Return "MM-DD"
    }));

    return stats;
}

// Helper for Payment Mode Stats
async function getPaymentModeStats(doctorId) {
    const stats = await Visit.aggregate([
        { $match: { doctorId: doctorId } },
        {
            $group: {
                _id: "$paymentMode",
                count: { $sum: 1 },
                amount: { $sum: "$amount" }
            }
        }
    ]);

    // Format for frontend graph
    // Ensure all modes are present even if 0
    const modes = ['Cash', 'UPI'];
    return modes.map(mode => {
        const found = stats.find(s => s._id === mode);
        return {
            name: mode,
            value: found ? found.count : 0,
            amount: found ? found.amount : 0
        };
    });
}

// ================= SETTINGS ROUTES =================

// @desc    Get Doctor Profile
// @route   GET /api/doctor/profile
// @access  Private (Doctor)
router.get('/profile', protect, doctorOnly, async (req, res) => {
    const doctor = await Doctor.findById(req.doctor._id);
    if (doctor) {
        res.json({
            _id: doctor._id,
            name: doctor.name,
            email: doctor.email,
            mobile: doctor.mobile,
            status: doctor.status,
            createdAt: doctor.createdAt
        });
    } else {
        res.status(404).json({ message: 'Doctor not found' });
    }
});

// @desc    Update Doctor Profile
// @route   PUT /api/doctor/profile
// @access  Private (Doctor)
router.put('/profile', protect, doctorOnly, async (req, res) => {
    const doctor = await Doctor.findById(req.doctor._id);

    if (doctor) {
        doctor.name = req.body.name || doctor.name;
        doctor.mobile = req.body.mobile || doctor.mobile;

        if (req.body.email && req.body.email !== doctor.email) {
            const emailExists = await Doctor.findOne({ email: req.body.email });
            if (emailExists) {
                return res.status(400).json({ message: 'Email already exists' });
            }
            doctor.email = req.body.email;
        }

        const updatedDoctor = await doctor.save();
        res.json({
            _id: updatedDoctor._id,
            name: updatedDoctor.name,
            email: updatedDoctor.email,
            mobile: updatedDoctor.mobile,
            role: 'doctor',
            status: updatedDoctor.status,
            token: generateToken(updatedDoctor._id, 'doctor'),
        });
    } else {
        res.status(404).json({ message: 'Doctor not found' });
    }
});

// @desc    Change Password
// @route   PUT /api/doctor/change-password
// @access  Private (Doctor)
router.put('/change-password', protect, doctorOnly, async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    const doctor = await Doctor.findById(req.doctor._id);

    if (doctor && (await doctor.matchPassword(currentPassword))) {
        doctor.password = newPassword;
        await doctor.save();
        res.json({ message: 'Password updated successfully' });
    } else {
        res.status(400).json({ message: 'Invalid current password' });
    }
});

module.exports = router;
