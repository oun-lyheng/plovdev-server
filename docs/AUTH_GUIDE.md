# PlovDev Authentication & Membership Guide

This guide details the complete authentication, authorization, and member management architecture implemented in the PlovDev Backend.

---

## 1. System Architecture & Flow

The authentication system employs **JWT-based Access Tokens** for stateless authorization, paired with **Database-Backed Refresh Token Rotation (RTR)** stored in secure `httpOnly` cookies for session management. Email verification is handled out-of-band via **OTP (One-Time Password) codes**.

### Authentication Flow (Registration & Login)

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client / Frontend
    participant API as Express API Router
    participant DB as PostgreSQL (Sequelize)
    participant SMTP as Email Service (SendGrid/Nodemailer)

    %% Registration
    Note over Client, SMTP: User Registration Flow
    Client->>API: POST /auth/register (fullName, email, password)
    API->>DB: Check if email exists
    DB-->>API: Email free
    API->>SMTP: Send OTP verification code
    API->>DB: Hash password (bcrypt) & save User as unverified (is_verified = false)
    API->>DB: Save OTP code details (associated with userId)
    API-->>Client: 200 OK (Registration successful. Check email)

    %% Verification
    Note over Client, SMTP: Email Verification & Auto-Login Flow
    Client->>API: POST /auth/verify-otp (userId, code)
    API->>DB: Find active, non-expired OTP code
    DB-->>API: Code verified
    API->>DB: Update User (is_verified = true) & mark OTP as used
    API->>DB: Generate JWTs, save Refresh Token record
    API-->>Client: Set Refresh Token Cookie (httpOnly) & return Access Token

    %% Login
    Note over Client, SMTP: Login Flow (Subsequent Sessions)
    Client->>API: POST /auth/login (email, password)
    API->>DB: Find User by email
    DB-->>API: User details
    API->>API: Verify password using bcrypt.compare()
    API->>API: Check if is_verified = true
    API->>DB: Destroy expired/revoked refresh tokens & create new session
    API-->>Client: Set Refresh Token Cookie (httpOnly) & return Access Token
```

---

## 2. Core Components Reference

The authentication and member management capabilities are divided across the following core files:

### Database Models
*   [user.js](../src/models/user.js) – Defines the `Users` table (tracks credentials, provider, status flags, and roles).
*   [otp_codes.js](../src/models/otp_codes.js) – Defines the `OtpCode` table (stores verification and password-reset codes, expiration times, and usage status).
*   [refreshtokens.js](../src/models/refreshtokens.js) – Defines the `refreshTokens` table (stores cryptographically rotated refresh tokens tied to active user sessions).
*   [user_profiles.js](../src/models/user_profiles.js) – Defines the `user_profiles` table (holds bio, avatar URLs, payout data, and github links).

### Middleware & Security Guards
*   [authMiddleWare.js](../src/middlewares/authMiddleWare.js) – Contains token validation and role-based guards:
    *   `authenticateToken`: Validates incoming JWT access tokens in the `Authorization: Bearer <token>` header.
    *   `isAdmin`: Restricts route execution to users with the `"admin"` role.
    *   `isEnrolled`: Ensures a student is actively enrolled in a course before allowing course progress actions.
*   [rateLimits.js](../src/middlewares/rateLimits.js) – Contains `loginLimiter`, which restricts brute-force attempts on the login route.

### Controllers & Route Definitions
*   [Auth.route.js](../src/routes/Auth.route.js) & [Auth.controller.js](../src/controller/Auth.controller.js) – Manages registration, logins, session logging, credential rotation, and Google OAuth flows.
*   [Otp.route.js](../src/routes/Otp.route.js) & [Otp.controller.js](../src/controller/Otp.controller.js) – Handles OTP verification and resending procedures.
*   [UserProfile.route.js](../src/routes/UserProfile.route.js) & [UserProfile.controller.js](../src/controller/UserProfile.controller.js) – Manages profile updates, avatar image processing (with Cloudinary integrations), and bio records.
*   [Admin.route.js](../src/routes/Admin.route.js) – Includes administrative endpoints for user management (list, block, delete, and manually create users).

---

## 3. Detailed API Reference

For full payload descriptions, schema definitions, and response bodies, please cross-reference [FRONTEND_API_GUIDE.md](./FRONTEND_API_GUIDE.md).

### 3.1 Membership Endpoints

| Method | Endpoint | Description | Authentication Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Register new local account. Triggers OTP email. | None |
| `POST` | `/auth/verify-otp` | Verify registration OTP code & log in. | None |
| `POST` | `/auth/resend-otp` | Resend registration OTP code email. | None |
| `POST` | `/auth/login` | Login with email and password (rate limited). | None |
| `POST` | `/auth/logout` | Destroy active session and clear cookies. | None (Requires Cookie) |
| `POST` | `/auth/refreshtoken` | Rotate expired Access Token using Refresh Token. | None (Requires Cookie) |
| `GET` | `/users/me` | Fetch active user credentials and user profile. | Yes (Access Token) |
| `POST` | `/user/me/profile` | Create user profile (includes profile picture). | Yes (Access Token) |
| `PUT` | `/user/me/profile` | Update profile fields and update `fullName`. | Yes (Access Token) |
| `GET` | `/user/me/profile` | Retrieve active user's profile details. | Yes (Access Token) |
| `GET` | `/user/profile/:userId` | Publicly query any user's profile details. | None |

### 3.2 Password & Identity Recovery

| Method | Endpoint | Description | Authentication Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/change-password` | Update password for logged-in user. | Yes (Access Token) |
| `POST` | `/auth/forgot-password` | Request password reset code (sends OTP email). | None |
| `POST` | `/auth/verify-forgot-otp` | Verify reset OTP (sets a secure `resetToken` cookie). | None |
| `POST` | `/auth/reset-password` | Change password using the verified cookie token. | None (Requires Cookie) |

