const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const { protect, adminOnly } = require('../middleware/authMiddleware');

// Generate JWT Token
const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

// @desc    Auth Admin & get token
// @route   POST /api/admin/login
router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email });

    if (admin && (await admin.matchPassword(password))) {
        res.json({
            _id: admin._id,
            email: admin.email,
            token: generateToken(admin._id, 'admin'),
        });
    } else {
        res.status(401).json({ message: 'Invalid email or password' });
    }
});

// @desc    Register a new Doctor
// @route   POST /api/admin/doctors
router.post('/doctors', protect, adminOnly, async (req, res) => {
    const { name, email, mobile, password } = req.body;
    const doctorExists = await Doctor.findOne({ email });

    if (doctorExists) return res.status(400).json({ message: 'Doctor already exists' });

    const doctor = await Doctor.create({ name, email, mobile, password });

    if (doctor) {
        res.status(201).json({
            _id: doctor._id,
            name: doctor.name,
            email: doctor.email,
            message: 'Doctor added successfully',
        });
    } else {
        res.status(400).json({ message: 'Invalid doctor data' });
    }
});

// @desc    Get all doctors
// @route   GET /api/admin/doctors
router.get('/doctors', protect, adminOnly, async (req, res) => {
    const doctors = await Doctor.find({}).select('-password');
    res.json(doctors);
});

// @desc    Update Doctor
// @route   PUT /api/admin/doctors/:id
router.put('/doctors/:id', protect, adminOnly, async (req, res) => {
    const doctor = await Doctor.findById(req.params.id);

    if (doctor) {
        doctor.name = req.body.name || doctor.name;
        doctor.email = req.body.email || doctor.email;
        doctor.mobile = req.body.mobile || doctor.mobile;
        if (req.body.isActive !== undefined) doctor.isActive = req.body.isActive;

        const updatedDoctor = await doctor.save();
        res.json({
            _id: updatedDoctor._id,
            name: updatedDoctor.name,
            email: updatedDoctor.email,
            isActive: updatedDoctor.isActive,
        });
    } else {
        res.status(404).json({ message: 'Doctor not found' });
    }
});

// @desc    Delete Doctor
// @route   DELETE /api/admin/doctors/:id
router.delete('/doctors/:id', protect, adminOnly, async (req, res) => {
    try {
        const doctor = await Doctor.findById(req.params.id);
        if (doctor) {
            // Cascading Delete: Remove all associated data
            // 1. Delete all visits/consultations for this doctor
            await Visit.deleteMany({ doctorId: req.params.id });

            // 2. Delete all patients assigned to this doctor
            await Patient.deleteMany({ doctorId: req.params.id });

            // 3. Delete the doctor
            await Doctor.deleteOne({ _id: req.params.id });

            res.json({ message: 'Doctor and all associated data (patients, visits) removed' });
        } else {
            res.status(404).json({ message: 'Doctor not found' });
        }
    } catch (error) {
        console.error("Error deleting doctor:", error);
        res.status(500).json({ message: 'Server Error during doctor deletion' });
    }
});

// @desc    Update Doctor Status (Approve/Reject)
const sendEmail = require('../utils/sendEmail');

