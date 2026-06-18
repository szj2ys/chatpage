(function () {
  'use strict'

  var scriptEl = document.currentScript
  if (!scriptEl) return

  var agentId = scriptEl.dataset.agentId
  var color = scriptEl.dataset.color || '#18181B'
  var baseUrl = scriptEl.dataset.baseUrl || ''
  var greeting = scriptEl.dataset.greeting || ''
  var lang = scriptEl.dataset.lang || 'zh'

  if (!agentId) {
    console.error('[ChatPage] Missing data-agent-id')
    return
  }

  // Validate and sanitize hex color
  if (!/^#[0-9a-fA-F]{3,8}$/.test(color)) {
    color = '#18181B'
  }

  var isOpen = false
  var isLoading = false
  var sessionId = 'cp-' + Math.random().toString(36).slice(2, 10)

  // Localizations
  var LOCALES = {
    zh: {
      placeholder: '输入消息...',
      send: '发送',
      title: '在线客服',
      error: '出错了，请稍后重试。'
    },
    en: {
      placeholder: 'Type a message...',
      send: 'Send',
      title: 'Customer Service',
      error: 'Something went wrong. Please try again.'
    }
  }

  var t = LOCALES[lang] || LOCALES['zh']

  var host = document.createElement('div')
  host.id = 'chatpage-widget'
  // Set z-index to 999999 as requested to prevent page-level conflicts
  host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:999999;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;'
  var shadow = host.attachShadow({ mode: 'open' })

  var style = document.createElement('style')
  style.textContent = [
    '*{box-sizing:border-box;margin:0;padding:0;}',
    '.bubble{width:56px;height:56px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,.15);transition:transform .2s,box-shadow .2s;}',
    '.bubble:hover{transform:scale(1.05);box-shadow:0 6px 16px rgba(0,0,0,.2);}',
    '.bubble svg{width:24px;height:24px;fill:white;}',
    '.window{position:absolute;bottom:68px;right:0;width:360px;height:500px;background:#fff;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.12);display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(10px) scale(0.95);transition:opacity 0.2s, transform 0.2s;pointer-events:none;}',
    '.window.open{opacity:1;transform:translateY(0) scale(1);pointer-events:auto;}',
    '.header{padding:14px 16px;color:white;font-size:14px;font-weight:600;display:flex;justify-content:space-between;align-items:center;}',
    '.close-btn{background:none;border:none;color:white;cursor:pointer;font-size:18px;line-height:1;padding:4px;opacity:0.8;transition:opacity 0.2s;}',
    '.close-btn:hover{opacity:1;}',
    '.messages{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;}',
    '.msg{max-width:80%;padding:10px 14px;border-radius:12px;font-size:13px;line-height:1.5;word-break:break-word;}',
    '.msg.user{align-self:flex-end;background:#f1f1f1;color:#1a1a1a;border-bottom-right-radius:4px;}',
    '.msg.assistant{align-self:flex-start;background:#f7f7f8;color:#1a1a1a;border-bottom-left-radius:4px;}',
    '.msg.error{background:#fef2f2;color:#991b1b;font-size:12px;align-self:stretch;text-align:center;}',
    '.typing{display:flex;gap:4px;padding:10px 14px;}',
    '.typing span{width:6px;height:6px;border-radius:50%;background:#999;animation:bounce .6s infinite alternate;}',
    '.typing span:nth-child(2){animation-delay:.2s;}',
    '.typing span:nth-child(3){animation-delay:.4s;}',
    '@keyframes bounce{to{transform:translateY(-4px);opacity:.4;}}',
    '.input-area{padding:12px 16px;border-top:1px solid #eee;display:flex;gap:8px;}',
    'input{flex:1;border:1px solid #e5e5e5;border-radius:8px;padding:10px 12px;font-size:13px;outline:none;transition:border-color 0.2s;}',
    'input:focus{border-color:' + color + ';}',
    'button.send{background:' + color + ';color:white;border:none;border-radius:8px;padding:10px 14px;cursor:pointer;font-size:13px;font-weight:500;transition:opacity 0.2s;}',
    'button.send:disabled{opacity:.5;cursor:default;}',
    '.watermark{text-align:center;padding:6px;font-size:10px;color:#bbb;}',
    '.watermark a{color:#999;text-decoration:none;}',
    /* Mobile responsive queries to go full width with small margin under 400px viewports */
    '@media (max-width: 400px) {',
    '  .window {',
    '    width: calc(100vw - 40px);',
    '    right: 0px;',
    '    bottom: 68px;',
    '  }',
    '}'
  ].join('\n')
  shadow.appendChild(style)

  var container = document.createElement('div')
  shadow.appendChild(container)

  // Bubble with SVG icon
  var bubble = document.createElement('div')
  bubble.className = 'bubble'
  bubble.style.background = color
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  var path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z')
  svg.appendChild(path)
  bubble.appendChild(svg)
  bubble.onclick = toggle
  container.appendChild(bubble)

  // Chat window
  var win = document.createElement('div')
  win.className = 'window'
  container.appendChild(win)

  // Header
  var header = document.createElement('div')
  header.className = 'header'
  header.style.background = color
  var titleSpan = document.createElement('span')
  titleSpan.textContent = t.title
  var closeBtn = document.createElement('button')
  closeBtn.className = 'close-btn'
  closeBtn.textContent = '×'
  closeBtn.onclick = toggle
  header.appendChild(titleSpan)
  header.appendChild(closeBtn)
  win.appendChild(header)

  // Messages
  var msgArea = document.createElement('div')
  msgArea.className = 'messages'
  win.appendChild(msgArea)

  // Render initial greeting message if custom greeting is supplied
  if (greeting && greeting.trim()) {
    var greetingDiv = document.createElement('div')
    greetingDiv.className = 'msg assistant'
    greetingDiv.textContent = greeting.trim()
    msgArea.appendChild(greetingDiv)
  }

  // Input
  var inputArea = document.createElement('div')
  inputArea.className = 'input-area'
  win.appendChild(inputArea)

  var input = document.createElement('input')
  input.placeholder = t.placeholder
  input.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }
  inputArea.appendChild(input)

  var sendBtn = document.createElement('button')
  sendBtn.className = 'send'
  sendBtn.textContent = t.send
  sendBtn.onclick = sendMessage
  inputArea.appendChild(sendBtn)

  // Watermark
  var watermark = document.createElement('div')
  watermark.className = 'watermark'
  var wmText = document.createTextNode('Powered by ')
  var wmLink = document.createElement('a')
  wmLink.href = 'https://chatpage.dev'
  wmLink.target = '_blank'
  wmLink.textContent = 'ChatPage'
  watermark.appendChild(wmText)
  watermark.appendChild(wmLink)
  win.appendChild(watermark)

  function toggle() {
    isOpen = !isOpen
    win.classList.toggle('open', isOpen)
    if (isOpen) input.focus()
  }

  function addMessage(role, content, isError) {
    var div = document.createElement('div')
    div.className = 'msg ' + (isError ? 'error' : role)
    div.textContent = content
    msgArea.appendChild(div)
    msgArea.scrollTop = msgArea.scrollHeight
    return div
  }

  function finishLoading() {
    hideTyping()
    isLoading = false
    sendBtn.disabled = false
  }

  function showTyping() {
    var div = document.createElement('div')
    div.className = 'typing'
    div.id = 'typing-indicator'
    for (var i = 0; i < 3; i++) div.appendChild(document.createElement('span'))
    msgArea.appendChild(div)
    msgArea.scrollTop = msgArea.scrollHeight
  }

  function hideTyping() {
    var el = shadow.getElementById('typing-indicator')
    if (el) el.remove()
  }

  function sendMessage() {
    var text = input.value.trim()
    if (!text || isLoading) return

    input.value = ''
    addMessage('user', text)
    isLoading = true
    sendBtn.disabled = true
    showTyping()

    var assistantDiv = null
    var fullText = ''

    fetch(baseUrl + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: agentId, message: text, sessionId: sessionId }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Request failed')
        var reader = res.body.getReader()
        var decoder = new TextDecoder()

        function read() {
          return reader.read().then(function (result) {
            if (result.done) {
              finishLoading()
              return
            }

            var chunk = decoder.decode(result.value, { stream: true })
            var lines = chunk.split('\n')

            for (var i = 0; i < lines.length; i++) {
              var line = lines[i]
              if (line.indexOf('data: ') !== 0) continue
              var data = line.slice(6)
              if (data === '[DONE]') {
                finishLoading()
                return
              }
              try {
                var parsed = JSON.parse(data)
                if (parsed.error) {
                  finishLoading()
                  addMessage('assistant', t.error, true)
                  return
                }
                if (parsed.chunk) {
                  if (!assistantDiv) {
                    hideTyping()
                    assistantDiv = addMessage('assistant', '')
                  }
                  fullText += parsed.chunk
                  assistantDiv.textContent = fullText
                }
              } catch (e) {
                // skip malformed
              }
            }

            return read()
          })
        }

        return read()
      })
      .catch(function () {
        finishLoading()
        addMessage('assistant', 'Connection error. Please try again.', true)
      })
  }

  document.body.appendChild(host)
})()
