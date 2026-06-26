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

const getPayoutReceiptEmail = (fullName, payout, billingPeriod) => {
  const amountStr = parseFloat(payout.netPayout || 0).toFixed(2);
  const netAmount = parseFloat(payout.netPayout || 0);
  const grossAmount = payout.totalEarned && parseFloat(payout.totalEarned) > 0 
    ? parseFloat(payout.totalEarned) 
    : parseFloat((netAmount / 0.60).toFixed(2));
  const commissionAmount = payout.commissionDeducted && parseFloat(payout.commissionDeducted) > 0
    ? parseFloat(payout.commissionDeducted)
    : parseFloat((grossAmount * 0.40).toFixed(2));

  const grossStr = grossAmount.toFixed(2);
  const commissionStr = commissionAmount.toFixed(2);

  const dateStr = new Date(payout.paidAt || new Date()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const receiptButton = payout.receipt_url ? `
    <div style="text-align: center; margin: 30px 0 10px 0;">
      <a href="${payout.receipt_url}" target="_blank" style="display: inline-block; background-color: #0F172A; color: #ffffff; text-decoration: none; padding: 12px 28px; font-size: 14px; font-weight: 600; border-radius: 6px; box-shadow: 0 4px 6px rgba(15, 23, 42, 0.15);">
        View Transaction Receipt
      </a>
    </div>
  ` : '';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Payout Receipt - PlovDev</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          background-color: #F8FAFC;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
        }
        .wrapper {
          width: 100%;
          background-color: #F8FAFC;
          padding: 40px 0;
        }
        .container {
          max-width: 560px;
          margin: 0 auto;
          background-color: #ffffff;
          border-radius: 8px;
          border: 1px solid #E2E8F0;
          overflow: hidden;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);
        }
        .header {
          padding: 32px 32px 20px 32px;
          text-align: center;
        }
        .logo {
          font-size: 20px;
          font-weight: 800;
          color: #0F172A;
          letter-spacing: -0.5px;
          margin-bottom: 16px;
        }
        .badge {
          display: inline-block;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: #475569;
          background-color: #F1F5F9;
          padding: 4px 10px;
          border-radius: 100px;
          margin-bottom: 12px;
        }
        .amount-display {
          margin: 8px 0;
        }
        .amount {
          font-size: 38px;
          font-weight: 800;
          color: #0F172A;
          line-height: 1;
        }
        .status-text {
          font-size: 14px;
          color: #10B981;
          font-weight: 600;
          margin-top: 6px;
        }
        .divider {
          height: 1px;
          background-color: #F1F5F9;
          margin: 24px 32px;
        }
        .content {
          padding: 0 32px;
          color: #334155;
          font-size: 14px;
          line-height: 1.6;
        }
        .content p {
          margin: 0 0 16px 0;
        }
        .meta-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 24px;
        }
        .meta-row td {
          padding: 8px 0;
          font-size: 13px;
          vertical-align: top;
        }
        .meta-label {
          color: #64748B;
          width: 130px;
          font-weight: 500;
        }
        .meta-value {
          color: #0F172A;
          font-weight: 600;
          text-align: right;
        }
        .breakdown-card {
          background-color: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 6px;
          padding: 16px;
          margin: 20px 0;
        }
        .breakdown-title {
          font-size: 12px;
          font-weight: 700;
          color: #475569;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 12px;
        }
        .breakdown-row {
          display: flex;
          justify-content: space-between;
          padding: 6px 0;
          font-size: 13px;
        }
        .breakdown-row.total {
          border-top: 1px solid #E2E8F0;
          margin-top: 8px;
          padding-top: 10px;
          font-weight: 700;
          font-size: 14px;
          color: #0F172A;
        }
        .breakdown-row.total .val {
          color: #0F172A;
        }
        .breakdown-row .lbl {
          color: #64748B;
        }
        .breakdown-row .val {
          color: #334155;
          font-weight: 600;
        }
        .footer {
          background-color: #F8FAFC;
          border-top: 1px solid #E2E8F0;
          padding: 24px 32px;
          text-align: center;
          font-size: 12px;
          color: #64748B;
          line-height: 1.5;
        }
        .footer a {
          color: #0F172A;
          text-decoration: underline;
          font-weight: 500;
        }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <div class="container">
          <div class="header">
            <div class="logo">PlovDev</div>
            <div class="badge">Official Notification</div>
            <div class="amount-display">
              <div class="amount">$${amountStr}</div>
              <div class="status-text">✓ Transferred Successfully</div>
            </div>
          </div>
          
          <div class="divider"></div>
          
          <div class="content">
            <p>Hello ${fullName},</p>
            <p>This is a formal notification that your payout has been approved and processed. The funds have been successfully transferred to your registered account.</p>
            
            <table class="meta-table">
              <tr class="meta-row">
                <td class="meta-label">Payout Request ID</td>
                <td class="meta-value">#REQ-${payout.id}</td>
              </tr>
              <tr class="meta-row">
                <td class="meta-label">Transfer Date</td>
                <td class="meta-value">${dateStr}</td>
              </tr>
              <tr class="meta-row">
                <td class="meta-label">Billing Period</td>
                <td class="meta-value">${billingPeriod || 'N/A'}</td>
              </tr>
              <tr class="meta-row">
                <td class="meta-label">Payment Method</td>
                <td class="meta-value">${payout.payment_method || 'ABA Bank'}</td>
              </tr>
            </table>

            <div class="breakdown-card">
              <div class="breakdown-title">Earnings Breakdown</div>
              <div class="breakdown-row">
                <span class="lbl">Gross Sales Revenue (100%)</span>
                <span class="val">$${grossStr}</span>
              </div>
              <div class="breakdown-row">
                <span class="lbl">Platform Commission (40%)</span>
                <span class="val">-$${commissionStr}</span>
              </div>
              <div class="breakdown-row total">
                <span class="lbl">Net Amount Paid (60%)</span>
                <span class="val">$${amountStr}</span>
              </div>
            </div>

            ${receiptButton}

            <p style="margin-top: 24px; font-size: 13px; color: #64748B;">Please allow 1-2 business days for the funds to reflect in your bank account, depending on your bank's processing times. If you have any questions, please contact our support team.</p>
          </div>
          
          <div class="footer">
            <p>© ${new Date().getFullYear()} PlovDev. All rights reserved.</p>
            <p>If you did not expect this notification, please contact <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
};

