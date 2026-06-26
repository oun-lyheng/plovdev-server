# PlovDev Backend API Server

This is the backend server for the PlovDev Platform, built using Node.js, Express, and Sequelize ORM with PostgreSQL.

---

## Getting Started

### Prerequisites
*   Node.js: v18+ is recommended.
*   PostgreSQL: Ensure you have a running PostgreSQL database instance.
*   Cloudinary Account: For storing user profile pictures, course covers, and payment receipts.
*   SMTP Credentials: For sending email OTP validation codes (e.g., Gmail App Passwords).

### Installation and Setup

1.  **Install dependencies**:
    ```bash
    npm install
    ```

2.  **Environment Variables**:
    Copy the sample configuration file to create your local .env:
    ```bash
    cp .env.example .env
    ```
    Open the .env file and populate it with your database credentials, API secrets, and mailer keys. (See the Environment Variables section below for details).

3.  **Run Migrations**:
    Apply the database schema changes locally:
    ```bash
    npm run migrate
    ```

4.  **Start Development Server**:
    Run the server in development mode (with hot-reloading via nodemon):
    ```bash
    npm run dev
    ```
    *The server runs on http://localhost:5000 by default.*

---

## Database Management (Sequelize CLI)

The project uses Sequelize Migrations to manage changes to the database schema. Ensure you run these from the plovdev-backend directory.

*   **Apply all pending migrations**:
    ```bash
    npm run migrate
    ```
*   **Revert the last migration**:
    ```bash
    npm run migrate:undo
    ```
*   **Revert all migrations**:
    ```bash
    npm run migrate:undo:all
    ```
*   **Check migration status**:
    ```bash
    npm run migrate:status
    ```

---

## Environment Variables

The application relies on the following configurations in your .env file:

| Category | Key | Description |
| :--- | :--- | :--- |
| **Database** | `DB_USER` | PostgreSQL username |
| | `DB_PASSWORD` | PostgreSQL password |
| | `DB_NAME` | Name of the database |
| | `DB_HOST` | Database host (e.g., `127.0.0.1` or AWS endpoint) |
| | `DB_PORT` | Database port (typically `5432`) |
| | `DB_SSL` | Set to `true` if connecting with SSL (e.g., Render or AWS RDS) |
| **Email (OTP)** | `EMAIL_USER` | The email address sending out OTP validation codes |
| | `EMAIL_PASSWORD` | The SMTP password or Gmail App Password |
| **JWT** | `JWT_SECRET` | Secret key used to sign Access Tokens |
| | `JWT_EXPIRES_IN` | Life-span of the Access Token (default: `15m`) |
| **Refresh Token**| `JWT_REFRESH_SECRET` | Secret key used to sign Refresh Tokens |
| | `JWT_REFRESH_EXPIRES_IN` | Life-span of the Refresh Token (default: `7d`) |
| **Password Reset**| `JWT_RESET_SECRET` | Secret key used for password-reset tokens |
| **Cloudinary** | `CLOUDINARY_NAME` | Cloudinary cloud name |
| | `CLOUDINARY_API_KEY` | Cloudinary API Key |
| | `CLOUDINARY_API_SECRET` | Cloudinary API Secret |
| **Google OAuth** | `GOOGLE_CLIENT_ID` | Client ID from the Google Developer Console |
| | `GOOGLE_CLIENT_SECRET` | Client Secret from the Google Developer Console |
| | `GOOGLE_CALLBACK_URL` | Redirect OAuth handler (e.g., `/api/auth/google/callback`) |
| **App Settings** | `NODE_ENV` | Mode (`development`, `production`, `test`) |
| | `PORT` | Listening port for the application (default: `5000`) |
| **CORS / Domain**| `FRONTEND_URL` | Allowed origin for frontend clients (e.g. `http://localhost:5173`) |
| | `NGROK_URL` | Optional Ngrok URL for testing Telegram Webhooks locally |
| **ABA PayWay** | `ABA_PAYWAY_MERCHANT_ID`| Merchant ID provided by ABA Bank |
| | `ABA_PAYWAY_BASE_URL` | ABA Sandbox or Production base URL |
| | `ABA_PAYWAY_API_KEY` | Secret Key used to generate transaction hashes |
| **Telegram Bot** | `TELEGRAM_BOT_TOKEN` | Token provided by BotFather |
| | `TELEGRAM_WEBHOOK_URL`| Destination endpoint for job parsing alerts |
| **Backblaze B2** | `B2_KEY_ID` | Backblaze B2 Application Key ID |
| | `B2_APPLICATION_KEY` | Backblaze B2 Application Key |
| | `B2_BUCKET_NAME` | Backblaze B2 bucket name |
| | `B2_REGION` | Backblaze B2 bucket region (e.g., `eu-central-003`) |
| | `B2_CDN_URL` | Optional custom CDN domain for serving files (e.g., `https://videos.plovdev.site`) |
| **PM2 Plus** | `PM2_PUBLIC_KEY` | Keymetrics monitoring public key (optional) |
| | `PM2_SECRET_KEY` | Keymetrics monitoring private key (optional) |

