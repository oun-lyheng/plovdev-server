const { TelegramSupportSession } = require('../models')

/**
 * Sends a text message to a specific Telegram Chat ID, with optional reply keyboard markup.
 */
const sendTelegramMessage = async (chatId, text, keyboard = null) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    console.error('[Telegram] TELEGRAM_BOT_TOKEN is missing in environment variables.')
    return
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`
  
  const bodyData = {
    chat_id: chatId,
    text: text,
    parse_mode: 'Markdown'
  }

  if (keyboard) {
    bodyData.reply_markup = keyboard
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyData)
    })

    const data = await response.json()
    if (!data.ok) {
      console.error('[Telegram API Error]', data.description)
    }
    return data
  } catch (error) {
    console.error('[Telegram Connection Error]', error.message)
  }
}

/**
 * Forwards a message natively to the Admin Group
 */
const forwardTelegramMessage = async (fromChatId, messageId) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const adminGroupId = process.env.TELEGRAM_ADMIN_GROUP_ID

  if (!token || !adminGroupId) {
    console.error('[Telegram] Bot token or TELEGRAM_ADMIN_GROUP_ID is missing.')
    return
  }

  const url = `https://api.telegram.org/bot${token}/forwardMessage`
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: adminGroupId,
        from_chat_id: fromChatId,
        message_id: messageId
      })
    })

    const data = await response.json()
    return data
  } catch (error) {
    console.error('[Telegram Forwarding Error]', error.message)
  }
}

// Keyboard markup for the main menu options
const supportMenuKeyboard = {
  keyboard: [
    [ { text: '🙋 Contact Support' }, { text: '🌐 Visit Website' } ],
    [ { text: '❓ FAQs' } ]
  ],
  resize_keyboard: true,
  one_time_keyboard: false
}

/**
 * Handles incoming webhooks from Telegram Bot
 */
const handleTelegramWebhook = async (req, res) => {
  // Always respond 200 to Telegram first to prevent retries
  res.sendStatus(200)

  try {
    const body = req.body
    const message = body?.message
    if (!message) return

    const chatId = message.chat.id.toString()
    const messageId = message.message_id.toString()
    const text = message.text ? message.text.trim() : null
    const adminGroupId = process.env.TELEGRAM_ADMIN_GROUP_ID ? process.env.TELEGRAM_ADMIN_GROUP_ID.toString().trim() : null

    // ────────────────────────────────────────────────────────────────────────
    // CASE A: MESSAGE FROM ADMIN GROUP (Admin replying to a support request)
    // ────────────────────────────────────────────────────────────────────────
    if (adminGroupId && chatId === adminGroupId) {
      const replyTo = message.reply_to_message
      if (!replyTo) return // Ignore normal conversations inside the group

      const replyToMessageId = replyTo.message_id.toString()

      // Find if this group message mapped to any customer support session
      const session = await TelegramSupportSession.findOne({
        where: { admin_message_id: replyToMessageId }
      })

      if (session) {
        if (!text) {
          // Send a fallback if admin sent something other than text (like a sticker/media)
          await sendTelegramMessage(chatId, '⚠️ *Warning:* Currently, only text replies are forwarded to the user.')
          return
        }

        // Forward the reply back to the user
        await sendTelegramMessage(session.user_chat_id, `💬 *Reply from Support:*\n\n${text}`)
        console.log(`[Telegram Bot] Routed reply to user ${session.user_chat_id}`)
      }
      return
    }

    // ────────────────────────────────────────────────────────────────────────
    // CASE B: DIRECT MESSAGE (Customer writing to the bot)
    // ────────────────────────────────────────────────────────────────────────
    
    // 1. Handle Slash Commands & Main Menu button trigger
    if (text && (text.startsWith('/start') || text.startsWith('/help') || text.startsWith('/support'))) {
      const welcomeMessage = 
        `👋 *Welcome to Plovdev Support!*\n\n` +
        `Use the menu below to get help or contact our support team directly.`
      await sendTelegramMessage(chatId, welcomeMessage, supportMenuKeyboard)
      return
    }

    // 2. Handle Menu Button Click: Contact Support
    if (text === '🙋 Contact Support') {
      const contactMsg = 
        `📝 *Please type your support query below and send it.*\n\n` +
        `Anything you send next will be forwarded directly to our support agents, and we will reply back to you in this chat.`
      await sendTelegramMessage(chatId, contactMsg, supportMenuKeyboard)
      return
    }

    // 3. Handle Menu Button Click: Visit Website
    if (text === '🌐 Visit Website') {
      const websiteMsg = `🌐 *Visit Plovdev Website:*\n\nYou can access our web platform here: https://plovdev.site`
      await sendTelegramMessage(chatId, websiteMsg, supportMenuKeyboard)
      return
    }

    // 4. Handle Menu Button Click: FAQs
    if (text === '❓ FAQs') {
      const faqsMsg = 
        `❓ *Frequently Asked Questions:*\n\n` +
        `*Q:* How do I post a job listing?\n` +
        `*A:* Visit our website at https://plovdev.site, register an account, and post directly on the dashboard.\n\n` +
        `*Q:* How long does it take for a job listing to be reviewed?\n` +
        `*A:* The Plovdev admin team typically reviews and approves listings within 12 to 24 hours.`
      await sendTelegramMessage(chatId, faqsMsg, supportMenuKeyboard)
      return
    }

    // 5. Forward regular user messages to the Admin Group
    console.log(`[Telegram Bot] Received support message from user ${chatId}, forwarding to admin group...`)
    
    const forwardResult = await forwardTelegramMessage(chatId, messageId)

    if (forwardResult && forwardResult.ok) {
      const adminMessageId = forwardResult.result.message_id.toString()

      // Save mapping to database
      await TelegramSupportSession.create({
        user_chat_id: chatId,
        admin_message_id: adminMessageId
      })

      // Send confirmation to the user
      await sendTelegramMessage(chatId, `✅ *Your message has been received by support.* An agent will reply to you right here in this chat shortly.`, supportMenuKeyboard)
    } else {
      console.error('[Telegram Bot] Failed to forward message to group:', forwardResult)
      await sendTelegramMessage(chatId, `⚠️ *Technical Issue:* We couldn't deliver your message to support. Please try again later or email us.`, supportMenuKeyboard)
    }

  } catch (error) {
    console.error('[Telegram Webhook Error]', error.message)
  }
}

module.exports = { handleTelegramWebhook }