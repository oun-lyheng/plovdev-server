const { TelegramSupportSession } = require('../models')

/**
 * Sends a text message to a specific Telegram Chat ID, with optional reply keyboard markup and message thread ID.
 */
const sendTelegramMessage = async (chatId, text, keyboard = null, messageThreadId = null) => {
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
  if (messageThreadId) {
    bodyData.message_thread_id = messageThreadId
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
 * Creates a forum topic thread in the admin group
 */
const createTelegramForumTopic = async (chatId, name) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return null
  const url = `https://api.telegram.org/bot${token}/createForumTopic`
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, name: name })
    })
    const data = await response.json()
    return data
  } catch (error) {
    console.error('[Telegram Create Topic Error]', error.message)
  }
}

/**
 * Forwards a message natively to the Admin Group (supports thread topics)
 */
const forwardTelegramMessage = async (fromChatId, messageId, messageThreadId = null) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const adminGroupId = process.env.TELEGRAM_ADMIN_GROUP_ID

  if (!token || !adminGroupId) {
    console.error('[Telegram] Bot token or TELEGRAM_ADMIN_GROUP_ID is missing.')
    return
  }

  const url = `https://api.telegram.org/bot${token}/forwardMessage`
  const body = {
    chat_id: adminGroupId,
    from_chat_id: fromChatId,
    message_id: messageId
  }
  if (messageThreadId) {
    body.message_thread_id = messageThreadId
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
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

    // Filter out Telegram forum system actions to prevent spamming warnings in group
    const isSystemAction = !!(
      message.pinned_message || 
      message.new_chat_title || 
      message.new_chat_photo || 
      message.delete_chat_photo || 
      message.group_chat_created || 
      message.supergroup_chat_created || 
      message.channel_chat_created || 
      message.migrate_to_chat_id || 
      message.migrate_from_chat_id || 
      message.forum_topic_created || 
      message.forum_topic_edited || 
      message.forum_topic_closed || 
      message.forum_topic_reopened
    )

    if (isSystemAction) return

    // ────────────────────────────────────────────────────────────────────────
    // CASE A: MESSAGE FROM ADMIN GROUP (Admin replying to a support request)
    // ────────────────────────────────────────────────────────────────────────
    if (adminGroupId && chatId === adminGroupId) {
      const replyTo = message.reply_to_message
      const threadId = message.message_thread_id ? message.message_thread_id.toString() : null

      // Check for /close command inside a forum topic
      if (threadId && text && text.toLowerCase() === '/close') {
        const session = await TelegramSupportSession.findOne({
          where: { message_thread_id: threadId, is_active: true }
        })
        if (session) {
          session.is_active = false
          await session.save()
          
          await sendTelegramMessage(adminGroupId, `🔒 *Support Session Closed.* Future messages from this user will open a new topic.`, null, threadId)
          await sendTelegramMessage(session.user_chat_id, `🔒 *This support session has been closed by the agent.* If you need further help, feel free to send another message here to open a new ticket!`)
          console.log(`[Telegram Bot] Closed support session for user ${session.user_chat_id}`)
        }
        return
      }

      // Find session mapping
      let session = null
      if (threadId) {
        session = await TelegramSupportSession.findOne({
          where: { message_thread_id: threadId, is_active: true }
        })
      }

      // Fallback: Check if replying directly to a native forwarded message
      if (!session && replyTo) {
        const replyToMessageId = replyTo.message_id.toString()
        session = await TelegramSupportSession.findOne({
          where: { admin_message_id: replyToMessageId }
        })
      }

      if (session) {
        if (!text) {
          await sendTelegramMessage(chatId, '⚠️ *Warning:* Currently, only text replies are forwarded to the user.', null, threadId)
          return
        }

        // Forward reply back to user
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

    // 5. Forward regular user messages to the Admin Group (creating/using threads)
    console.log(`[Telegram Bot] Received support message from user ${chatId}, routing to admin group thread...`)
    
    let session = await TelegramSupportSession.findOne({
      where: { user_chat_id: chatId, is_active: true },
      order: [['createdAt', 'DESC']]
    })

    let messageThreadId = null

    if (session && session.message_thread_id) {
      messageThreadId = session.message_thread_id
    } else if (adminGroupId) {
      // Create new forum topic for the user session
      const userFirstName = message.from?.first_name || 'Guest'
      const userLastName = message.from?.last_name || ''
      const userFullName = `${userFirstName} ${userLastName}`.trim()
      const topicName = `Support: ${userFullName} (${chatId})`

      console.log(`[Telegram Bot] Creating new forum topic "${topicName}"...`)
      const topicResult = await createTelegramForumTopic(adminGroupId, topicName)

      if (topicResult && topicResult.ok) {
        messageThreadId = topicResult.result.message_thread_id.toString()
        console.log(`[Telegram Bot] Created topic thread ID: ${messageThreadId}`)

        // Send a session welcome block inside the newly created thread
        await sendTelegramMessage(
          adminGroupId,
          `🏁 *New Support Session Started*\n👤 *User:* ${userFullName}\n🆔 *Chat ID:* \`${chatId}\`\n\n_Type any message in this topic to reply directly to the user._\n_Type \`/close\` to close this session._`,
          null,
          messageThreadId
        )
      } else {
        console.error('[Telegram Bot] Failed to create forum topic:', topicResult)
      }
    }

    const forwardResult = await forwardTelegramMessage(chatId, messageId, messageThreadId)

    if (forwardResult && forwardResult.ok) {
      const adminMessageId = forwardResult.result.message_id.toString()

      // Track mapping in database
      await TelegramSupportSession.create({
        user_chat_id: chatId,
        admin_message_id: adminMessageId,
        message_thread_id: messageThreadId,
        is_active: true
      })

      // Send confirmation to user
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