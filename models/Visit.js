const mongoose = require('mongoose');

const visitSchema = new mongoose.Schema({
    patientId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Patient',
    },
    doctorId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Doctor',
    },
    visitDate: {
        type: Date,
        default: Date.now,
    },
    description: {
        type: String, // Symptoms / Diagnosis
        required: true,
    },
    medicines: [{
        name: { type: String, required: true },
        _id: false // Disable _id for subdocument
    }],
    amount: {
        type: Number,
        required: true,
    },
    paymentMode: {
        type: String,
        enum: ['Cash', 'UPI'],
        default: 'Cash',
    }
}, { timestamps: true });

module.exports = mongoose.model('Visit', visitSchema);
