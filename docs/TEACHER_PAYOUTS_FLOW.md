# Teacher Payouts & Accounting Flow

This document explains the automated calculation, reconciliation, and lifecycle of teacher payouts on the **PlovDev** platform. Share this with developers and administrators to understand how payouts relate to instructor balances.

---

## 1. The 60/40 Revenue Split

Every time a student purchases a course, the revenue is split between the instructor and the platform:
* **Instructor (Teacher) Share: 60%**
  * The teacher receives **60%** of the course sale price.
  * Backend field: `teacherPayout` (e.g. `coursePrice * 0.60`).
* **Platform (Admin) Share: 40%**
  * The platform takes a **40%** commission on each sale to cover operational costs.
  * Backend field: `commission` (e.g. `coursePrice * 0.40`).

---

## 2. Key Accounting Definitions

The Admin Payouts table displays two main financial columns:
1. **Requested Amount** *(Historical Transaction Value)*:
   The specific amount of money captured and requested for withdrawal when the payout record was created.
2. **Instructor Live Balance** *(Current Account Value)*:
   The actual live balance currently owed to the teacher. This is calculated dynamically using the ledger formula:

$$\text{Live Balance} = \text{Lifetime Earnings} - \text{Lifetime Approved Payouts}$$

* **Lifetime Earnings**: The sum of all approved course sale commissions (`teacherPayout`) earned by the instructor since their account creation.
* **Lifetime Approved Payouts**: The sum of all payouts that have already been paid out and marked as `APPROVED` or `Paid`.

---

## 3. Real-Time Dynamic Payout Generation

To keep Requested Amounts aligned with Live Balances in real-time, the platform generates payout requests dynamically rather than relying on monthly scheduled cron jobs:

1. **On-Demand Auto-Generation**:
   * Whenever an instructor visits their dashboard or the admin loads the payouts panel, the backend checks for any active `PENDING` or `Processing` payout request.
   * If no active pending request exists and the instructor's unpaid balance is greater than zero (`nextExpectedPayout > 0`), the backend automatically creates a new `PENDING` request for the full unpaid balance.
2. **Live Synchronization**:
   * If a pending request already exists, the backend dynamically updates its request amount (`netPayout`) in real-time to match the instructor's live unpaid balance.
   * This ensures that any new course sales or rolled-over balances are instantly combined into a single, accurate payout request.

---

## 4. Dynamic Billing Period Date Calculation

Instead of fixed calendar month ranges (like "May 1–31"), the billing period shows the exact range of accumulated earnings:

* **Start Date**:
  * For the **First Payout**: Starts on the date the instructor registered as a teacher (`user_profiles.createdAt`).
  * For **Subsequent Payouts**: Starts on the day immediately following their last approved payout's transfer date (`paidAt`).
* **End Date**:
  * For **Approved Payouts**: Ends on the actual transfer date (`paidAt`) when the admin processed the payout.
  * For **Pending Payouts**: Ends with **`Present`** (e.g., `Jun 18, 2026 - Present`), indicating they are still accumulating earnings.

---

## 5. The Live Sync Mechanism (Rollover Logic)

Because instructors can make new sales *after* a payout request is generated, or have previously rejected payouts, the backend uses a live synchronization mechanism to prevent money from getting stuck:

* **Trigger**: When an instructor visits their payouts dashboard or the API is hit, the backend checks for any existing request with a `PENDING` or `Processing` status.
* **Reconciliation**:
  * The backend calculates the instructor's actual unpaid balance (`Lifetime Earnings` - `Lifetime Approved Payouts`).
  * If the unpaid balance is different from the `netPayout` on the pending request (e.g., due to new sales or old rejections), **the backend automatically updates the pending request amount to match the full unpaid balance**.
  * This merges any older unpaid balances and new monthly sales into a single pending payout request.

---

## 6. Examples of Status Lifecycles

### Case A: Approved Payout (e.g. Udom)
* **Initial State**: Udom has a lifetime balance of `$38.49`. A pending payout request is created for `$8.50`.
* **Action**: Admin clicks **Approve** and uploads the transfer receipt.
* **Result**:
  * Payout status becomes `APPROVED`.
  * The `$8.50` is added to `Lifetime Approved Payouts`.
  * Live Balance updates to **`$29.99`** (`$38.49 - $8.50`).

### Case B: Rejected Payout & Rollover (e.g. Mamacita)
* **Initial State**: Mamacita has a balance of `$2,045.40`. A payout request (REQ-005) is generated for `$2,045.40`.
* **Action**: Admin clicks **Reject** (e.g., due to incorrect bank details).
* **Result**:
  * Payout status becomes `REJECTED`.
  * Because it is rejected, the `$2,045.40` is **never paid out** and is **not** added to approved payouts. Her live balance remains `$2,045.40`.
* **Rollover**:
  * Mamacita makes `$1,845.27` in new sales. Her live balance grows to `$3,890.67`.
  * As soon as she logs in or accesses her payouts dashboard, the backend automatically detects that she has a positive unpaid balance and no active pending request. It dynamically creates a new `PENDING` request for her full updated balance of **`$3,890.67`**.
