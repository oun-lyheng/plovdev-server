/**
 * Returns a beautifully styled, responsive HTML email template for email verification.
 */
const getVerificationEmail = (fullName, otpCode) => {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Verify Your Email</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          background-color: #f4f6f8;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
        }
        .container {
          max-width: 600px;
          margin: 40px auto;
          background-color: #ffffff;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
          overflow: hidden;
          border: 1px solid #eef2f6;
        }
        .header {
          background: linear-gradient(135deg, #FFC107, #FFA000);
          padding: 40px 20px;
          text-align: center;
          color: #1a1a1a;
        }
        .header h1 {
          margin: 0;
          font-size: 26px;
          font-weight: 700;
          letter-spacing: 0.5px;
        }
        .content {
          padding: 40px 30px;
          color: #333333;
          line-height: 1.6;
        }
        .content h2 {
          margin-top: 0;
          font-size: 20px;
          color: #1a1a1a;
          font-weight: 600;
        }
        .content p {
          font-size: 15px;
          color: #555555;
          margin: 16px 0;
        }
        .code-box {
          background-color: #FFFDE7;
          border: 1px dashed #FFC107;
          border-radius: 8px;
          padding: 20px;
          text-align: center;
          margin: 30px 0;
        }
        .code-text {
          font-family: "Courier New", Courier, monospace;
          font-size: 36px;
          font-weight: 700;
          color: #E65100;
          letter-spacing: 6px;
          margin: 0;
        }
        .footer {
          background-color: #fafbfc;
          padding: 20px;
          text-align: center;
          border-top: 1px solid #eef2f6;
          font-size: 12px;
          color: #888888;
        }
        .footer p {
          margin: 4px 0;
        }
        .footer a {
          color: #E65100;
          text-decoration: none;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Welcome to PlovDev</h1>
        </div>
        <div class="content">
          <h2>Hello ${fullName || 'learner'},</h2>
          <p>Thank you for registering on our platform! To complete your registration and verify your account, please use the verification code below:</p>
          <div class="code-box">
            <h2 class="code-text">${otpCode}</h2>
          </div>
          <p>Please note that this code is valid for <strong>10 minutes</strong>. If you did not sign up for this account, you can safely ignore this email.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} PlovDev. All rights reserved.</p>
          <p>Need support? Contact us at <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
        </div>
      </div>
    </body>
    </html>
  `;
};

/**
 * Returns a beautifully styled, responsive HTML email template for password resets.
 */
const getResetPasswordEmail = (fullName, otpCode) => {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Reset Your Password</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          background-color: #f4f6f8;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
        }
        .container {
          max-width: 600px;
          margin: 40px auto;
          background-color: #ffffff;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
          overflow: hidden;
          border: 1px solid #eef2f6;
        }
        .header {
          background: linear-gradient(135deg, #FFC107, #FFA000);
          padding: 40px 20px;
          text-align: center;
          color: #1a1a1a;
        }
        .header h1 {
          margin: 0;
          font-size: 26px;
          font-weight: 700;
          letter-spacing: 0.5px;
        }
        .content {
          padding: 40px 30px;
          color: #333333;
          line-height: 1.6;
        }
        .content h2 {
          margin-top: 0;
          font-size: 20px;
          color: #1a1a1a;
          font-weight: 600;
        }
        .content p {
          font-size: 15px;
          color: #555555;
          margin: 16px 0;
        }
        .code-box {
          background-color: #FFFDE7;
          border: 1px dashed #FFC107;
          border-radius: 8px;
          padding: 20px;
          text-align: center;
          margin: 30px 0;
        }
        .code-text {
          font-family: "Courier New", Courier, monospace;
          font-size: 36px;
          font-weight: 700;
          color: #E65100;
          letter-spacing: 6px;
          margin: 0;
        }
        .footer {
          background-color: #fafbfc;
          padding: 20px;
          text-align: center;
          border-top: 1px solid #eef2f6;
          font-size: 12px;
          color: #888888;
        }
        .footer p {
          margin: 4px 0;
        }
        .footer a {
          color: #E65100;
          text-decoration: none;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Password Reset Request</h1>
        </div>
        <div class="content">
          <h2>Hello ${fullName || 'learner'},</h2>
          <p>We received a request to reset your password. Please use the verification code below to authorize the password reset:</p>
          <div class="code-box">
            <h2 class="code-text">${otpCode}</h2>
          </div>
          <p>This code is valid for <strong>10 minutes</strong>. If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} PlovDev. All rights reserved.</p>
          <p>Need support? Contact us at <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
        </div>
      </div>
    </body>
    </html>
  `;
};