// @desc    Update Doctor Status (Approve/Reject)
// @route   PUT /api/admin/doctors/:id/status
router.put('/doctors/:id/status', protect, adminOnly, async (req, res) => {
    try {
        const { status } = req.body; // 'approved' or 'rejected'
        console.log(`[Admin] Updating doctor ${req.params.id} status to ${status}`);

        const doctor = await Doctor.findById(req.params.id);

        if (!doctor) {
            console.log('[Admin] Doctor not found');
            return res.status(404).json({ message: 'Doctor not found' });
        }

        // Check previous status before update
        const previousStatus = doctor.status;

        if (status === 'approved') {
            doctor.status = 'approved';
            doctor.isActive = true;
            await doctor.save();
            console.log('[Admin] Doctor status saved: approved');

            // Send Email ONLY if this is the first time acceptance (i.e., transitioning from 'pending')
            // The user requested: "send mail when admin accept doctor invitation on first time"
            if (previousStatus === 'pending') {
                await sendEmail({
                    email: doctor.email,
                    subject: 'Application Accepted - Clinic Management System', // Changed subject to match context
                    html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                        <div style="background-color: #4CAF50; padding: 20px; color: white; text-align: center;">
                            <h2 style="margin: 0;">Application Accepted!</h2>
                        </div>
                        <div style="padding: 20px; background-color: #f9f9f9;">
                            <p style="font-size: 16px; color: #333;">Hello <strong>${doctor.name}</strong>,</p>
                            <p style="font-size: 16px; color: #333;">Congratulations! Your application to join the Clinic Management System has been <strong>accepted</strong>.</p>
                            <div style="background-color: white; padding: 15px; border-radius: 5px; border: 1px solid #ddd; margin: 20px 0;">
                                <p style="margin: 5px 0;"><strong>Status:</strong> Active</p>
                                <p style="margin: 5px 0;"><strong>Role:</strong> Doctor</p>
                            </div>
                            <p style="font-size: 16px; color: #333;">You can now log in to your dashboard to set up your profile and start managing appointments.</p>
                            <div style="text-align: center; margin-top: 30px;">
                                <a href="http://localhost:5173/doctor/login" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">Login to Dashboard</a>
                            </div>
                        </div>
                        <div style="background-color: #eeeeee; padding: 10px; text-align: center; font-size: 12px; color: #777;">
                            &copy; ${new Date().getFullYear()} Clinic Management System
                        </div>
                    </div>
                    `
                });
                console.log(`[Admin] Acceptance email sent to ${doctor.email}`);
            } else {
                // Reactivation Email (Inactive -> Approved)
                console.log('[Admin] Sending reactivation email (Approved from non-pending)');
                await sendEmail({
                    email: doctor.email,
                    subject: 'Account Reactivated - Clinic Management System',
                    html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                        <div style="background-color: #4CAF50; padding: 20px; color: white; text-align: center;">
                            <h2 style="margin: 0;">Account Reactivated!</h2>
                        </div>
                        <div style="padding: 20px; background-color: #f9f9f9;">
                            <p style="font-size: 16px; color: #333;">Hello <strong>${doctor.name}</strong>,</p>
                            <p style="font-size: 16px; color: #333;">We are pleased to inform you that your doctor account has been <strong>reactivated</strong> by the administrator.</p>
                            <div style="background-color: white; padding: 15px; border-radius: 5px; border: 1px solid #ddd; margin: 20px 0;">
                                <p style="margin: 5px 0;"><strong>Status:</strong> Active</p>
                                <p style="margin: 5px 0;"><strong>Role:</strong> Doctor</p>
                            </div>
                            <p style="font-size: 16px; color: #333;">You can now log in to your dashboard and resume managing your appointments.</p>
                            <div style="text-align: center; margin-top: 30px;">
                                <a href="http://localhost:5173/doctor/login" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">Login to Dashboard</a>
                            </div>
                        </div>
                        <div style="background-color: #eeeeee; padding: 10px; text-align: center; font-size: 12px; color: #777;">
                            &copy; ${new Date().getFullYear()} Clinic Management System
                        </div>
                    </div>
                    `
                });
            }

            res.json({ message: 'Doctor approved successfully' });

        } else if (status === 'rejected') {
            doctor.status = 'rejected';
            doctor.isActive = false;
            await doctor.save();

            // Send Email
            await sendEmail({
                email: doctor.email,
                subject: 'Application Status Update',
                html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #D32F2F; padding: 20px; color: white; text-align: center;">
                        <h2 style="margin: 0;">Application Rejected</h2>
                    </div>
                    <div style="padding: 20px; background-color: #f9f9f9;">
                        <p style="font-size: 16px; color: #333;">Hello <strong>${doctor.name}</strong>,</p>
                        <p style="font-size: 16px; color: #333;">We regret to inform you that your application to join the Clinic Management System has been declined at this time.</p>
                         <p style="font-size: 16px; color: #333;">If you have any questions or believe this is an error, please contact the administration.</p>
                    </div>
                     <div style="background-color: #eeeeee; padding: 10px; text-align: center; font-size: 12px; color: #777;">
                        &copy; ${new Date().getFullYear()} Clinic Management System
                    </div>
                </div>
                `
            });

            res.json({ message: 'Doctor rejected and notified' });
        } else if (status === 'inactive') {
            doctor.isActive = false;
            // Note: We might want to keep the 'approved' status flag but just set isActive=false, 
            // or introduce a new status. For now, we just set isActive=false as per existing logic.
            await doctor.save();
            console.log('[Admin] Doctor deactivated (isActive=false)');

            // Send Email needed for Inactive
            await sendEmail({
                email: doctor.email,
                subject: 'Account Deactivated - Clinic Management System',
                html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #FF9800; padding: 20px; color: white; text-align: center;">
                        <h2 style="margin: 0;">Account Deactivated</h2>
                    </div>
                    <div style="padding: 20px; background-color: #f9f9f9;">
                        <p style="font-size: 16px; color: #333;">Hello <strong>${doctor.name}</strong>,</p>
                        <p style="font-size: 16px; color: #333;">Your doctor account has been temporarily <strong>deactivated</strong> by the administrator.</p>
                        <div style="background-color: white; padding: 15px; border-radius: 5px; border: 1px solid #ddd; margin: 20px 0;">
                            <p style="margin: 5px 0;"><strong>Status:</strong> Inactive</p>
                            <p style="margin: 5px 0;"><strong>Action Required:</strong> Contact Admin</p>
                        </div>
                        <p style="font-size: 16px; color: #333;">You will not be able to access the full dashboard features until your account is reactivated.</p>
                        <p style="font-size: 16px; color: #333;">If you believe this is a mistake, please reach out to the administration directly.</p>
                    </div>
                    <div style="background-color: #eeeeee; padding: 10px; text-align: center; font-size: 12px; color: #777;">
                        &copy; ${new Date().getFullYear()} Clinic Management System
                    </div>
                </div>
                `
            });

            res.json({ message: 'Doctor deactivated and notified successfully' });
        } else {
            res.status(400).json({ message: 'Invalid status update' });
        }
    } catch (error) {
        console.error("[Admin] Update Status Error:", error);
        res.status(500).json({ message: 'Server Error: ' + error.message });
    }
});