---

## Available Scripts

The following scripts are configured in package.json:

*   `npm start`: Runs the server directly using Node (`node server.js`).
*   `npm run dev`: Starts the server with `nodemon` for active local development.
*   `npm run prod:start`: Launches the server in production cluster mode using PM2 (`pm2-runtime ecosystem.config.js`).
*   `npm test`: Runs test suite (currently prints a placeholder success output).
*   `npm run migrate`: Helper to execute Sequelize DB migrations.
*   `npm run migrate:undo`: Helper to rollback the last migration.
*   `npm run migrate:undo:all`: Rollback all database migrations.
*   `npm run migrate:status`: Inspect the status of migrations.

---

## API Documentation (Swagger)

The project includes built-in API documentation served at `/api-docs`.

*   **View API Docs**: Launch the application locally and visit `http://localhost:5000/api-docs`.
*   **Regenerate Swagger JSON**: If you add new routes or update parameters, regenerate the static `swagger-output.json` file by running:
    ```bash
    node swagger.js
    ```
    This script parses `server.js` and creates the JSON specification consumed by the UI.

---

## PM2 Cluster and Production Monitoring

Production processes are managed using PM2, governed by `ecosystem.config.js`.

*   **Cluster Mode**: Dynamically scales backend instances across all available CPU cores (`instances: 'max'`) for high availability.
*   **Graceful Shutdown**: Employs a `kill_timeout` of `5000ms` to let in-flight HTTP requests complete before recycling processes.
*   **Memory Threshold**: Automatically recycles processes that consume more than `512MB` of memory to prevent leaks.
*   **Logs**: Writes output and error logs to `./logs/pm2-out.log` and `./logs/pm2-error.log` respectively.

To run PM2 locally for testing production behavior:
```bash
# Start cluster
npx pm2 start ecosystem.config.js

# Monitor live
npx pm2 monit

# Stop all processes
npx pm2 delete all
```

---

## GitLab CI/CD Pipeline

A complete CI/CD configuration is located at `.gitlab-ci.yml`.

### Deployment Requirements:
1.  **Runner**: A self-hosted GitLab Runner running on the target AWS EC2 instance.
2.  **Tag**: The runner must be tagged with `production`.
3.  **Environment File**: The `.env` file must be present on the target server in `/home/ubuntu/plovdev-backend` before deploying.
4.  **Setup Scripts**: If setting up a new server or runner, use the scripts inside the `scripts/` folder:
    *   `scripts/ec2-setup.sh`: Installs Node.js, Nginx, PostgreSQL client, PM2, and configures permissions.
    *   `scripts/gitlab-runner-setup.sh`: Automatically downloads, installs, and registers a GitLab Runner on the host.

### Pipeline Stages:
*   **Build**: Performs a fresh install of npm dependencies and verifies builds.
*   **Test**: Runs the backend test suite.
*   **Deploy**: Rsyncs codebase files to the production directory `/home/ubuntu/plovdev-backend` (excluding Git and logs), installs production dependencies, runs Sequelize database migrations, and issues zero-downtime hot-reload commands to PM2 (`pm2 reload ecosystem.config.js`).