/**
 * Returns a beautifully styled, responsive HTML email receipt for teacher payout approvals.
 */
const getPayoutReceiptEmail = (fullName, payout) => {
  const amountStr = parseFloat(payout.netPayout || 0).toFixed(2);
  const grossStr = parseFloat(payout.totalEarned || 0).toFixed(2);
  const commissionStr = parseFloat(payout.commissionDeducted || 0).toFixed(2);
  const dateStr = new Date(payout.paidAt || new Date()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Payout Receipt - PlovDev</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          background-color: #f4f6f8;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
        }
        .container {
          max-width: 600px;
          margin: 40px auto;
          background-color: #ffffff;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
          overflow: hidden;
          border: 1px solid #eef2f6;
        }
        .header {
          background: linear-gradient(135deg, #FFC107, #FFA000);
          padding: 30px 20px;
          text-align: center;
          color: #1a1a1a;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
          font-weight: 700;
        }
        .content {
          padding: 30px;
          color: #333333;
          line-height: 1.6;
        }
        .content h2 {
          margin-top: 0;
          font-size: 18px;
          color: #1a1a1a;
          font-weight: 600;
        }
        .receipt-card {
          background-color: #fcfcfd;
          border: 1px solid #eef2f6;
          border-radius: 8px;
          padding: 20px;
          margin: 20px 0;
        }
        .receipt-row {
          display: flex;
          justify-content: space-between;
          border-bottom: 1px solid #f4f6f8;
          padding: 8px 0;
          font-size: 14px;
        }
        .receipt-row:last-child {
          border-bottom: none;
          font-weight: bold;
          font-size: 16px;
          color: #E65100;
        }
        .receipt-label {
          color: #666666;
        }
        .receipt-value {
          color: #1a1a1a;
          text-align: right;
        }
        .footer {
          background-color: #fafbfc;
          padding: 20px;
          text-align: center;
          border-top: 1px solid #eef2f6;
          font-size: 12px;
          color: #888888;
        }
        .footer a {
          color: #E65100;
          text-decoration: none;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Payment Transfer Receipt</h1>
        </div>
        <div class="content">
          <h2>Hello ${fullName},</h2>
          <p>We are pleased to inform you that your payout request has been approved and processed successfully. Below are the transfer details:</p>
          
          <div class="receipt-card">
            <div class="receipt-row">
              <span class="receipt-label">Payout Request ID</span>
              <span class="receipt-value">REQ-${payout.id}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Date Transferred</span>
              <span class="receipt-value">${dateStr}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Payment Method</span>
              <span class="receipt-value">${payout.payment_method || 'ABA Bank Transfer'}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Gross Earnings</span>
              <span class="receipt-value">$${grossStr}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Commission Deducted (40%)</span>
              <span class="receipt-value">-$${commissionStr}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Net Amount Credited (60%)</span>
              <span class="receipt-value">$${amountStr}</span>
            </div>
          </div>
          
          <p>The funds should reflect in your registered payout account shortly. If you have any questions or did not receive this transfer, please contact support.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} PlovDev. All rights reserved.</p>
          <p>Support: <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
        </div>
      </div>
    </body>
    </html>
  `;
};

const getStudentPurchaseReceiptEmail = (fullName, payment, course) => {
  const amountStr = parseFloat(payment.amount || 0).toFixed(2);
  const dateStr = new Date(payment.paid_at || new Date()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Payment Receipt - PlovDev</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          background-color: #f4f6f8;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
        }
        .container {
          max-width: 600px;
          margin: 40px auto;
          background-color: #ffffff;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
          overflow: hidden;
          border: 1px solid #eef2f6;
        }
        .header {
          background: linear-gradient(135deg, #FFC107, #FFA000);
          padding: 30px 20px;
          text-align: center;
          color: #1a1a1a;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
          font-weight: 700;
        }
        .content {
          padding: 30px;
          color: #333333;
          line-height: 1.6;
        }
        .content h2 {
          margin-top: 0;
          font-size: 18px;
          color: #1a1a1a;
          font-weight: 600;
        }
        .receipt-card {
          background-color: #fcfcfd;
          border: 1px solid #eef2f6;
          border-radius: 8px;
          padding: 20px;
          margin: 20px 0;
        }
        .receipt-row {
          display: flex;
          justify-content: space-between;
          border-bottom: 1px solid #f4f6f8;
          padding: 8px 0;
          font-size: 14px;
        }
        .receipt-row:last-child {
          border-bottom: none;
          font-weight: bold;
          font-size: 16px;
          color: #E65100;
        }
        .receipt-label {
          color: #666666;
        }
        .receipt-value {
          color: #1a1a1a;
          text-align: right;
        }
        .footer {
          background-color: #fafbfc;
          padding: 20px;
          text-align: center;
          border-top: 1px solid #eef2f6;
          font-size: 12px;
          color: #888888;
        }
        .footer a {
          color: #E65100;
          text-decoration: none;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Course Purchase Receipt</h1>
        </div>
        <div class="content">
          <h2>Hello ${fullName},</h2>
          <p>Thank you for your purchase! We have successfully received your payment. Below is your receipt summary:</p>
          
          <div class="receipt-card">
            <div class="receipt-row">
              <span class="receipt-label">Transaction ID</span>
              <span class="receipt-value">${payment.transaction_id}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Date Paid</span>
              <span class="receipt-value">${dateStr}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Payment Method</span>
              <span class="receipt-value">${payment.payment_method || 'ABA PAYWAY'}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Item Purchased</span>
              <span class="receipt-value">${course.title_en}</span>
            </div>
            <div class="receipt-row">
              <span class="receipt-label">Total Amount Paid</span>
              <span class="receipt-value">$${amountStr}</span>
            </div>
          </div>
          
          <p>You can now log in to the PlovDev portal and start learning! Your course is active on your My Learning dashboard.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} PlovDev. All rights reserved.</p>
          <p>Support: <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
        </div>
      </div>
    </body>
    </html>
  `;
};

const getAdminCourseSubmissionNotificationEmail = (adminName, teacherName, courseTitle) => {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>New Course Submission - PlovDev</title>
      <style>
        body { font-family: sans-serif; background-color: #f4f6f8; padding: 20px; }
        .container { max-width: 600px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 8px; border: 1px solid #ddd; }
        .header { background: #FFA000; color: #fff; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 20px; line-height: 1.6; color: #333; }
        .footer { text-align: center; font-size: 12px; color: #777; margin-top: 20px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header"><h2>New Course Submitted for Review</h2></div>
        <div class="content">
          <p>Hello ${adminName},</p>
          <p>The instructor <strong>${teacherName}</strong> has submitted a new course for review:</p>
          <p><strong>Course Title:</strong> ${courseTitle}</p>
          <p>Please log in to the Admin Dashboard to review and approve/reject this course submission.</p>
        </div>
        <div class="footer"><p>© PlovDev Admin Portal</p></div>
      </div>
    </body>
    </html>
  `;
};

const getAdminPayoutRequestNotificationEmail = (adminName, teacherName, amount) => {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>New Payout Request - PlovDev</title>
      <style>
        body { font-family: sans-serif; background-color: #f4f6f8; padding: 20px; }
        .container { max-width: 600px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 8px; border: 1px solid #ddd; }
        .header { background: #FFA000; color: #fff; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 20px; line-height: 1.6; color: #333; }
        .footer { text-align: center; font-size: 12px; color: #777; margin-top: 20px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header"><h2>New Teacher Payout Request</h2></div>
        <div class="content">
          <p>Hello ${adminName},</p>
          <p>The instructor <strong>${teacherName}</strong> has requested a payout:</p>
          <p><strong>Net Amount:</strong> $${parseFloat(amount).toFixed(2)}</p>
          <p>Please log in to the Admin Dashboard to review the request and complete the bank transfer.</p>
        </div>
        <div class="footer"><p>© PlovDev Admin Portal</p></div>
      </div>
    </body>
    </html>
  `;
};

module.exports = {
  getVerificationEmail,
  getResetPasswordEmail,
  getPayoutReceiptEmail,
  getStudentPurchaseReceiptEmail,
  getAdminCourseSubmissionNotificationEmail,
  getAdminPayoutRequestNotificationEmail
};
