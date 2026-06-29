const { sequelize, payments, courses, Users, enrollments, course_progress, sections, lessons, admin_notifications } = require("../models");
const { getReqTime, encodeBase64, buildPurchaseHash, buildCheckTransactionHash } = require("../utils/payment.utils");
const AppError = require("../utils/appError");
const sendEmail = require("../utils/sendEmail");
const { getStudentPurchaseReceiptEmail } = require("../utils/emailTemplates");

// Helper to parse ABA transaction_date in Cambodia local time (UTC+7)
const parseAbaDate = (dateStr) => {
    if (!dateStr) return new Date();
    
    // Check if it already has timezone offset indicator (Z, +, or a timezone dash after index 7)
    const hasTimezone = dateStr.includes("Z") || dateStr.includes("+") || (dateStr.lastIndexOf("-") > 7);
    if (hasTimezone) {
        return new Date(dateStr);
    }
    
    try {
        const formatted = dateStr.replace(" ", "T");
        const parsed = new Date(formatted + "+07:00");
        if (!isNaN(parsed.getTime())) {
            return parsed;
        }
    } catch (e) {
        console.error("Failed to parse ABA transaction_date:", e);
    }
    return new Date();
};

// CREATE PAYMENT
const createPayment = async (req, res) => {
    try {
    const { courseId, cancel_url, continue_success_url } = req.body;
    const userId = req.user.id;

    const course = await courses.findOne({ where: { id: courseId , status : "published"} });

    if (!course) {
        throw new AppError("Course not found!", 404);
    }

    if (course.status !== "published") {
        throw new AppError("Course is not published", 400);
    }

    const user = await Users.findByPk(userId);

    if (!user) {
        throw new AppError("User not found!", 404);
    }

    // find course in payment table for this user
    let payment = await payments.findOne({
        where: { courseId, userId }
    });

    const coursePrice = parseFloat(course.price || 0);

    const calculateCommission = parseFloat((coursePrice * 0.40).toFixed(2));
    const calculateTeacherPayout = parseFloat((coursePrice * 0.60).toFixed(2));

    let transaction_id = `ENR-${Date.now()}`;

    if (payment) {
        if (payment.status === 'APPROVED') {
            throw new AppError("You have already purchased this course", 400);
        }

        // If there's a PENDING payment, check its status with ABA Payway before generating a new transaction
        if (payment.status === 'PENDING' && payment.payment_method === 'ABA PAYWAY' && payment.transaction_id) {
            try {
                const req_time = getReqTime();
                const merchant_id = process.env.ABA_PAYWAY_MERCHANT_ID;
                const tran_id = payment.transaction_id;
                const hash = buildCheckTransactionHash({ req_time, merchant_id, tran_id });

                const paywayUrl = `${process.env.ABA_PAYWAY_BASE_URL}/api/payment-gateway/v1/payments/check-transaction-2`;
                const checkRes = await fetch(paywayUrl, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        req_time,
                        merchant_id,
                        tran_id,
                        hash
                    })
                });

                if (checkRes.ok) {
                    const abaData = await checkRes.json();
                    const statusCode = abaData?.status?.code;
                    const paymentStatusCode = abaData?.data?.payment_status_code;
                    const paymentStatus = abaData?.data?.payment_status;

                    if (statusCode === "00" && (paymentStatusCode === 0 || paymentStatusCode === "00") && paymentStatus === "APPROVED") {
                        await sequelize.transaction(async (transaction) => {
                            await payment.update({
                                status: "APPROVED",
                                paid_at: parseAbaDate(abaData?.data?.transaction_date)
                            }, { transaction });

                            // Check if enrollment already exists
                            let enrollment = await enrollments.findOne({
                                where: { userId: payment.userId, courseId: payment.courseId },
                                transaction
                            });

                            let created = false;
                            if (!enrollment) {
                                enrollment = await enrollments.create({
                                    userId: payment.userId,
                                    courseId: payment.courseId,
                                    paymentId: payment.id,
                                    enrollmentAt: new Date(),
                                    isCompleted: false
                                }, { transaction });
                                created = true;
                            }

                            // Set up course progress if enrollment was newly created
                            if (created) {
                                const totalLessons = await lessons.count({
                                    include: [{
                                        model: sections,
                                        as: "section",
                                        where: { courseId: payment.courseId }
                                    }],
                                    transaction
                                });

                                await course_progress.create({
                                    userId: payment.userId,
                                    courseId: payment.courseId,
                                    total_lessons: totalLessons,
                                    completed_lessons: 0,
                                    percentage: 0,
                                    is_completed: false
                                }, { transaction });

                                await courses.increment('totalStudents', {
                                    by: 1,
                                    where: { id: payment.courseId },
                                    transaction
                                });
                            }

                            // Create Admin Notification
                            const user = await Users.findByPk(payment.userId, { transaction });
                            const courseRecord = await courses.findByPk(payment.courseId, { transaction });

                            await admin_notifications.create({
                                title: "New Student Enrollment",
                                message: `${user?.fullName || "A student"} has enrolled in the course "${courseRecord?.title_en || "Course"}"`,
                                is_read: false,
                                userId: payment.userId,
                                courseId: payment.courseId
                            }, { transaction });

                            // Send email receipt to student
                            if (user && user.email) {
                                try {
                                    await sendEmail(
                                        user.email,
                                        `PlovDev - Course Purchase Receipt (#PAY-${payment.id})`,
                                        getStudentPurchaseReceiptEmail(user.fullName, payment, courseRecord)
                                    );
                                } catch (emailErr) {
                                    console.error("Failed to send student receipt email:", emailErr.message);
                                }
                            }
                        });

                        return res.status(200).json({
                            status: "success",
                            message: "You have already purchased and enrolled in this course.",
                            data: {
                                payment,
                                alreadyPaid: true
                            }
                        });
                    }
                }
            } catch (err) {
                console.error("Error auto-verifying pending ABA payment status:", err);
            }
        }

        // Update pending payment details
        await payment.update({
            transaction_id,
            amount: coursePrice,
            commission: calculateCommission,
            teacherPayout: calculateTeacherPayout,
            payment_method: "ABA PAYWAY"
        });
    } else {
        // create payment data to table
        payment = await payments.create({
            amount: coursePrice,
            commission: calculateCommission,
            teacherPayout: calculateTeacherPayout,
            status: "PENDING",
            transaction_id,
            payment_method: "ABA PAYWAY",
            is_refunded: false,
            userId: userId,
            courseId: course.id
        });
    }

    // convert item data to Json Array
    const req_time = getReqTime();
    const paywayItemsJson = JSON.stringify([
        {
            name: course.title_en,
            price: coursePrice.toFixed(2),
            quantity: "1"
        }
    ]);

    // convert items to base64
    const paywayItems = encodeBase64(paywayItemsJson);
    const callbackBase = process.env.NGROK_URL || process.env.BACKEND_URL || "http://localhost:5000";
    const encodedReturnUrl = encodeBase64(
      `${callbackBase}/api/v1/payments/webhook`,
    );

    // return data
    const paymentPayload = {
        merchant_id: process.env.ABA_PAYWAY_MERCHANT_ID,
        req_time,
        tran_id: transaction_id,
        amount: coursePrice.toFixed(2),
        items: paywayItems,
        firstname: user.fullName || "NA",
        lastname: user.fullName || "NA",
        email: user.email || "NA@gmail.com",
        phone: user.phoneNumber || "",
        type: "purchase",
        view_type: "popup",
        payment_option: "abapay_khqr",
        shipping: "0.00",
        return_url: encodedReturnUrl,
        cancel_url: cancel_url || `${process.env.FRONTEND_URL}`,
        continue_success_url: continue_success_url || `${process.env.FRONTEND_URL}`,
        currency: "USD",
        payment_gate: 0,
        skip_success_page: "0"
    };

    const hash = await buildPurchaseHash(paymentPayload);

    // Create Then Fetch Pattern
    const paymentRecord = await payments.findOne({
        where: { id: payment.id },
        include: [{
            model: courses,
            as: "course"
        }]
    });

    res.status(201).json({
        status: "success",
        message: "Payment initiated successfully",
        data: {
            payment: paymentRecord,
            payway: {
                action: `${process.env.ABA_PAYWAY_BASE_URL}/api/payment-gateway/v1/payments/purchase`,
                method: "POST",
                target: "aba_webservice",
                id: "aba_merchant_request",
                fields: {
                    ...paymentPayload,
                    hash
                }
            }
        }
    });
    } catch (error) {
        res.status(500).json({
            messageError : error.message
        })
    }

};

