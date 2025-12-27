const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        // Connection string for local MongoDB
        // We are using 'clinic_management' as the database name
        const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/clinic_management', {
            // These options are no longer needed in Mongoose 6+ but good to know for old tutorials
            // useNewUrlParser: true,
            // useUnifiedTopology: true,
        });

        console.log(`MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(`Error: ${error.message}`);
        process.exit(1); // Exit process with failure
    }
};

module.exports = connectDB;
