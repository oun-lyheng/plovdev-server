# Admin Notification System

This document outlines the architecture, data schema, event triggers, and synchronization design of the Admin Notification System on PlovDev.

---

## 1. System Overview

The Admin Notification System provides a real-time audit trail and dashboard alert manager for administrative actions. It operates using:
- **Database Persistence**: Stores all historical actions in the `admin_notifications` table.
- **Real-time WebSockets**: Broadcasts events instantly to active admin sessions via Socket.io.
- **Global Page Sync**: Implements a browser event-based synchronization model (`admin_notifications_updated`) to keep notification counts aligned across the Sidebar, Bell dropdown, and log details.
- **Email Notifications**: Triggers HTML email notifications matching the platform's custom style for key review actions.

```mermaid
sequenceDiagram
    participant User/System
    participant Controller
    participant Database
    participant SocketServer
    participant AdminClient

    User/System->>Controller: Triggers Action (e.g. Purchase, Submission)
    Controller->>Database: Create notification record inside transaction
    Database-->>Controller: Commit OK
    Controller->>SocketServer: Emit "new_admin_notification" (setImmediate)
    SocketServer->>AdminClient: Broadcast socket event in "admins" room
    AdminClient-->>AdminClient: Render Toast, increment Sidebar & Bell counts
```

---

## 2. Event Triggers & Actions

The system logs and tracks the following actions, redirecting the admin to the appropriate page when reviewed:

| Event Type | Source Controller | Target Redirect Path | Trigger Condition |
| :--- | :--- | :--- | :--- |
| **New Student Enrollment** | `Payments.controller.js` | `/admin/payments` | Student purchase is `APPROVED` (Stripe/Payway) |
| **Course Review Request** | `Course.controller.js` | `/admin/courses/:courseId/review` | Teacher submits a course for publication |
| **Instructor Application** | `Instructor.controller.js` | `/admin/users/:userId` | User sets payout info & requests verification |
| **Job Submission** | `JobListing.controller.js` | `/admin/jobs` | Recruiter submits a job opening for review |
| **Teacher Payout** | `payoutCron.js` | `/admin/payouts` | Monthly cron generates payout transactions |

---

## 3. Database Schema

The notification schema is defined in the `admin_notifications` model:

| Column | Type | Nullable | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | No | Auto-increment primary key. |
| `title` | `STRING` | No | Short title of the event (e.g., "New Student Enrollment"). |
| `message` | `TEXT` | No | Detailed description of the action. |
| `is_read` | `BOOLEAN` | No | Status of the notification (defaults to `false`). |
| `courseId` | `INTEGER` | Yes | Foreign key to `courses` (if resource-related). |
| `userId` | `INTEGER` | Yes | Foreign key to `Users` (if user-related). |
| `createdAt` | `DATE` | No | Timestamp of creation. |
| `updatedAt` | `DATE` | No | Timestamp of update. |

---

## 4. Real-time Synchronization Design

Because the admin layout contains multiple components reflecting unread notification counts (the **Header Bell Icon** and the **Sidebar Navigation Panel**), the system uses a custom lightweight event channel to keep them synchronized without complex state management.

### Real-Time Inflow (WebSockets)
Admins join the `"admins"` socket room upon logging in. 
- The backend emits: `new_admin_notification`
- Both the Bell and Sidebar listen to this socket event and increment their unread counter instantly.

### Action Synchronization (Browser Event)
Whenever an admin marks a single notification or all notifications as read in any view, the active component dispatches a global browser event:
```javascript
window.dispatchEvent(new Event('admin_notifications_updated'));
```
Any component listening to this event (e.g., `SidebarAdmin.jsx` or `AdminNotificationBell.jsx`) automatically triggers a reload of its unread count from the server:
```javascript
useEffect(() => {
  const handleUpdate = () => {
    loadNotifications();
  };
  window.addEventListener('admin_notifications_updated', handleUpdate);
  return () => window.removeEventListener('admin_notifications_updated', handleUpdate);
}, []);
```

---

## 5. File Registry

The system code spans the following key files:

### Backend
- **Model**: `src/models/adminnotification.js`
- **Socket Helper**: `src/utils/socket.js` (defines `sendAdminNotification`)
- **Triggers**:
  - `src/controller/Payments.controller.js`
  - `src/controller/Course.controller.js`
  - `src/controller/Instructor.controller.js`
  - `src/controller/JobListing.controller.js`
  - `src/utils/payoutCron.js`

### Frontend
- **API Helpers**: `src/services/Admin.service.js`
- **Sidebar**: `src/components/layout/SidebarAdmin.jsx`
- **Bell Dropdown**: `src/components/layout/AdminNotificationBell.jsx`
- **Audit Log Page**: `src/pages/admin/AdminNotificationsPage.jsx`