const getStudentPurchaseReceiptEmail = (fullName, payment, course) => {
  const originalPrice = parseFloat(course.original_price || 0);
  const paidPrice = parseFloat(payment.amount || 0);
  const amountStr = paidPrice.toFixed(2);
  const dateStr = new Date(payment.paid_at || new Date()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

  let discountRow = '';
  let subtotalPriceStr = amountStr;

  if (originalPrice > paidPrice) {
    const discountAmount = originalPrice - paidPrice;
    const discountPercentage = Math.round((discountAmount / originalPrice) * 100);
    subtotalPriceStr = originalPrice.toFixed(2);
    discountRow = `
      <tr>
        <td style="font-size: 14px; color: #64748b; padding-bottom: 12px; border-bottom: 1px dashed #e2e8f0;">Discounts (${discountPercentage}% off)</td>
        <td align="right" style="font-size: 14px; color: #10b981; padding-bottom: 12px; border-bottom: 1px dashed #e2e8f0; font-weight: 600;">-$${discountAmount.toFixed(2)}</td>
      </tr>
    `;
  } else {
    discountRow = `
      <tr>
        <td style="font-size: 14px; color: #64748b; padding-bottom: 12px; border-bottom: 1px dashed #e2e8f0;">Discounts</td>
        <td align="right" style="font-size: 14px; color: #10b981; padding-bottom: 12px; border-bottom: 1px dashed #e2e8f0; font-weight: 600;">-$0.00</td>
      </tr>
    `;
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Your PlovDev Purchase Receipt</title>
      <style>
        body {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          background-color: #f8fafc;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
        }
        @media only screen and (max-width: 600px) {
          .container {
            width: 100% !important;
            margin: 0 !important;
            border-radius: 0 !important;
          }
          .content {
            padding: 20px !important;
          }
          .details-table td {
            display: block !important;
            width: 100% !important;
            box-sizing: border-box !important;
            padding: 8px 0 !important;
            text-align: left !important;
          }
        }
      </style>
    </head>
    <body>
      <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; padding: 40px 0;">
        <tr>
          <td align="center">
            <table class="container" border="0" cellpadding="0" cellspacing="0" width="600" style="background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05), 0 8px 10px -6px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">
              
              <!-- HEADER BAND -->
              <tr>
                <td style="background-color: #0f172a; padding: 32px 40px; text-align: center;">
                  <table border="0" cellpadding="0" cellspacing="0" width="100%">
                    <tr>
                      <td align="center">
                        <span style="font-size: 24px; font-weight: 800; letter-spacing: -0.5px; color: #FACE1C; font-family: sans-serif;">
                          Plov<span style="color: #ffffff;">Dev</span>
                        </span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- WELCOME MESSAGE -->
              <tr>
                <td class="content" style="padding: 40px 40px 24px 40px;">
                  <h1 style="margin: 0 0 8px 0; font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
                    Thank you for your purchase!
                  </h1>
                  <p style="margin: 0; font-size: 15px; line-height: 1.6; color: #475569;">
                    Hi <strong>${fullName}</strong>, we have received your payment. Your course is now fully unlocked. You can find the order details and receipt summary below.
                  </p>
                </td>
              </tr>

              <!-- ORDER METADATA -->
              <tr>
                <td style="padding: 0 40px 24px 40px;">
                  <table class="details-table" border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 16px 0;">
                    <tr>
                      <td style="padding: 16px 0; font-size: 13px; color: #64748b; line-height: 1.5; width: 33.3%;">
                        <strong style="color: #0f172a; text-transform: uppercase; font-size: 10px; tracking-wider: 1px; display: block; margin-bottom: 2px;">Receipt No.</strong>
                        PAY-${payment.id}
                      </td>
                      <td style="padding: 16px 0; font-size: 13px; color: #64748b; line-height: 1.5; width: 33.3%;">
                        <strong style="color: #0f172a; text-transform: uppercase; font-size: 10px; tracking-wider: 1px; display: block; margin-bottom: 2px;">Date Paid</strong>
                        ${dateStr}
                      </td>
                      <td style="padding: 16px 0; font-size: 13px; color: #64748b; line-height: 1.5; width: 33.3%;">
                        <strong style="color: #0f172a; text-transform: uppercase; font-size: 10px; tracking-wider: 1px; display: block; margin-bottom: 2px;">Payment Method</strong>
                        ${payment.payment_method || 'ABA PAYWAY'}
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- ITEM DETAILS CARD -->
              <tr>
                <td style="padding: 0 40px 24px 40px;">
                  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border-radius: 12px; border: 1px solid #f1f5f9; border-collapse: collapse;">
                    <tr>
                      <td style="padding: 24px;">
                        <table border="0" cellpadding="0" cellspacing="0" width="100%">
                          <tr>
                            <td style="font-size: 16px; font-weight: 700; color: #0f172a; padding-bottom: 4px;">
                              ${course.title_en}
                            </td>
                            <td align="right" style="font-size: 16px; font-weight: 700; color: #0f172a; vertical-align: top;">
                              $${amountStr}
                            </td>
                          </tr>
                          <tr>
                            <td style="font-size: 13px; color: #64748b;">
                              Instructor: <span style="font-weight: 600; color: #475569;">${course.teacher?.fullName || 'PlovDev Teacher'}</span>
                            </td>
                            <td></td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- PAYMENT BREAKDOWN -->
              <tr>
                <td style="padding: 0 40px 32px 40px;">
                  <table border="0" cellpadding="0" cellspacing="0" width="100%">
                    <tr>
                      <td style="font-size: 14px; color: #64748b; padding-bottom: 8px;">Subtotal</td>
                      <td align="right" style="font-size: 14px; color: #475569; padding-bottom: 8px;">$${subtotalPriceStr}</td>
                    </tr>
                    ${discountRow}
                    <tr>
                      <td style="font-size: 16px; font-weight: 800; color: #0f172a; padding-top: 16px;">Total Paid</td>
                      <td align="right" style="font-size: 20px; font-weight: 800; color: #ca8a04; padding-top: 16px;">$${amountStr}</td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- CALL TO ACTION -->
              <tr>
                <td style="padding: 0 40px 40px 40px; text-align: center;">
                  <a href="${frontendUrl}/course/${course.id}/preview" target="_blank" style="display: inline-block; background-color: #FACE1C; color: #0f172a; text-decoration: none; padding: 14px 32px; font-size: 15px; font-weight: 700; border-radius: 10px; box-shadow: 0 4px 6px -1px rgba(250, 206, 28, 0.2), 0 2px 4px -1px rgba(250, 206, 28, 0.1);">
                    Start Learning Now
                  </a>
                </td>
              </tr>

              <!-- FOOTER SECTION -->
              <tr>
                <td style="background-color: #f1f5f9; padding: 32px 40px; border-top: 1px solid #e2e8f0; text-align: center;">
                  <p style="margin: 0 0 8px 0; font-size: 13px; color: #475569; line-height: 1.5;">
                    If you have any questions or did not authorize this purchase, please contact our support team immediately at <a href="mailto:support@plovdev.com" style="color: #ca8a04; text-decoration: none; font-weight: 600;">support@plovdev.com</a>.
                  </p>
                  <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                    © ${new Date().getFullYear()} PlovDev Learning Portal. All rights reserved.
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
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
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>New Course Submission</title>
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
          padding: 35px 20px;
          text-align: center;
          color: #1a1a1a;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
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
        .details-card {
          background-color: #fcfcfd;
          border-left: 4px solid #FFA000;
          border-top: 1px solid #eef2f6;
          border-right: 1px solid #eef2f6;
          border-bottom: 1px solid #eef2f6;
          border-radius: 8px;
          padding: 20px;
          margin: 30px 0;
        }
        .details-row {
          margin-bottom: 12px;
          font-size: 14px;
        }
        .details-row:last-child {
          margin-bottom: 0;
        }
        .details-label {
          color: #666666;
          font-weight: 600;
        }
        .details-value {
          color: #1a1a1a;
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
          <h1>New Course Submitted</h1>
        </div>
        <div class="content">
          <h2>Hello ${adminName || "Administrator"},</h2>
          <p>A new course has been submitted for review on PlovDev. Please review the details below:</p>
          
          <div class="details-card">
            <div class="details-row">
              <span class="details-label">Instructor Name:</span>
              <span class="details-value">${teacherName}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Course Title:</span>
              <span class="details-value">${courseTitle}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Submitted On:</span>
              <span class="details-value">${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </div>
          </div>
          
          <p>Please log in to your Admin Portal to inspect the course content and decide whether to approve or reject the submission.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} PlovDev Admin Portal. All rights reserved.</p>
          <p>Need support? Contact us at <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
        </div>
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
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>New Payout Request</title>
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
          padding: 35px 20px;
          text-align: center;
          color: #1a1a1a;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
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
        .details-card {
          background-color: #fcfcfd;
          border-left: 4px solid #FFA000;
          border-top: 1px solid #eef2f6;
          border-right: 1px solid #eef2f6;
          border-bottom: 1px solid #eef2f6;
          border-radius: 8px;
          padding: 20px;
          margin: 30px 0;
        }
        .details-row {
          margin-bottom: 12px;
          font-size: 14px;
        }
        .details-row:last-child {
          margin-bottom: 0;
        }
        .details-label {
          color: #666666;
          font-weight: 600;
        }
        .details-value {
          color: #1a1a1a;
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
          <h1>New Payout Request</h1>
        </div>
        <div class="content">
          <h2>Hello ${adminName || "Administrator"},</h2>
          <p>A monthly teacher payout request has been generated automatically on PlovDev. Please review the details below:</p>
          
          <div class="details-card">
            <div class="details-row">
              <span class="details-label">Instructor Name:</span>
              <span class="details-value">${teacherName}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Net Amount:</span>
              <span class="details-value" style="font-weight: 700; color: #E65100;">$${parseFloat(amount).toFixed(2)}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Generated On:</span>
              <span class="details-value">${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </div>
          </div>
          
          <p>Please log in to your Admin Portal to approve the payout request, process the transfer, and upload the bank transfer receipt.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} PlovDev Admin Portal. All rights reserved.</p>
          <p>Need support? Contact us at <a href="mailto:support@plovdev.com">support@plovdev.com</a></p>
        </div>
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
