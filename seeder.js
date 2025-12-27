const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Admin = require('./models/Admin');
const Doctor = require('./models/Doctor');
const Patient = require('./models/Patient');
const Visit = require('./models/Visit');
const connectDB = require('./config/db');

dotenv.config();
connectDB();

const importData = async () => {
    try {
        await Admin.deleteMany();
        await Doctor.deleteMany();
        await Patient.deleteMany();
        await Visit.deleteMany();

        console.log('Data Destroyed...');

        // Create Admin
        await Admin.create({
            email: 'admin@gmail.com',
            password: 'Admin@123'
        });

        console.log('Data Imported!');
        process.exit();
    } catch (error) {
        console.error(`${error}`);
        process.exit(1);
    }
};

if (process.argv[2] === '-d') {
    // destroyData(); // Not implemented separately here
} else {
    importData();
}
