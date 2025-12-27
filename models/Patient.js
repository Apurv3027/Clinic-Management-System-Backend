const mongoose = require('mongoose');

const patientSchema = new mongoose.Schema({
    doctorId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Doctor',
    },
    name: {
        type: String,
        required: true,
    },
    mobile: {
        type: String,
        required: false,
    },
    address: {
        type: String,
        required: false,
    },
    age: {
        type: Number,
        required: true,
    },
    gender: {
        type: String,
        enum: ['Male', 'Female'],
        required: true,
    },
    image: {
        type: String, // Base64 string or URL
        default: ''
    }
}, { timestamps: true });

module.exports = mongoose.model('Patient', patientSchema);
