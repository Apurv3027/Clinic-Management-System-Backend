# Server - Backend Application

This is the backend server for the Silver Stellar application, built with **Node.js** and **Express**. It powers the application's RESTful API, handling authentication, database operations, and business logic.

## Project Description

The server manages the core data flow and business rules, including:
- **Authentication & Security**: JWT-based authentication with role-based access control (Admin, Doctor, Patient) and password hashing via BcryptJS.
- **Database**: Schemas and models defined using Mongoose for MongoDB.
- **Email Services**: Automated emails for registration, account activation, and status updates using Nodemailer.
- **API Endpoints**: Structured routes for admins, doctors, and user interactions.

## Technologies Used

- **Runtime**: [Node.js](https://nodejs.org/)
- **Framework**: [Express.js](https://expressjs.com/)
- **Database**: [MongoDB](https://www.mongodb.com/) (NoSQL) with [Mongoose](https://mongoosejs.com/) ODM
- **Authentication**: [JsonWebToken (JWT)](https://jwt.io/) & [BcryptJS](https://www.npmjs.com/package/bcryptjs)
- **Email**: [Nodemailer](https://nodemailer.com/)
- **Utilities**:
    - [Dotenv](https://www.npmjs.com/package/dotenv) (Environment config)
    - [Cors](https://www.npmjs.com/package/cors) (Cross-Origin Resource Sharing)

## Installation

1.  Navigate to the server directory:
    ```bash
    cd server
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

3.  **Environment Variables**:
    Create a `.env` file in the `server` root with the following keys:
    ```env
    PORT=4000
    MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/<dbname>
    JWT_SECRET=your_secure_jwt_secret
    EMAIL_USER=your_email@example.com
    EMAIL_PASS=your_email_app_password
    ADMIN_EMAIL=admin@example.com
    ```

## Usage

### Production Start
To start the server using Node:
```bash
npm start
```

### Development Mode
To start the server with **Nodemon** (auto-restart on changes):
```bash
npm run server
```

### Database Seeding
To populate the database with initial/test data (ensure `seeder.js` is set up):
```bash
npm run seed
```

## API Structure

The API is organized into specific route modules:
-   `/api/auth`: Login, registration, and password management.
-   `/api/admin`: Admin-specific actions (manage doctors, view stats).
-   `/api/doctor`: Doctor-specific actions (profile, availability).
-   `/api/user`: Common user actions/patient data access.