### 3.3 Google OAuth Federated Login

| Method | Endpoint | Description | Authentication Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/auth/google` | Initiates Google Sign-In redirect page. | None |
| `GET` | `/auth/google/callback` | Callback redirect. Authenticates user and issues tokens. | Managed by Passport |

---

## 4. Key Security Implementations

> [!IMPORTANT]
> To keep the backend secure, the codebase strictly adheres to the following paradigms:

1.  **Bcrypt Password Hashing:** 
    All passwords are run through `bcryptjs` with `10` salt rounds during registration or password change. Cleartext passwords are never saved.
2.  **HttpOnly Cookie Security:** 
    The `refreshToken` and `resetToken` cookies are set with:
    *   `httpOnly: true` — Blocks client-side JavaScript access (prevents XSS leaks).
    *   `secure: process.env.NODE_ENV === 'production'` — Enforces HTTPS transmission in production environments.
    *   `sameSite: 'lax'` — Prevents Cross-Site Request Forgery (CSRF).
3.  **Refresh Token Rotation (RTR):** 
    Each time a client asks for a new Access Token via `/auth/refreshtoken`, the active Refresh Token is deleted and replaced with a newly generated Refresh Token. This prevents token replay attacks.
4.  **Information Leak Prevention:** 
    Database queries specifically block password attributes from traveling to clients using Sequelize attributes filters:
    ```javascript
    attributes: { exclude: ["password"] }
    ```
5.  **Brute-Force Rate Limiting:** 
    The `/auth/login` endpoint is rate-limited using `express-rate-limit` to prevent brute-force automated login attacks.

---

## 5. Developer Guide & Maintenance

### 5.1 Activating Member Suspension / Blocking Logic
While the database holds `is_active` and `is_blocked` flags for every user, the login check is currently commented out in the login controller. 

To enforce suspension policies (e.g. block suspended users from logging in):
1.  Open [Auth.controller.js](../src/controller/Auth.controller.js)
2.  Locate lines 109–111 inside the `login` function.
3.  Uncomment the validation block:
    ```javascript
    // Verify suspension status
    if (!user.is_active || user.is_blocked) {
      return res.status(403).json({ message: "Your account has been suspended!" });
    }
    ```

### 5.2 Modifying Password Validation Rules
Password complexity requirements are enforced using the `validator` package. To adjust criteria, modify the parameter object inside `validator.isStrongPassword()` inside the registration (`register`), password change (`changePassword`), and password reset (`resetPassword`) functions:
```javascript
validator.isStrongPassword(password, {
  minLength: 8,      // Minimum length of password
  minUppercase: 0,   // Change to 1 if uppercase characters are required
  minLowercase: 0,   
  minNumbers: 0,     
  minSymbols: 0,     
});
```