//  CHECKOUT THE TRASACTION
const  checkoutTransactions = async (req, res) => {
    const { tranId } = req.params;
    const userId = req.user.id
    let payment = await payments.findOne({
        where: { transaction_id: tranId }
    });

    const isStripe = (payment && payment.payment_method === 'STRIPE') || tranId.startsWith("pi_") || tranId.startsWith("cs_");

    if (!payment && !isStripe) {
        throw new AppError("Payment transaction not found", 404);
    }

    if (payment && payment.userId !== userId) {
        throw new AppError("Access denied! You do not own this payment record", 403);
    }

    if (isStripe) {
        const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
        try {
            let isSucceeded = false;
            let paidAt = new Date();
            let paymentIntentId = tranId;
            let stripeStatus = "unknown";
            let stripeId = tranId;
            let paymentIntent = null;
            let stripeMetadata = {};
            let stripeAmount = 0;

            if (tranId.startsWith("cs_")) {
                const session = await stripe.checkout.sessions.retrieve(tranId);
                stripeId = session.id;
                stripeStatus = session.status;
                stripeMetadata = session.metadata || {};
                stripeAmount = session.amount_total ? (session.amount_total / 100) : 0;
                if (session.payment_status === "paid") {
                    isSucceeded = true;
                    paidAt = new Date();
                    paymentIntentId = session.payment_intent;
                    stripeStatus = "succeeded";
                    if (paymentIntentId) {
                        try {
                            paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
                            stripeStatus = paymentIntent.status;
                            stripeMetadata = paymentIntent.metadata || stripeMetadata;
                        } catch (err) {
                            console.error("Error retrieving nested payment intent:", err.message);
                        }
                    }
                } else if (session.status === "expired") {
                    stripeStatus = "canceled";
                }
            } else {
                paymentIntent = await stripe.paymentIntents.retrieve(tranId);
                stripeId = paymentIntent.id;
                stripeStatus = paymentIntent.status;
                stripeMetadata = paymentIntent.metadata || {};
                stripeAmount = paymentIntent.amount ? (paymentIntent.amount / 100) : 0;
                if (paymentIntent.status === "succeeded") {
                    isSucceeded = true;
                    paidAt = new Date(paymentIntent.created * 1000);
                }
            }

            const finalUserId = payment ? payment.userId : (stripeMetadata.userId ? parseInt(stripeMetadata.userId) : userId);
            const finalCourseId = payment ? payment.courseId : (stripeMetadata.courseId ? parseInt(stripeMetadata.courseId) : null);

            if (isSucceeded) {
                if (!payment) {
                    const calculateCommission = parseFloat((stripeAmount * 0.40).toFixed(2));
                    const calculateTeacherPayout = parseFloat((stripeAmount * 0.60).toFixed(2));

                    await sequelize.transaction(async (transaction) => {
                        let existingPayment = await payments.findOne({
                            where: { transaction_id: paymentIntentId || stripeId },
                            transaction
                        });

                        if (!existingPayment) {
                            payment = await payments.create({
                                amount: stripeAmount,
                                commission: calculateCommission,
                                teacherPayout: calculateTeacherPayout,
                                status: "APPROVED",
                                transaction_id: paymentIntentId || stripeId,
                                payment_method: "STRIPE",
                                is_refunded: false,
                                userId: finalUserId,
                                courseId: finalCourseId,
                                paid_at: paidAt
                            }, { transaction });

                            if (finalCourseId) {
                                let enrollment = await enrollments.findOne({
                                    where: { userId: finalUserId, courseId: finalCourseId },
                                    transaction
                                });

                                let created = false;
                                if (!enrollment) {
                                    enrollment = await enrollments.create({
                                        userId: finalUserId,
                                        courseId: finalCourseId,
                                        paymentId: payment.id,
                                        enrollmentAt: new Date(),
                                        isCompleted: false
                                    }, { transaction });
                                    created = true;
                                }

                                if (created) {
                                    const totalLessons = await lessons.count({
                                        include: [{
                                            model: sections,
                                            as: "section",
                                            where: { courseId: finalCourseId }
                                        }],
                                        transaction
                                    });

                                    await course_progress.create({
                                        userId: finalUserId,
                                        courseId: finalCourseId,
                                        total_lessons: totalLessons,
                                        completed_lessons: 0,
                                        percentage: 0,
                                        is_completed: false
                                    }, { transaction });

                                    await courses.increment('totalStudents', {
                                        by: 1,
                                        where: { id: finalCourseId },
                                        transaction
                                    });
                                }

                                const user = await Users.findByPk(finalUserId, { transaction });
                                const course = await courses.findByPk(finalCourseId, { transaction });

                                await admin_notifications.create({
                                    title: "New Student Enrollment",
                                    message: `${user?.fullName || "A student"} has enrolled in the course "${course?.title_en || "Course"}"`,
                                    is_read: false,
                                    userId: finalUserId,
                                    courseId: finalCourseId
                                }, { transaction });

                                if (user && user.email) {
                                    try {
                                        await sendEmail(
                                            user.email,
                                            `PlovDev - Course Purchase Receipt (#PAY-${payment.id})`,
                                            getStudentPurchaseReceiptEmail(user.fullName, payment, course)
                                        );
                                    } catch (emailErr) {
                                        console.error("Failed to send student receipt email:", emailErr.message);
                                    }
                                }
                            }
                        } else {
                            payment = existingPayment;
                        }
                    });
                } else if (payment.status !== "APPROVED") {
                    await sequelize.transaction(async (transaction) => {
                        await payment.update({
                            status: "APPROVED",
                            paid_at: paidAt,
                            transaction_id: paymentIntentId
                        }, { transaction });

                        if (payment.courseId) {
                            let enrollment = await enrollments.findOne({
                                where: { userId: payment.userId, courseId: payment.courseId },
                                transaction
                            });

                            let created = false;
                            if (!enrollment) {
                                enrollment = await enrollments.create({
                                    userId: payment.userId,
                                    courseId: payment.courseId,
                                    paymentId: payment.id,
                                    enrollmentAt: new Date(),
                                    isCompleted: false
                                }, { transaction });
                                created = true;
                            }

                            if (created) {
                                const totalLessons = await lessons.count({
                                    include: [{
                                        model: sections,
                                        as: "section",
                                        where: { courseId: payment.courseId }
                                    }],
                                    transaction
                                });

                                await course_progress.create({
                                    userId: payment.userId,
                                    courseId: payment.courseId,
                                    total_lessons: totalLessons,
                                    completed_lessons: 0,
                                    percentage: 0,
                                    is_completed: false
                                }, { transaction });

                                await courses.increment('totalStudents', {
                                    by: 1,
                                    where: { id: payment.courseId },
                                    transaction
                                });
                            }

                            const user = await Users.findByPk(payment.userId, { transaction });
                            const course = await courses.findByPk(payment.courseId, { transaction });

                            await admin_notifications.create({
                                title: "New Student Enrollment",
                                message: `${user?.fullName || "A student"} has enrolled in the course "${course?.title_en || "Course"}"`,
                                is_read: false,
                                userId: payment.userId,
                                courseId: payment.courseId
                            }, { transaction });

                            if (user && user.email) {
                                try {
                                    await sendEmail(
                                        user.email,
                                        `PlovDev - Course Purchase Receipt (#PAY-${payment.id})`,
                                        getStudentPurchaseReceiptEmail(user.fullName, payment, course)
                                    );
                                } catch (emailErr) {
                                    console.error("Failed to send student receipt email:", emailErr.message);
                                }
                            }
                        }
                    });
                }
            } else if (stripeStatus === "requires_payment_method" || stripeStatus === "canceled") {
                if (payment) {
                    await payment.update({ status: "DECLINED" });
                }
            }

            const updatedPayment = payment ? await payments.findOne({
                where: { id: payment.id },
                include: [{
                    model: courses,
                    as: "course"
                }]
            }) : {
                transaction_id: stripeId,
                amount: stripeAmount,
                status: "PENDING",
                payment_method: "STRIPE",
                userId: finalUserId,
                courseId: finalCourseId
            };

            return res.status(200).json({
                status: "success",
                message: "Checkout data:",
                data: {
                    payment: updatedPayment,
                    stripe: {
                        id: stripeId,
                        status: stripeStatus
                    }
                }
            });

        } catch (stripeErr) {
            console.error("Failed to retrieve Stripe PaymentIntent:", stripeErr);
            throw new AppError(`Stripe error: ${stripeErr.message}`, 502);
        }
    }

    const req_time = getReqTime();
    const merchant_id = process.env.ABA_PAYWAY_MERCHANT_ID
    const tran_id = payment.transaction_id

    // hash payload
    const hash = buildCheckTransactionHash({ req_time, merchant_id, tran_id });

    // get payload
    const payload = {
        req_time,
        merchant_id: process.env.ABA_PAYWAY_MERCHANT_ID,
        tran_id: payment.transaction_id,
        hash
    };

    // get the payway url
    const paywayUrl = `${process.env.ABA_PAYWAY_BASE_URL}/api/payment-gateway/v1/payments/check-transaction-2`;

    const response = await fetch(paywayUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            ...payload,
        })
    });

    if (!response.ok) {
        throw new AppError("Failed to communicate with ABA PayWay API", 502);
    }

    const abaData = await response.json();
    const statusCode = abaData?.status?.code;
    const paymentStatusCode = abaData?.data?.payment_status_code;
    const paymentStatus = abaData?.data?.payment_status;

    if (statusCode === "00") {
        if ((paymentStatusCode === 0 || paymentStatusCode === "00") && paymentStatus === "APPROVED") {
            if (payment.status !== "APPROVED") {
                let notificationId = null;
                await sequelize.transaction(async (transaction) => {
                    await payment.update({
                        status: "APPROVED",
                        paid_at: parseAbaDate(abaData?.data?.transaction_date)
                    }, { transaction });

                    // Check if enrollment already exists
                    let enrollment = await enrollments.findOne({
                        where: { userId: payment.userId, courseId: payment.courseId },
                        transaction
                    });

                    let created = false;
                    if (!enrollment) {
                        enrollment = await enrollments.create({
                            userId: payment.userId,
                            courseId: payment.courseId,
                            paymentId: payment.id,
                            enrollmentAt: new Date(),
                            isCompleted: false
                        }, { transaction });
                        created = true;
                    }

                    // Set up course progress if enrollment was newly created
                    // count how many lesson for this course 
                    if (created) {
                        const totalLessons = await lessons.count({
                            include: [{
                                model: sections,
                                as: "section",
                                where: { courseId: payment.courseId }
                            }],
                            transaction
                        });

                        // create a course progress for course
                        await course_progress.create({
                            userId: payment.userId,
                            courseId: payment.courseId,
                            total_lessons: totalLessons,
                            completed_lessons: 0,
                            percentage: 0,
                            is_completed: false
                        }, { transaction });

                        await courses.increment('totalStudents', {
                            by: 1,
                            where: { id: payment.courseId },
                            transaction
                        });
                    }

                    // Create Admin Notification
                    const user = await Users.findByPk(payment.userId, { transaction });
                    const course = await courses.findByPk(payment.courseId, { transaction });

                    const notification = await admin_notifications.create({
                        title: "New Student Enrollment",
                        message: `${user?.fullName || "A student"} has enrolled in the course "${course?.title_en || "Course"}"`,
                        is_read: false,
                        userId: payment.userId,
                        courseId: payment.courseId
                    }, { transaction });
                    notificationId = notification.id;

                    // Send email receipt to student
                    if (user && user.email) {
                        try {
                            await sendEmail(
                                user.email,
                                `PlovDev - Course Purchase Receipt (#PAY-${payment.id})`,
                                getStudentPurchaseReceiptEmail(user.fullName, payment, course)
                            );
                        } catch (emailErr) {
                            console.error("Failed to send student receipt email:", emailErr.message);
                        }
                    }
                });

                if (notificationId) {
                    setImmediate(async () => {
                        try {
                            const populatedNotification = await admin_notifications.findOne({
                                where: { id: notificationId },
                                include: [
                                    {
                                        model: Users,
                                        as: "user",
                                        attributes: { exclude: ["password"] }
                                    },
                                    {
                                        model: courses,
                                        as: "course",
                                        attributes: ["id", "title_en", "price"]
                                    }
                                ]
                            });
                            const { sendAdminNotification } = require("../utils/socket");
                            sendAdminNotification(populatedNotification);
                        } catch (err) {
                            console.error("Failed to emit payment notification socket event:", err.message);
                        }
                    });
                }
            }
        }
        else if (paymentStatus === "DECLINED" || paymentStatus === "CANCELLED" || paymentStatusCode === 3 || paymentStatusCode === 7) {
            await payment.update({ status: paymentStatus || "DECLINED" });
        } else {
            await payment.update({ status: "PENDING" });
        }
    }

    // Create Then Fetch Pattern
    const updatedPayment = await payments.findOne({
        where: { id: payment.id },
        include: [{
            model: courses,
            as: "course"
        }]
    });

    res.status(200).json({
        status: "success",
        message: "Checkout data:",
        data: {
            payment: updatedPayment,
            aba: abaData
        }
    });
};