// @desc    Get All Patients (Paginated & Filtered)
// @route   GET /api/admin/patients
router.get('/patients', protect, adminOnly, async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;
        const search = req.query.search || '';
        const doctorId = req.query.doctorId || '';

        // Build Query
        const query = {};

        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { mobile: { $regex: search, $options: 'i' } }
            ];
        }

        if (doctorId) {
            query.doctorId = doctorId;
        }

        // Fetch Data
        const patients = await Patient.find(query)
            .populate('doctorId', 'name email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Patient.countDocuments(query);

        res.json({
            patients,
            page,
            pages: Math.ceil(total / limit),
            total
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

// @desc    Get Specific Patient History (For Admin)
// @route   GET /api/admin/patients/:id/history
router.get('/patients/:id/history', protect, adminOnly, async (req, res) => {
    try {
        const visits = await Visit.find({
            patientId: req.params.id
        })
            .populate('doctorId', 'name') // Show which doctor they visited
            .sort({ visitDate: -1 });
        res.json(visits);
    } catch (error) {
        console.error("Error fetching patient history:", error);
        res.status(500).json({ message: 'Server Error' });
    }
});

// @desc    Get Admin Dashboard Stats
// @route   GET /api/admin/dashboard
router.get('/dashboard', protect, adminOnly, async (req, res) => {
    try {
        const doctorCount = await Doctor.countDocuments({});
        const patientCount = await Patient.countDocuments({});

        // Calculate total earnings from Visits
        const earningsAggregate = await Visit.aggregate([
            {
                $group: {
                    _id: null,
                    total: { $sum: "$amount" }
                }
            }
        ]);
        const totalEarnings = earningsAggregate.length > 0 ? earningsAggregate[0].total : 0;

        // --- Data for Graphs ---

        // 1. Earnings per Doctor
        const earningsByDoctor = await Visit.aggregate([
            {
                $group: {
                    _id: "$doctorId",
                    earnings: { $sum: "$amount" }
                }
            }
        ]);

        // 2. Patients per Doctor
        const patientsByDoctor = await Patient.aggregate([
            {
                $group: {
                    _id: "$doctorId",
                    count: { $sum: 1 }
                }
            }
        ]);

        // 3. Get all doctor names & statuses to map
        const doctors = await Doctor.find({}, 'name status isActive');

        // Map data together
        const graphData = doctors.map(doc => {
            const docIdStr = doc._id.toString();
            const earningsObj = earningsByDoctor.find(e => e._id.toString() === docIdStr);
            const patientsObj = patientsByDoctor.find(p => p._id.toString() === docIdStr);

            let status = doc.status || (doc.isActive ? 'approved' : 'pending');
            // If doctor is marked approved but is inactive, count as inactive
            if (doc.status === 'approved' && !doc.isActive) {
                status = 'inactive';
            }

            return {
                name: doc.name,
                Patients: patientsObj ? patientsObj.count : 0,
                Earnings: earningsObj ? earningsObj.earnings : 0,
                status
            };
        }).filter(item => item.status === 'approved');

        // Calculate Status Counts
        res.json({
            stats: {
                totalDoctors: doctorCount,
                totalPatients: patientCount,
                totalEarnings,
            },
            statusCounts: {
                approved: doctors.filter(d => (d.status === 'approved' || (!d.status && d.isActive)) && d.isActive).length,
                pending: doctors.filter(d => d.status === 'pending').length,
                inactive: doctors.filter(d => !d.isActive && d.status !== 'pending').length
            },
            graphData
        });

    } catch (error) {
        console.error("Dashboard Stats Error:", error);
        res.status(500).json({ message: 'Server Error fetching dashboard stats' });
    }
});

// @desc    Get Specific Doctor Stats & History (For Report)
// @route   GET /api/admin/doctors/:id/stats
router.get('/doctors/:id/stats', protect, adminOnly, async (req, res) => {
    try {
        const doctorId = req.params.id;
        const doctor = await Doctor.findById(doctorId).select('-password');

        if (!doctor) {
            return res.status(404).json({ message: 'Doctor not found' });
        }

        // 1. Total Patients Assigned
        const totalPatients = await Patient.countDocuments({ doctorId });

        // 2. Visits History
        const visits = await Visit.find({ doctorId }).sort({ visitDate: -1 });

        // 3. Earnings Calculations
        let totalEarnings = 0;
        let monthlyEarnings = {}; // Format: "YYYY-MM": amount
        let yearlyEarnings = {};  // Format: "YYYY": amount
        let paymentModeStats = { Cash: 0, UPI: 0 };
        let monthlyPaymentMode = {}; // Format: "YYYY-MM": { Cash: 0, UPI: 0 }

        visits.forEach(visit => {
            const amount = visit.amount || 0;
            const date = new Date(visit.visitDate);
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            const yearKey = `${date.getFullYear()}`;
            const mode = visit.paymentMode || 'Cash'; // Default to Cash if missing matching schema default

            // Total
            totalEarnings += amount;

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

        res.json({
            doctor,
            stats: {
                totalPatients,
                totalEarnings,
                monthlyEarnings,
                yearlyEarnings,
                paymentModeStats,
                monthlyPaymentMode
            },
            visits // Optional: if we want to list them in the report
        });

    } catch (error) {
        console.error("Error fetching doctor stats:", error);
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