// HANDLE WEBHOOK NOTIFICATION
const handlePaymentWebhook = async (req, res) => {
    const { tran_id } = req.body;

    if (!tran_id) {
        throw new AppError("Transaction ID is required", 400);
    }

    const payment = await payments.findOne({
        where: { transaction_id: tran_id }
    });

    if (!payment) {
        throw new AppError("Payment transaction not found", 404);
    }

    // If already approved, return OK immediately
    if (payment.status === "APPROVED") {
        return res.status(200).send("OK");
    }

    const req_time = getReqTime();
    const merchant_id = process.env.ABA_PAYWAY_MERCHANT_ID;
    const hash = buildCheckTransactionHash({ req_time, merchant_id, tran_id });

    const payload = {
        req_time,
        merchant_id,
        tran_id,
        hash
    };

    const paywayUrl = `${process.env.ABA_PAYWAY_BASE_URL}/api/payment-gateway/v1/payments/check-transaction-2`;

    const response = await fetch(paywayUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        throw new AppError("Failed to communicate with ABA PayWay API", 502);
    }

    const abaData = await response.json();
    const statusCode = abaData?.status?.code;
    const paymentStatusCode = abaData?.data?.payment_status_code;
    const paymentStatus = abaData?.data?.payment_status;

    if (statusCode === "00") {
        if ((paymentStatusCode === 0 || paymentStatusCode === "00") && paymentStatus === "APPROVED") {
            if (payment.status !== "APPROVED") {
                let notificationId = null;
                await sequelize.transaction(async (transaction) => {
                    await payment.update({
                        status: "APPROVED",
                        paid_at: parseAbaDate(abaData?.data?.transaction_date)
                    }, { transaction });

                    let enrollment = await enrollments.findOne({
                        where: { userId: payment.userId, courseId: payment.courseId },
                        transaction
                    });

                    let created = false;
                    if (!enrollment) {
                        enrollment = await enrollments.create({
                            userId: payment.userId,
                            courseId: payment.courseId,
                            paymentId: payment.id,
                            enrollmentAt: new Date(),
                            isCompleted: false
                        }, { transaction });
                        created = true;
                    }

                    if (created) {
                        const totalLessons = await lessons.count({
                            include: [{
                                model: sections,
                                as: "section",
                                where: { courseId: payment.courseId }
                            }],
                            transaction
                        });

                        await course_progress.create({
                            userId: payment.userId,
                            courseId: payment.courseId,
                            total_lessons: totalLessons,
                            completed_lessons: 0,
                            percentage: 0,
                            is_completed: false
                        }, { transaction });

                        await courses.increment('totalStudents', {
                            by: 1,
                            where: { id: payment.courseId },
                            transaction
                        });
                    }

                    // Create Admin Notification
                    const user = await Users.findByPk(payment.userId, { transaction });
                    const course = await courses.findByPk(payment.courseId, { transaction });

                    const notification = await admin_notifications.create({
                        title: "New Student Enrollment",
                        message: `${user?.fullName || "A student"} has enrolled in the course "${course?.title_en || "Course"}"`,
                        is_read: false,
                        userId: payment.userId,
                        courseId: payment.courseId
                    }, { transaction });
                    notificationId = notification.id;

                    // Send email receipt to student
                    if (user && user.email) {
                        try {
                            await sendEmail(
                                user.email,
                                `PlovDev - Course Purchase Receipt (#PAY-${payment.id})`,
                                getStudentPurchaseReceiptEmail(user.fullName, payment, course)
                            );
                        } catch (emailErr) {
                            console.error("Failed to send student receipt email:", emailErr.message);
                        }
                    }
                });

                if (notificationId) {
                    setImmediate(async () => {
                        try {
                            const populatedNotification = await admin_notifications.findOne({
                                where: { id: notificationId },
                                include: [
                                    {
                                        model: Users,
                                        as: "user",
                                        attributes: { exclude: ["password"] }
                                    },
                                    {
                                        model: courses,
                                        as: "course",
                                        attributes: ["id", "title_en", "price"]
                                    }
                                ]
                            });
                            const { sendAdminNotification } = require("../utils/socket");
                            sendAdminNotification(populatedNotification);
                        } catch (err) {
                            console.error("Failed to emit payment notification socket event:", err.message);
                        }
                    });
                }
            }
        }
        else if (paymentStatus === "DECLINED" || paymentStatus === "CANCELLED" || paymentStatusCode === 3 || paymentStatusCode === 7) {
            await payment.update({ status: paymentStatus || "DECLINED" });
        } else {
            await payment.update({ status: "PENDING" });
        }
    }

    res.status(200).send("OK");
};

const createPaymentIntent = async (req, res) => {
    try {
        const { amount, courseId } = req.body;
        const userId = req.user.id;

        const user = await Users.findByPk(userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        let stripeAmount = amount;
        let selectedCourse = null;

        if (courseId) {
            selectedCourse = await courses.findOne({ where: { id: courseId, status: "published" } });
            if (!selectedCourse) {
                return res.status(404).json({ message: "Course not found or not published" });
            }
            stripeAmount = parseFloat(selectedCourse.price || 0);
        }

        if (!stripeAmount || stripeAmount <= 0) {
            return res.status(400).json({ message: "Invalid payment amount" });
        }

        if (courseId && selectedCourse) {
            const payment = await payments.findOne({
                where: { courseId, userId }
            });

            if (payment && payment.status === 'APPROVED') {
                return res.status(400).json({ message: "You have already purchased this course" });
            }
        }

        const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
        const paymentIntent = await stripe.paymentIntents.create({
            amount: Math.round(stripeAmount * 100),
            currency: "usd",
            automatic_payment_methods: { enabled: true },
            metadata: {
                userId: userId.toString(),
                courseId: courseId ? courseId.toString() : ""
            }
        });

        res.status(201).json({
            status: "success",
            clientSecret: paymentIntent.client_secret
        });

    } catch (error) {
        console.error("Error creating stripe payment intent:", error);
        res.status(500).json({
            message: error.message
        });
    }
};

module.exports = {
    createPayment,
    checkoutTransactions,
    handlePaymentWebhook,
    createPaymentIntent
};
