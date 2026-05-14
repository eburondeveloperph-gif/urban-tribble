import { MultimodalLiveClient } from "./core/websocket-client.js"
import { AudioStreamer } from "./audio/audio-streamer.js"
import { AudioRecorder } from "./audio/audio-recorder.js"
import { CONFIG } from "./config/config.js"
import { Logger } from "./utils/logger.js"
import { VideoManager } from "./video/video-manager.js"
import { ScreenRecorder } from "./video/screen-recorder.js"
import { searchMemory, addMemory } from "./utils/memory.js" // Import Memo AI functions
import { ApplicationError } from "./utils/error-boundary.js"

// === Conversation History Management (localStorage) ===
const CONVERSATION_STORAGE_KEY = "eburon_conversation_history"
const MAX_CONVERSATION_HISTORY = 50 // Keep last 50 conversation turns
const TASK_HISTORY_STORAGE_KEY = "eburon_task_history"
const MAX_TASK_HISTORY = 80

function saveTaskToHistory(entry = {}) {
  try {
    const history = JSON.parse(localStorage.getItem(TASK_HISTORY_STORAGE_KEY) || "[]")
    history.push({ id: entry.id || `task_${Date.now()}`, timestamp: Date.now(), ...entry })
    while (history.length > MAX_TASK_HISTORY) history.shift()
    localStorage.setItem(TASK_HISTORY_STORAGE_KEY, JSON.stringify(history))
  } catch (error) {
    Logger.error("Failed to save task history:", error)
  }
}

function getTaskHistory() {
  try {
    return JSON.parse(localStorage.getItem(TASK_HISTORY_STORAGE_KEY) || "[]")
  } catch (error) {
    Logger.error("Failed to load task history:", error)
    return []
  }
}


function saveConversationToHistory(userMessage, assistantMessage) {
  try {
    const history = JSON.parse(localStorage.getItem(CONVERSATION_STORAGE_KEY) || "[]")
    history.push({
      user: userMessage,
      assistant: assistantMessage,
      timestamp: Date.now(),
    })
    // Keep only the last MAX_CONVERSATION_HISTORY turns
    if (history.length > MAX_CONVERSATION_HISTORY) {
      history.shift()
    }
    localStorage.setItem(CONVERSATION_STORAGE_KEY, JSON.stringify(history))
  } catch (error) {
    Logger.error("Failed to save conversation to localStorage:", error)
  }
}

function getConversationHistory() {
  try {
    return JSON.parse(localStorage.getItem(CONVERSATION_STORAGE_KEY) || "[]")
  } catch (error) {
    Logger.error("Failed to load conversation from localStorage:", error)
    return []
  }
}

function clearConversationHistory() {
  try {
    localStorage.removeItem(CONVERSATION_STORAGE_KEY)
  } catch (error) {
    Logger.error("Failed to clear conversation history:", error)
  }
}

function generateOpeningMessageFromHistory() {
  const history = getConversationHistory()
  if (history.length === 0) {
    return "Hey Boss! I'm Beatrice. What's on your mind today?"
  }

  const lastConversation = history[history.length - 1]
  const recentTopics = history.slice(-5).map(h => h.user).join("; ")
  
  const openingMessages = [
    `Hey Boss! Last time we talked about "${lastConversation.user.substring(0, 50)}...". How's that going?`,
    `Welcome back, Boss! You mentioned "${lastConversation.user.substring(0, 50)}..." earlier. Any updates?`,
    `Hi Boss! I remember we were discussing "${lastConversation.user.substring(0, 50)}...". Want to continue that?`,
    `Hey Boss! Good to see you again. We were talking about "${lastConversation.user.substring(0, 50)}..." last time.`,
    `Welcome back, Boss! Based on our recent chats about "${recentTopics.substring(0, 80)}...", what's new?`,
  ]

  return openingMessages[Math.floor(Math.random() * openingMessages.length)]
}
import {
  auth,
  db,
  createGoogleProviderForScopes,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  ref,
  get,
  set,
  update,
} from "./firebase.js"

/**
 * @fileoverview Main entry point for the application.
 * Initializes and manages the UI, audio, video, and WebSocket interactions.
 * Now includes Memo AI integration to persist chat history and use it as long-term memory.
 */

// === DOM Elements ===
const logsContainer = document.getElementById("logs-container")
const messageInput = document.getElementById("message-input")
const sendButton = document.getElementById("send-button")
const micButton = document.getElementById("mic-button")
const micIcon = document.getElementById("mic-icon")
const audioVisualizer = document.getElementById("audio-visualizer")
const connectButton = document.getElementById("connect-button")
const cameraButton = document.getElementById("camera-button")
const cameraIcon = document.getElementById("camera-icon")
const flipCameraButton = document.getElementById("flip-camera-button")
const stopVideoButton = document.getElementById("stop-video")
const screenButton = document.getElementById("screen-button")
const screenIcon = document.getElementById("screen-icon")
const screenContainer = document.getElementById("screen-container")
const screenPreview = document.getElementById("screen-preview")
const videoContainer = document.getElementById("video-container")
const textStreamingArea = document.getElementById("text-streaming-area")
const conversationContainer = document.getElementById("conversation-container")
const inputAudioVisualizer = document.getElementById("input-audio-visualizer")
const micVisualizer = document.getElementById("mic-visualizer")
const appContainer = document.getElementById("app")
const attachButton = document.getElementById("attach-button")
const attachInput = document.getElementById("attach-input")
const attachmentChips = document.getElementById("attachment-chips")
const voiceSelect = document.getElementById("voice-select")
const sampleRateInput = document.getElementById("sample-rate-input")
const systemInstructionInput = document.getElementById("system-instruction")
const applyConfigButton = document.getElementById("apply-config")
const configToggle = document.getElementById("config-toggle")
const toggleLogs = document.getElementById("toggle-logs")
const logsWrapper = document.querySelector(".logs-wrapper")
const configContainer = document.getElementById("config-container")
const taskStage = document.getElementById("task-stage")
const taskStageTitle = document.getElementById("task-stage-title")
const taskStageSubtitle = document.getElementById("task-stage-subtitle")
const taskStageBody = document.getElementById("task-stage-body")
const taskStageStatus = document.getElementById("task-stage-status")
const taskStageClose = document.getElementById("task-stage-close")

// === Theme Switcher ===
const themeToggle = document.getElementById("theme-toggle")
const root = document.documentElement
const savedTheme = localStorage.getItem("theme") || "dark"
root.setAttribute("data-theme", savedTheme)
// No need to change text content anymore since we're using CSS to show the icon

themeToggle?.addEventListener("click", () => {
  const currentTheme = root.getAttribute("data-theme")
  const newTheme = currentTheme === "dark" ? "light" : "dark"
  root.setAttribute("data-theme", newTheme)
  localStorage.setItem("theme", newTheme)
  // No need to change text content anymore since we're using CSS to show the icon
})

// === State Variables ===
let isRecording = false
let audioStreamer = null
let audioCtx = null
let isConnected = false
let audioRecorder = null
let isVideoActive = false
let videoManager = null
let isScreenSharing = false
let screenRecorder = null
let isUsingTool = false
let processingMessage = null
let processingTimer = null
let processingStartedAt = 0
let lastProcessCueAt = 0
let activeToolLabel = "that"
let activeToolCall = null
let currentTaskStageTitle = "Working on it"
let taskNarrationTimer = null
let taskStageAutoCloseTimer = null
let lastToolResultSummary = ""

const PROCESSING_IDLE_TEXTS = [
  "Working on it",
  "Checking that",
  "Still with you",
  "Almost there",
]

const TOOL_LABELS = {
  gmail: "your email",
  calendar: "your calendar",
  drive: "Drive",
  sheets: "Sheets",
  slides: "Slides",
  tasks: "your tasks",
  googleSearch: "search",
  weather: "the weather",
  geolocation: "your location",
  get_weather_on_date: "the weather",
  belgium_signature_advisor: "Belgian signature guidance",
  belgium_company_lookup: "Belgian company lookup",
  belgium_vat_check: "VAT validation",
  belgium_peppol_readiness: "Peppol readiness",
  belgiumBusiness: "Belgian business tools",
  create_document_artifact: "document generator",
  documentGenerator: "document generator",
  signature: "Belgian signature guidance",
  company: "Belgian company lookup",
  vat: "VAT validation",
  peppol: "Peppol readiness",
  contract: "contract document",
  invoice: "invoice document",
  nda: "NDA document",
  proposal: "proposal document",
}

const TOOL_ACTION_VERBS = {
  create: "creating",
  read: "checking",
  update: "updating",
  delete: "deleting",
  list: "checking",
  list_tasklists: "checking",
  search: "searching",
  send: "sending",
  append: "updating",
  advise: "checking",
}

const PROCESS_CUES = [
  "Yep, I’m on it.",
  "Okay, checking that now.",
  "Got you, I’m working on it.",
  "Sure, I’ll pull that up.",
  "Alright, one sec — I’m handling that.",
]

const TASK_NARRATION_CUES = [
  "Okay boss, I’m checking this now.",
  "Alright, I’m looking at the result as it comes in.",
  "Mm-hm, give me a second, I’m lining this up.",
  "Okay, so this is processing right now.",
  "Yep, still on it — I’ll show the result here.",
  "Alright, let me make this clean for you.",
  "Okay boss, I’m shaping the finished result now.",
  "Mm, alright — this is coming together, give me a second.",
  "Okay, I’m checking how it looks on screen now.",
  "One moment boss, I’m making sure this is usable.",
]

const QUICK_TOOL_TAKEOVER_CUES = [
  "Okay, you want that one — got you, I’ll handle it now.",
  "Yes boss, I see the command. I’m switching to that task.",
  "Alright, I’ll pause this and run that command now.",
  "Got it — I’m taking that shortcut and processing it now.",
  "Okay, yes, I’ll handle this one right away.",
  "Oh yes, got you boss — I’ll switch to that and handle it now.",
  "Okay, I’m cutting over to that task now.",
]

const TURN_BREAK_CUES = [
  "Ah, yeah—go ahead, what was that?",
  "Mm-hm, okay, I’m listening—what were you saying?",
  "Ahm, yes, got you—tell me.",
  "Okay, okay, I’m with you—go ahead.",
  "Yep, I’ll pause there—what was that?",
]
let lastTurnBreakCueAt = 0


function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function humanizeToolName(name) {
  return TOOL_LABELS[name] || String(name || "tool").replace(/[_-]+/g, " ")
}

function summarizeValue(value, depth = 0) {
  if (value == null) return ""
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  if (Array.isArray(value)) {
    if (!value.length) return "No items returned"
    return value.slice(0, 5).map((item, idx) => `${idx + 1}. ${summarizeValue(item, depth + 1)}`).join("\n")
  }
  if (typeof value === "object") {
    const preferred = ["message", "summary", "title", "name", "description", "status", "url", "formattedAddress", "vatNumber", "recommendation", "nextStep"]
    const lines = []
    preferred.forEach((key) => {
      if (value[key] != null && lines.length < 8) lines.push(`${key}: ${summarizeValue(value[key], depth + 1)}`)
    })
    Object.entries(value).forEach(([key, val]) => {
      if (preferred.includes(key) || lines.length >= 8) return
      if (typeof val === "object" && depth > 1) return
      const text = summarizeValue(val, depth + 1)
      if (text) lines.push(`${key}: ${text}`)
    })
    return lines.join("\n") || "Result received"
  }
  return String(value)
}

function resultToCards(response) {
  const responses = response?.functionResponses || []
  return responses.map((item) => {
    const name = item?.name || "tool"
    const body = item?.response || {}
    const ok = body.success !== false && !body.error
    const output = ok ? body.output : (body.error || "The tool returned an error")
    return {
      name,
      label: humanizeToolName(name),
      ok,
      elapsedMs: body.elapsedMs,
      text: summarizeValue(output),
      raw: output,
    }
  })
}


function getArtifactStorageKey(id) {
  return `beatrice_document_artifact_${id}`
}

function isDocumentArtifact(value) {
  return value && typeof value === "object" && value.artifactType === "document_artifact" && value.html
}

function saveDocumentArtifact(artifact) {
  if (!isDocumentArtifact(artifact)) return null
  try {
    localStorage.setItem(getArtifactStorageKey(artifact.id), JSON.stringify(artifact))
    localStorage.setItem("beatrice_last_document_artifact_id", artifact.id)
  } catch (error) {
    Logger.warn?.("Could not store document artifact", error)
  }
  return artifact.id
}

function loadDocumentArtifact(id) {
  try {
    const raw = localStorage.getItem(getArtifactStorageKey(id || localStorage.getItem("beatrice_last_document_artifact_id")))
    return raw ? JSON.parse(raw) : null
  } catch (error) {
    Logger.warn?.("Could not load document artifact", error)
    return null
  }
}

function listDocumentArtifacts() {
  const artifacts = []
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith("beatrice_document_artifact_")) continue
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const artifact = JSON.parse(raw)
      if (isDocumentArtifact(artifact)) artifacts.push(artifact)
    }
  } catch (error) {
    Logger.warn?.("Could not list document artifacts", error)
  }
  return artifacts.sort((a, b) => String(b.createdAt || b.id || "").localeCompare(String(a.createdAt || a.id || ""))).slice(0, 20)
}

function isHistoryPanel(value) {
  return value && typeof value === "object" && value.artifactType === "history_panel"
}

function getDocumentDownload(artifact, format) {
  const base = artifact?.filenameBase || "document"
  const map = {
    html: { filename: `${base}.html`, mime: "text/html", content: artifact?.html || "" },
    word: { filename: `${base}.doc`, mime: "application/msword", content: artifact?.wordHtml || artifact?.html || "" },
    csv: { filename: `${base}.csv`, mime: "text/csv", content: artifact?.csv || artifact?.plainText || "" },
    ppt: { filename: `${base}.ppt`, mime: "application/vnd.ms-powerpoint", content: artifact?.pptHtml || artifact?.html || "" },
  }
  return map[format] || map.html
}

function downloadDocumentArtifact(artifact, format) {
  const item = getDocumentDownload(artifact, format)
  const blob = new Blob([item.content], { type: `${item.mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = item.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 500)
}

function printDocumentArtifact(artifact) {
  if (!artifact?.html) return
  const iframe = document.createElement("iframe")
  iframe.className = "print-frame"
  iframe.setAttribute("aria-hidden", "true")
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument || iframe.contentWindow?.document
  doc.open()
  doc.write(artifact.html)
  doc.close()
  iframe.onload = () => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    window.setTimeout(() => iframe.remove(), 1000)
  }
}

async function copyDocumentArtifact(artifact) {
  const text = artifact?.plainText || artifact?.title || "Document ready"
  try {
    await navigator.clipboard.writeText(text)
    logMessage("Copied document content.", "system")
  } catch (error) {
    Logger.warn?.("Clipboard copy failed", error)
    logMessage("Could not copy the document from this browser.", "system")
  }
}

function shareDocumentArtifact(artifact) {
  const subject = encodeURIComponent(artifact?.title || "Generated document")
  const body = encodeURIComponent(`Hi,\n\nI prepared this document: ${artifact?.title || "document"}.\n\nPlease review the attached/downloaded copy.\n`)
  window.location.href = `mailto:?subject=${subject}&body=${body}`
}

async function askGmailToSendArtifact(artifact) {
  if (!artifact?.id) return
  const prompt = `Use the gmail function now with action: send_document, documentArtifactId: ${artifact.id}, attachmentFormat: word, subject: ${artifact.title}, body: Hi, please find the generated document attached. Do not ask me a follow-up first unless you need the recipient email address.`
  await interruptForQuickTool("gmail")
  messageInput.value = prompt
  await handleSendMessage({ source: "quick-tool", toolName: "gmail" })
}

function renderDocumentArtifactHTML(artifact) {
  const id = saveDocumentArtifact(artifact)
  const safeTitle = escapeHTML(artifact.title || "Generated document")
  const docType = escapeHTML(String(artifact.documentType || "document").replace(/_/g, " "))
  const escapedSrc = escapeHTML(artifact.html || "")
  return `
    <article class="document-artifact-card" data-artifact-id="${escapeHTML(id)}">
      <div class="document-artifact-toolbar">
        <div>
          <span class="document-artifact-kicker">${docType}</span>
          <h3>${safeTitle}</h3>
        </div>
        <div class="document-artifact-actions" aria-label="Document actions">
          <button type="button" data-artifact-action="pdf" data-artifact-id="${escapeHTML(id)}" title="Print or save as PDF"><i class="ph ph-printer"></i><span>PDF</span></button>
          <button type="button" data-artifact-action="word" data-artifact-id="${escapeHTML(id)}" title="Download Word"><i class="ph ph-file-doc"></i><span>Word</span></button>
          <button type="button" data-artifact-action="html" data-artifact-id="${escapeHTML(id)}" title="Download HTML"><i class="ph ph-code"></i><span>HTML</span></button>
          <button type="button" data-artifact-action="csv" data-artifact-id="${escapeHTML(id)}" title="Download CSV"><i class="ph ph-file-csv"></i><span>CSV</span></button>
          <button type="button" data-artifact-action="ppt" data-artifact-id="${escapeHTML(id)}" title="Download PPT"><i class="ph ph-file-ppt"></i><span>PPT</span></button>
          <button type="button" data-artifact-action="copy" data-artifact-id="${escapeHTML(id)}" title="Copy"><i class="ph ph-copy"></i><span>Copy</span></button>
          <button type="button" data-artifact-action="share" data-artifact-id="${escapeHTML(id)}" title="Share by email"><i class="ph ph-share-network"></i><span>Share</span></button>
          <button type="button" data-artifact-action="gmail" data-artifact-id="${escapeHTML(id)}" title="Send through Gmail"><i class="ph ph-envelope-simple"></i><span>Gmail</span></button>
        </div>
      </div>
      <div class="document-live-frame-wrap">
        <iframe class="document-live-frame" title="${safeTitle}" sandbox="allow-same-origin" scrolling="yes" srcdoc="${escapedSrc}"></iframe>
      </div>
    </article>
  `
}


function renderHistoryPanelHTML(panel) {
  const conversations = Array.isArray(panel.conversations) ? panel.conversations.slice(-8).reverse() : []
  const tasks = Array.isArray(panel.tasks) ? panel.tasks.slice(-10).reverse() : []
  const documents = Array.isArray(panel.documents) ? panel.documents : []
  return `
    <article class="history-panel-card">
      <section class="history-section">
        <h3><i class="ph ph-clock-counter-clockwise"></i> Recent documents</h3>
        <div class="history-list">
          ${documents.length ? documents.map((doc) => `
            <button type="button" class="history-row history-document-row" data-history-action="open-document" data-artifact-id="${escapeHTML(doc.id)}">
              <span><strong>${escapeHTML(doc.title || "Generated document")}</strong><small>${escapeHTML(doc.documentType || "document")} · ${escapeHTML(String(doc.createdAt || "").slice(0, 10))}</small></span>
              <i class="ph ph-arrow-square-out"></i>
            </button>
          `).join("") : `<div class="history-empty">No generated documents yet.</div>`}
        </div>
      </section>
      <section class="history-section">
        <h3><i class="ph ph-list-checks"></i> Recent processes</h3>
        <div class="history-list">
          ${tasks.length ? tasks.map((task) => `
            <div class="history-row">
              <span><strong>${escapeHTML(task.label || task.tool || "Tool process")}</strong><small>${escapeHTML(task.status || "recorded")} · ${new Date(task.timestamp || Date.now()).toLocaleString()}</small></span>
            </div>
          `).join("") : `<div class="history-empty">No recorded tool processes yet.</div>`}
        </div>
      </section>
      <section class="history-section">
        <h3><i class="ph ph-chat-circle-text"></i> Recent conversation</h3>
        <div class="history-list">
          ${conversations.length ? conversations.map((turn) => `
            <div class="history-row stacked">
              <strong>${escapeHTML(String(turn.user || "").slice(0, 120))}</strong>
              <small>${escapeHTML(String(turn.assistant || "").slice(0, 180))}</small>
            </div>
          `).join("") : `<div class="history-empty">No conversation history yet.</div>`}
        </div>
      </section>
    </article>
  `
}

function renderToolResultHTML(card) {
  if (isDocumentArtifact(card.raw)) {
    return renderDocumentArtifactHTML(card.raw)
  }
  if (isHistoryPanel(card.raw)) {
    return renderHistoryPanelHTML(card.raw)
  }
  const badge = card.ok ? "Done" : "Needs attention"
  const elapsed = card.elapsedMs ? `${(card.elapsedMs / 1000).toFixed(1)}s` : ""
  const lines = String(card.text || "Result received").split("\n").filter(Boolean).slice(0, 12)
  return `
    <article class="task-result-card ${card.ok ? "ok" : "error"}">
      <div class="task-result-head">
        <div>
          <div class="task-result-tool">${escapeHTML(card.label)}</div>
          <div class="task-result-meta">${escapeHTML([badge, elapsed].filter(Boolean).join(" · "))}</div>
        </div>
        <span class="task-result-badge">${escapeHTML(badge)}</span>
      </div>
      <div class="task-result-lines">
        ${lines.map((line) => `<div>${escapeHTML(line)}</div>`).join("")}
      </div>
    </article>
  `
}

function showTaskStage({ title = "Working on it", subtitle = "I’m processing this now.", state = "active", bodyHTML = "" } = {}) {
  if (!taskStage) return
  currentTaskStageTitle = title
  taskStage.classList.remove("stage-active", "stage-done", "stage-error", "stage-fading", "stage-document")
  taskStage.classList.add("stage-visible", `stage-${state}`)
  const isDocumentStage = bodyHTML.includes("document-artifact-card")
  if (isDocumentStage) taskStage.classList.add("stage-document")
  appContainer?.classList.toggle("document-mode", isDocumentStage)
  taskStage.setAttribute("aria-hidden", "false")
  if (taskStageTitle) taskStageTitle.textContent = title
  if (taskStageSubtitle) taskStageSubtitle.textContent = subtitle
  if (taskStageStatus) taskStageStatus.textContent = state === "active" ? "Processing" : state === "error" ? "Needs review" : "Complete"
  if (taskStageBody && bodyHTML) taskStageBody.innerHTML = bodyHTML
  if (taskStageAutoCloseTimer) {
    clearTimeout(taskStageAutoCloseTimer)
    taskStageAutoCloseTimer = null
  }
}

function hideTaskStage() {
  if (!taskStage) return
  taskStage.classList.add("stage-fading")
  window.setTimeout(() => {
    taskStage.classList.remove("stage-visible", "stage-active", "stage-done", "stage-error", "stage-fading", "stage-document")
    appContainer?.classList.remove("document-mode")
    taskStage.setAttribute("aria-hidden", "true")
  }, 260)
}

function setTaskStageWorking(toolCall) {
  const workText = summarizeToolCall(toolCall)
  const calls = toolCall?.functionCalls || []
  const icons = calls.map((call) => `<div class="task-mini-card"><span>${escapeHTML(humanizeToolName(call.name))}</span><small>${escapeHTML(summarizeValue(call.args).split("\n")[0] || "Running")}</small></div>`).join("")
  showTaskStage({
    title: workText,
    subtitle: "I’m running the function tool now. You’ll see the result here as soon as it finishes.",
    state: "active",
    bodyHTML: `<div class="task-stage-loader"><span></span><span></span><span></span></div><div class="task-mini-grid">${icons}</div>`,
  })
}

function setTaskStageResult(response, { error = null } = {}) {
  const cards = resultToCards(response)
  const failed = Boolean(error) || cards.some((card) => !card.ok)
  const bodyHTML = cards.length
    ? cards.map(renderToolResultHTML).join("")
    : `<article class="task-result-card ${failed ? "error" : "ok"}"><div class="task-result-lines"><div>${escapeHTML(error?.message || "Task completed.")}</div></div></article>`
  const hasDocument = cards.some((card) => isDocumentArtifact(card.raw))
  const title = failed ? "Task needs a quick check" : hasDocument ? "Document ready" : "Task completed"
  const subtitle = failed
    ? "Something did not complete cleanly. I kept the useful details on screen."
    : hasDocument
      ? "The finished document is live on screen. You can download, print, copy, share, or send it through Gmail."
      : "Here’s the result I got back from the function tool."
  lastToolResultSummary = cards.map((card) => `${card.label}: ${card.ok ? "done" : "error"}`).join("; ")
  showTaskStage({ title, subtitle, state: failed ? "error" : "done", bodyHTML })
}

function sendLiveTaskNarrationCue(text, { final = false } = {}) {
  if (!isConnected || !client || !text) return
  try {
    client.send([{
      text: `Speak this as a short Live Audio progress update only. Do not call a tool from this update. Do not explain implementation details. Keep it natural and boss-facing: ${text}`
    }], true)
    if (!final) logMessage(`Live progress cue requested: ${text}`, "system")
  } catch (error) {
    Logger.error("Failed to send Live Audio progress cue:", error)
  }
}

function startTaskNarration(toolCall) {
  stopTaskNarration()
  const firstCue = pickProcessCue(toolCall)

  // Browser Web Speech is intentionally not used. These cues are routed
  // through the Gemini Live Audio session so there is one audible voice only.
  window.setTimeout(() => {
    if (!activeToolCall) return
    sendLiveTaskNarrationCue(firstCue)
  }, 550)

  let cueIndex = 0
  taskNarrationTimer = window.setInterval(() => {
    if (!activeToolCall) return
    cueIndex += 1
    const elapsed = Math.max(3, Math.round((Date.now() - processingStartedAt) / 1000))
    const cue = [
      `One sec boss, this is still running. I’m keeping it on screen for you.`,
      `Okay boss, I’m still handling ${activeToolLabel}. It has been about ${elapsed} seconds.`,
      `Still with you boss. I’m waiting for the result and I’ll show it as soon as it lands.`,
      `Alright, give me a moment boss, I’m keeping this task active.`,
    ][cueIndex % 4]
    sendLiveTaskNarrationCue(cue)
  }, 4500)
}

function stopTaskNarration() {
  if (taskNarrationTimer) {
    clearInterval(taskNarrationTimer)
    taskNarrationTimer = null
  }
}

async function interruptForQuickTool(toolName) {
  const label = humanizeToolName(toolName)
  if (currentStreamingMessage) {
    finalizeStreamingMessage(currentStreamingMessage)
    currentStreamingMessage = null
  }
  await audioStreamer?.fadeOutAndReset?.(CONFIG.AUDIO?.INTERRUPT_FADE_MS || 200)
  showTaskStage({
    title: `Running ${label}`,
    subtitle: "I paused the current audio and sent this command to the Live Audio agent immediately.",
    state: "active",
    bodyHTML: `<div class="task-stage-loader"><span></span><span></span><span></span></div><div class="task-mini-grid"><div class="task-mini-card"><span>${escapeHTML(label)}</span><small>Command sent to Beatrice</small></div></div>`,
  })
}

function pickTurnBreakCue() {
  return TURN_BREAK_CUES[Math.floor(Math.random() * TURN_BREAK_CUES.length)]
}

function speakTurnBreakCue(text) {
  // Disabled by design: browser Web Speech is not used.
  // All audible assistant output must come from Gemini Live Audio.
}
function speakImmediateCue(text, { volume = 0.68, rate = 1.07 } = {}) {
  // Disabled by design: browser Web Speech is not used.
}


function pickProcessCue(toolCall) {
  const call = toolCall?.functionCalls?.[0]
  const toolName = call?.name || "tool"
  const args = call?.args || {}
  const target = TOOL_LABELS[toolName] || toolName
  const verb = TOOL_ACTION_VERBS[args.action] || "working on"

  const specific = [
    `Yep, I’m ${verb} ${target} now.`,
    `Okay, I’m ${verb} ${target}.`,
    `Got it — ${verb} ${target}.`,
  ]

  return specific[Math.floor(Math.random() * specific.length)] || PROCESS_CUES[Math.floor(Math.random() * PROCESS_CUES.length)]
}

function speakProcessCue(text) {
  // Disabled by design: browser Web Speech is not used.
}

function summarizeToolCall(toolCall) {
  const calls = toolCall?.functionCalls || []
  if (!calls.length) return "Working on it"
  const labels = calls.map((call) => {
    const toolName = call.name
    const args = call.args || {}
    const target = TOOL_LABELS[toolName] || toolName
    const verb = TOOL_ACTION_VERBS[args.action] || "working on"
    return `${verb} ${target}`
  })
  activeToolLabel = labels.join(" and ")
  return `${activeToolLabel.charAt(0).toUpperCase()}${activeToolLabel.slice(1)}`
}

function setProcessingBubble(text, state = "active") {
  if (!conversationContainer) return
  if (!processingMessage) {
    processingMessage = document.createElement("div")
    processingMessage.className = "conversation-message ai process-message"
    processingMessage.innerHTML = `
      <div class="process-loader" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="message-text"></div>
    `
    conversationContainer.appendChild(processingMessage)
  }
  processingMessage.classList.remove("process-active", "process-done", "process-error")
  processingMessage.classList.add(`process-${state}`)
  const textElement = processingMessage.querySelector(".message-text")
  if (textElement) textElement.textContent = text
  conversationContainer.scrollTop = conversationContainer.scrollHeight
}

function startProcessFeedback(toolCall) {
  isUsingTool = true
  activeToolCall = toolCall
  processingStartedAt = Date.now()
  const workText = summarizeToolCall(toolCall)

  setProcessingBubble(`${workText}...`, "active")
  saveTaskToHistory({ tool: activeToolLabel, label: workText, status: "started" })
  setTaskStageWorking(toolCall)
  startTaskNarration(toolCall)

  if (processingTimer) clearInterval(processingTimer)
  let tick = 0
  processingTimer = setInterval(() => {
    tick += 1
    const elapsed = Math.max(1, Math.round((Date.now() - processingStartedAt) / 1000))
    const phrase = PROCESSING_IDLE_TEXTS[tick % PROCESSING_IDLE_TEXTS.length]
    setProcessingBubble(`${phrase} — ${activeToolLabel} (${elapsed}s)`, "active")
    if (taskStageSubtitle && taskStage?.classList.contains("stage-active")) {
      taskStageSubtitle.textContent = `${phrase}. ${activeToolLabel} is still running — ${elapsed}s.`
    }
  }, 1800)
}

function stopProcessFeedback({ error = null } = {}) {
  if (processingTimer) {
    clearInterval(processingTimer)
    processingTimer = null
  }
  stopTaskNarration()
  isUsingTool = false
  activeToolCall = null

  if (!processingMessage) return
  const elapsed = Date.now() - processingStartedAt
  const seconds = elapsed > 900 ? ` in ${(elapsed / 1000).toFixed(1)}s` : ""
  setProcessingBubble(error ? "That task hit a snag." : `Done${seconds}.`, error ? "error" : "done")

  const oldMessage = processingMessage
  processingMessage = null
  window.setTimeout(() => {
    oldMessage?.classList.add("process-fade")
    window.setTimeout(() => oldMessage?.remove(), 320)
  }, error ? 2600 : 1100)
}

async function smoothBreakAndListen() {
  if (currentStreamingMessage) {
    finalizeStreamingMessage(currentStreamingMessage)
    currentStreamingMessage = null
  }
  await audioStreamer?.fadeOutAndReset?.(CONFIG.AUDIO?.INTERRUPT_FADE_MS || 200)
  // Keep the mic open. Live API interruption is driven by realtimeInput, so listening continues immediately.
}

// Global variables for Memo AI integration – store latest conversation turn
let lastUserMessage = ""
let lastAssistantMessage = ""

// Current streaming message for conversation display
let currentStreamingMessage = null


// === Modern frontend helpers ===
const mediaLayer = document.getElementById("mediaLayer")
const pipWindow = document.getElementById("pipWindow")

function setConnectButtonLabel(label, connected = false) {
  connectButton.innerHTML = connected
    ? '<i class="ph-fill ph-phone-x"></i><span>End</span>'
    : '<i class="ph-fill ph-plugs"></i><span>Connect</span>'
  if (label && !connected) {
    connectButton.querySelector("span").textContent = label
  }
  connectButton.classList.toggle("connected", connected)
}

function setButtonActive(button, activeClass, active) {
  button.classList.toggle(activeClass, Boolean(active))
}

function setPhosphorFill(icon, filled) {
  if (!icon) return
  icon.classList.toggle("ph-fill", Boolean(filled))
  icon.classList.toggle("ph", !filled)
}

function setMicVisualState() {
  setButtonActive(micButton, "active-mic", isRecording)
  micIcon.className = isRecording ? "ph-fill ph-microphone" : "ph-fill ph-microphone-slash"
  audioVisualizer.classList.toggle("active", isRecording)
}

function setMediaLayerState(state) {
  mediaLayer?.classList.remove("camera-active", "screen-active")
  if (state === "camera") mediaLayer?.classList.add("camera-active")
  if (state === "screen") mediaLayer?.classList.add("screen-active")
  // Hide the streaming chat when video / screen share is active so they fully fill the frame
  appContainer?.classList.toggle("media-active", state === "camera" || state === "screen")
}

// === Multimodal Client ===
const geminiLiveUrl = `${CONFIG.API.BASE_URL}/google.ai.generativelanguage.${CONFIG.API.VERSION}.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(CONFIG.API.KEY)}`
const client = new MultimodalLiveClient({ url: geminiLiveUrl, apiKey: CONFIG.API.KEY })

// === Initialize Configuration Values ===
voiceSelect.value = CONFIG.VOICE.NAME
sampleRateInput.value = CONFIG.AUDIO.OUTPUT_SAMPLE_RATE
systemInstructionInput.value = CONFIG.SYSTEM_INSTRUCTION.TEXT

// Configuration presets
const CONFIG_PRESETS = {
  friendly: {
    voice: "Aoede",
    sampleRate: 27000,
    systemInstruction: "You are a friendly and warm AI assistant. Use a casual, approachable tone and be encouraging.",
  },
  professional: {
    voice: "Charon",
    sampleRate: 24000,
    systemInstruction:
      "You are a professional AI expert. Maintain a formal tone, be precise and thorough in your explanations. Focus on accuracy and clarity in all interactions.",
  },
  tired: {
    voice: "Aoede",
    sampleRate: 16000,
    systemInstruction:
      "You are very tired, exhausted, and grumpy. Respond in a lazy and unenthusiastic tone unless absolutely necessary.",
  },
}

/**
 * Updates the configuration and reconnects if needed.
 */
async function updateConfiguration() {
  const newVoice = voiceSelect.value
  const newSampleRate = Number.parseInt(sampleRateInput.value)
  const newInstruction = systemInstructionInput.value.trim()

  if (isNaN(newSampleRate) || newSampleRate < 1000 || newSampleRate > 48000) {
    logMessage("Invalid sample rate. Must be between 1000 and 48000 Hz.", "system")
    return
  }

  CONFIG.VOICE.NAME = newVoice
  CONFIG.AUDIO.OUTPUT_SAMPLE_RATE = newSampleRate
  CONFIG.SYSTEM_INSTRUCTION.TEXT = newInstruction

  localStorage.setItem("gemini_voice", newVoice)
  localStorage.setItem("gemini_output_sample_rate", newSampleRate.toString())
  localStorage.setItem("gemini_system_instruction", newInstruction)

  if (audioStreamer) {
    audioStreamer.stop()
    audioStreamer = null
  }

  if (isConnected) {
    logMessage("Reconnecting to apply configuration changes...", "system")
    await disconnectFromWebsocket()
    await connectToWebsocket()
  }

  logMessage("Configuration updated successfully", "system")
  if (window.innerWidth <= 768) {
    configContainer.classList.remove("active")
    configToggle.classList.remove("active")
  }
}

// Load saved configuration if exists
if (localStorage.getItem("gemini_voice")) {
  CONFIG.VOICE.NAME = localStorage.getItem("gemini_voice")
  voiceSelect.value = CONFIG.VOICE.NAME
}
if (localStorage.getItem("gemini_output_sample_rate")) {
  CONFIG.AUDIO.OUTPUT_SAMPLE_RATE = Number.parseInt(localStorage.getItem("gemini_output_sample_rate"))
  sampleRateInput.value = CONFIG.AUDIO.OUTPUT_SAMPLE_RATE
}
if (localStorage.getItem("gemini_system_instruction")) {
  CONFIG.SYSTEM_INSTRUCTION.TEXT = localStorage.getItem("gemini_system_instruction")
  systemInstructionInput.value = CONFIG.SYSTEM_INSTRUCTION.TEXT
}

applyConfigButton.addEventListener("click", updateConfiguration)
configToggle.addEventListener("click", () => {
  configContainer.classList.toggle("active")
  configToggle.classList.toggle("active")
})
document.addEventListener("click", (event) => {
  if (!configContainer.contains(event.target) && !configToggle.contains(event.target) && window.innerWidth > 768) {
    configContainer.classList.remove("active")
    configToggle.classList.remove("active")
  }
})
configContainer.addEventListener("click", (event) => {
  event.stopPropagation()
})
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    configContainer.classList.remove("active")
    configToggle.classList.remove("active")
  }
})
toggleLogs.addEventListener("click", toggleServerLogs)
function handleMobileView() {
  if (window.innerWidth <= 768) {
    logsWrapper.classList.add("collapsed")
    // No need to change text content anymore since we're using CSS to show the icon
  } else {
    logsWrapper.classList.remove("collapsed")
    // No need to change text content anymore since we're using CSS to show the icon
  }
}
window.addEventListener("resize", handleMobileView)
handleMobileView()
document.querySelectorAll(".preset-button").forEach((button) => {
  button.addEventListener("click", () => {
    const preset = CONFIG_PRESETS[button.dataset.preset]
    if (preset) {
      voiceSelect.value = preset.voice
      sampleRateInput.value = preset.sampleRate
      systemInstructionInput.value = preset.systemInstruction
      updateConfiguration()
      button.style.backgroundColor = "var(--primary-color)"
      button.style.color = "white"
      setTimeout(() => {
        button.style.backgroundColor = ""
        button.style.color = ""
      }, 200)
    }
  })
})

/**
 * Logs a message to the logs container.
 */
function logMessage(message, type = "info") {
  const timestamp = new Date().toLocaleTimeString()
  const logEntry = document.createElement("div")
  logEntry.className = `log-entry ${type}`
  
  let emoji = "📝"
  switch (type) {
    case "system":
      emoji = "⚙️"
      break
    case "user":
      emoji = "👤"
      break
    case "ai":
      emoji = "🤖"
      break
    case "error":
      emoji = "❌"
      break
    case "success":
      emoji = "✅"
      break
  }
  
  logEntry.innerHTML = `
    <span class="timestamp">${timestamp}</span>
    <span class="emoji">${emoji}</span>
    <span class="message">${message}</span>
  `
  
  logsContainer.appendChild(logEntry)
  logsContainer.scrollTop = logsContainer.scrollHeight
}

/**
 * Adds a message to the conversation text streaming area.
 */
function addConversationMessage(text, type = "ai") {
  const messageDiv = document.createElement("div")
  messageDiv.className = `conversation-message ${type}`
  
  messageDiv.innerHTML = `
    <div class="message-text">${text}</div>
  `
  
  conversationContainer.appendChild(messageDiv)
  conversationContainer.scrollTop = conversationContainer.scrollHeight
}

/**
 * Adds a streaming message (updates in real-time).
 */
function addStreamingMessage(initialText = "", role = "ai") {
  const messageDiv = document.createElement("div")
  messageDiv.className = `conversation-message ${role} streaming`

  messageDiv.innerHTML = `
    <div class="message-text">${initialText}</div>
  `

  conversationContainer.appendChild(messageDiv)
  conversationContainer.scrollTop = conversationContainer.scrollHeight

  return messageDiv
}

/**
 * Updates a streaming message with new text.
 */
function updateStreamingMessage(messageElement, text) {
  const textElement = messageElement.querySelector(".message-text")
  if (textElement) {
    textElement.textContent = text
  }
  conversationContainer.scrollTop = conversationContainer.scrollHeight
}

/**
 * Finalizes a streaming message.
 */
function finalizeStreamingMessage(messageDiv) {
  messageDiv.classList.remove("streaming")
}

/**
 * Toggles server logs visibility.
 */
function toggleServerLogs() {
  const logsWrapper = document.querySelector(".logs-wrapper")
  if (logsWrapper) {
    logsWrapper.classList.toggle("hidden")
    const isHidden = logsWrapper.classList.contains("hidden")
    logMessage(isHidden ? "Server logs hidden" : "Server logs shown", "system")
  }
}

/**
 * Cleans AI response text to show only the actual response content.
 */
function cleanAIResponse(text) {
  // Remove code blocks and metadata
  let cleaned = text
    .replace(/```[\s\S]*?```/g, '') // Remove code blocks
    .replace(/```.*$/gm, '') // Remove incomplete code blocks
    .replace(/metadata:.*$/gm, '') // Remove metadata lines
    .replace(/thinking:.*$/gm, '') // Remove thinking lines
    .replace(/```/g, '') // Remove any remaining backticks
    .replace(/\*\*.*?\*\*/g, '') // Remove bold formatting
    .replace(/\*.*?\*/g, '') // Remove italic formatting
    .trim()
  
  // Split into lines and filter out empty or metadata-like lines
  const lines = cleaned.split('\n')
    .filter(line => {
      const trimmed = line.trim()
      return trimmed && 
             !trimmed.includes('metadata') && 
             !trimmed.includes('thinking') &&
             !trimmed.includes('```') &&
             !trimmed.match(/^[a-zA-Z_]+:.*$/) // Filter out key: value patterns
    })
    .join('\n')
  
  return lines
}

/**
 * Updates the microphone icon.
 */
function updateMicIcon() {
  setMicVisualState()
}

/**
 * Updates the audio visualizer.
 */
function renderBars(container, volume) {
  const bars = container?.querySelectorAll(".bar") || []
  bars.forEach((bar, index) => {
    const multiplier = 0.7 + index * 0.18
    // randomize a touch so the bars feel alive instead of moving in lockstep
    const jitter = 0.85 + Math.random() * 0.3
    const height = Math.max(4, Math.min(16, Math.round(volume * 16 * multiplier * jitter)))
    bar.style.height = `${height}px`
  })
}

function updateAudioVisualizer(volume, isInput = false) {
  if (isInput) {
    // legacy single-bar element (kept hidden for compat)
    const audioBar = inputAudioVisualizer?.querySelector(".audio-bar")
    if (audioBar) {
      audioBar.style.width = `${volume * 100}%`
      audioBar.classList.toggle("active", volume > 0)
    }
    // new bar-style visualizer at the mic button — synced look with the AI one
    renderBars(micVisualizer, volume)
    micVisualizer?.classList.toggle("active", volume > 0.02 || isRecording)
    return
  }

  renderBars(audioVisualizer, volume)
  audioVisualizer?.classList.toggle("active", volume > 0.02)
}

// === AI output visualizer sync ===
// Hooks an AnalyserNode onto the AudioStreamer's gainNode and drives the
// header visualizer in real-time so the bars actually reflect what the AI
// is saying instead of just toggling on/off.
let outputAnalyser = null
let outputAnalyserData = null
let outputRafId = null

function startOutputVisualizerLoop() {
  if (outputRafId) return
  const tick = () => {
    if (!outputAnalyser) {
      outputRafId = null
      return
    }
    outputAnalyser.getByteFrequencyData(outputAnalyserData)
    let sum = 0
    for (let i = 0; i < outputAnalyserData.length; i++) sum += outputAnalyserData[i]
    const avg = sum / outputAnalyserData.length / 255
    updateAudioVisualizer(avg, false)
    outputRafId = requestAnimationFrame(tick)
  }
  outputRafId = requestAnimationFrame(tick)
}

let analyserSourceNode = null
function attachOutputAnalyser() {
  if (!audioCtx || !audioStreamer) return
  try {
    if (!outputAnalyser) {
      outputAnalyser = audioCtx.createAnalyser()
      outputAnalyser.fftSize = 256
      outputAnalyser.smoothingTimeConstant = 0.7
      outputAnalyserData = new Uint8Array(outputAnalyser.frequencyBinCount)
    }
    // The streamer recreates its gainNode after stop() — reconnect when it changes.
    if (analyserSourceNode !== audioStreamer.gainNode) {
      analyserSourceNode = audioStreamer.gainNode
      // Tap the streamer's gain node in parallel — doesn't affect playback.
      analyserSourceNode?.connect(outputAnalyser)
    }
    startOutputVisualizerLoop()
  } catch (err) {
    Logger.warn?.("Failed to attach output analyser", err)
  }
}

/**
 * Initializes the audio context and streamer.
 */
async function ensureAudioInitialized() {
  if (!audioCtx) {
    audioCtx = new AudioContext()
  }
  if (!audioStreamer) {
    audioStreamer = new AudioStreamer(audioCtx)
    audioStreamer.sampleRate = CONFIG.AUDIO.OUTPUT_SAMPLE_RATE
    await audioStreamer.initialize()
  }
  attachOutputAnalyser()
  return audioStreamer
}

/**
 * Handles the microphone toggle.
 */
// === Mic input visualizer sync ===
// Runs a dedicated RAF loop reading the input analyser so the bars react
// smoothly to the live mic level instead of only when audio chunks ship.
let inputAnalyser = null
let inputAnalyserData = null
let inputSourceNode = null
let inputRafId = null

function startInputVisualizerLoop() {
  if (inputRafId) return
  const tick = () => {
    if (!inputAnalyser || !isRecording) {
      inputRafId = null
      updateAudioVisualizer(0, true)
      return
    }
    inputAnalyser.getByteFrequencyData(inputAnalyserData)
    // Use RMS-style average for a stable, voice-shaped response.
    let sum = 0
    for (let i = 0; i < inputAnalyserData.length; i++) {
      sum += inputAnalyserData[i] * inputAnalyserData[i]
    }
    const rms = Math.sqrt(sum / inputAnalyserData.length) / 255
    // Light gain so quiet speech still moves the bars; clamp to [0,1].
    const volume = Math.min(1, rms * 2.2)
    updateAudioVisualizer(volume, true)
    inputRafId = requestAnimationFrame(tick)
  }
  inputRafId = requestAnimationFrame(tick)
}

function stopInputVisualizerLoop() {
  if (inputRafId) {
    cancelAnimationFrame(inputRafId)
    inputRafId = null
  }
  if (inputSourceNode) {
    try { inputSourceNode.disconnect() } catch (_) { /* noop */ }
    inputSourceNode = null
  }
  inputAnalyser = null
  inputAnalyserData = null
  updateAudioVisualizer(0, true)
}

async function handleMicToggle() {
  if (!isRecording) {
    try {
      await ensureAudioInitialized()
      audioRecorder = new AudioRecorder()
      inputAnalyser = audioCtx.createAnalyser()
      inputAnalyser.fftSize = 512
      inputAnalyser.smoothingTimeConstant = 0.6
      inputAnalyserData = new Uint8Array(inputAnalyser.frequencyBinCount)
      await audioRecorder.start((base64Data) => {
        if (isUsingTool) {
          client.sendRealtimeInput([
            {
              mimeType: "audio/pcm;rate=16000",
              data: base64Data,
              interrupt: true,
            },
          ])
        } else {
          client.sendRealtimeInput([
            {
              mimeType: "audio/pcm;rate=16000",
              data: base64Data,
            },
          ])
        }
      })
      if (audioRecorder.stream) {
        inputSourceNode = audioCtx.createMediaStreamSource(audioRecorder.stream)
        inputSourceNode.connect(inputAnalyser)
      }
      await audioStreamer.resume()
      isRecording = true
      startInputVisualizerLoop()
      Logger.info("Microphone started")
      logMessage("Microphone started", "system")
      updateMicIcon()
    } catch (error) {
      Logger.error("Microphone error:", error)
      logMessage(`Error: ${error.message}`, "system")
      isRecording = false
      stopInputVisualizerLoop()
      updateMicIcon()
    }
  } else {
    if (audioRecorder && isRecording) {
      audioRecorder.stop()
    }
    isRecording = false
    stopInputVisualizerLoop()
    logMessage("Microphone stopped", "system")
    updateMicIcon()
  }
}

/**
 * Connects to the WebSocket server.
 */
async function connectToWebsocket() {
  const config = {
    model: CONFIG.API.MODEL_NAME,
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: CONFIG.VOICE.NAME,
          },
        },
      },
    },
    systemInstruction: {
      parts: [
        {
          text: CONFIG.SYSTEM_INSTRUCTION.TEXT,
        },
      ],
    },
    // Ask the server to transcribe both the user's mic input and the model's spoken output
    // so we can render live captions in the chat.
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    enableDefaultTools: CONFIG.PERFORMANCE?.ENABLE_DEFAULT_TOOLS === true,
  }
  try {
    await client.connect(config)
    isConnected = true
    setConnectButtonLabel("End", true)
    messageInput.disabled = false
    sendButton.disabled = false
    micButton.disabled = false
    cameraButton.disabled = false
    screenButton.disabled = false
    logMessage("Connected Flash Multimodal Live API", "system")
    const initAudioHandler = async () => {
      try {
        await ensureAudioInitialized()
        document.removeEventListener("click", initAudioHandler)
      } catch (error) {
        Logger.error("Audio initialization error:", error)
      }
    }
    document.addEventListener("click", initAudioHandler)
    logMessage("Audio initialized", "system")
  } catch (error) {
    const errorMessage = error.message || "Unknown error"
    Logger.error("Connection error:", error)
    logMessage(`Connection error: ${errorMessage}`, "system")
    isConnected = false
    setConnectButtonLabel("Connect", false)
    messageInput.disabled = true
    sendButton.disabled = true
    micButton.disabled = true
    cameraButton.disabled = true
    screenButton.disabled = true
  }
}

/**
 * Disconnects from the WebSocket server.
 */
function disconnectFromWebsocket() {
  client.disconnect()
  isConnected = false
  if (audioStreamer) {
    audioStreamer.stop()
    if (audioRecorder) {
      audioRecorder.stop()
      audioRecorder = null
    }
    isRecording = false
    updateMicIcon()
  }
  setConnectButtonLabel("Connect", false)
  messageInput.disabled = true
  sendButton.disabled = true
  micButton.disabled = true
  cameraButton.disabled = true
  screenButton.disabled = true
  logMessage("Disconnected from server", "system")
  if (videoManager) {
    stopVideo()
  }
  if (screenRecorder) {
    stopScreenSharing()
  }
}

/**
 * Handles sending a text message with Memo AI integration.
 * Retrieves relevant memories from Mem0 and appends them as context.
 */
async function handleSendMessage(options = {}) {
  const message = messageInput.value.trim()
  const hasAttachments = pendingAttachments.length > 0
  if (!message && !hasAttachments) return

  // Snapshot + clear pending attachments so subsequent sends don't re-include them.
  const attachments = pendingAttachments.slice()
  clearAttachments()

  if (message) {
    const visibleMessage = options.source === "quick-tool"
      ? `⚡ ${TOOL_LABELS[options.toolName] || options.toolName}: running sample command`
      : message
    logMessage(visibleMessage, "user")
    lastUserMessage = message
    addConversationMessage(visibleMessage, "user")
  } else {
    addConversationMessage(`📎 ${attachments.map(a => a.name).join(", ")}`, "user")
  }
  messageInput.value = ""

  // Build inlineData parts for any attachments + text part.
  const inlineParts = attachments.map(att => ({
    inlineData: { mimeType: att.mimeType, data: att.base64 },
  }))

  // Fast path: no blocking memory lookup.
  if (CONFIG.PERFORMANCE?.ENABLE_MEMORY !== true) {
    const parts = [...inlineParts]
    if (message) parts.push({ text: message })
    client.send(parts)
    return
  }

  let memoriesText = ""
  try {
    const memories = await searchMemory(
      message || "",
      "default",
      CONFIG.PERFORMANCE?.MEMORY_SEARCH_TIMEOUT_MS || 200
    )
    if (memories && memories.length > 0) {
      memoriesText = memories.map((entry) => entry.memory || entry.text || "").join("\n")
    }
  } catch (error) {
    Logger.error("Error retrieving memories:", error)
  }

  const compositeMessage = memoriesText ? `${message}

Context from past conversations:
${memoriesText}` : message
  const parts = [...inlineParts]
  if (compositeMessage) parts.push({ text: compositeMessage })
  client.send(parts)
}

// === Attachments ===
const pendingAttachments = [] // { name, mimeType, size, base64, url }
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024 // 20MB safety cap per file

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result || ""
      const comma = String(result).indexOf(",")
      resolve(comma >= 0 ? String(result).slice(comma + 1) : String(result))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function renderAttachmentChips() {
  if (!attachmentChips) return
  attachmentChips.innerHTML = ""
  if (pendingAttachments.length === 0) {
    attachmentChips.hidden = true
    attachButton?.classList.remove("has-files")
    return
  }
  attachmentChips.hidden = false
  attachButton?.classList.add("has-files")
  pendingAttachments.forEach((att, idx) => {
    const chip = document.createElement("div")
    chip.className = "attachment-chip"
    const isImage = att.mimeType.startsWith("image/")
    if (isImage && att.url) {
      const img = document.createElement("img")
      img.className = "chip-thumb"
      img.src = att.url
      img.alt = att.name
      chip.appendChild(img)
    } else {
      const icon = document.createElement("i")
      icon.className = "chip-icon ph ph-file"
      chip.appendChild(icon)
    }
    const name = document.createElement("span")
    name.className = "chip-name"
    name.textContent = att.name
    name.title = `${att.name} (${Math.round(att.size / 1024)} KB)`
    chip.appendChild(name)
    const remove = document.createElement("button")
    remove.type = "button"
    remove.className = "chip-remove"
    remove.setAttribute("aria-label", `Remove ${att.name}`)
    remove.innerHTML = '<i class="ph ph-x"></i>'
    remove.addEventListener("click", () => {
      if (att.url) URL.revokeObjectURL(att.url)
      pendingAttachments.splice(idx, 1)
      renderAttachmentChips()
    })
    chip.appendChild(remove)
    attachmentChips.appendChild(chip)
  })
}

function clearAttachments() {
  pendingAttachments.forEach(att => att.url && URL.revokeObjectURL(att.url))
  pendingAttachments.length = 0
  renderAttachmentChips()
  if (attachInput) attachInput.value = ""
}

async function handleAttachFiles(fileList) {
  const files = Array.from(fileList || [])
  for (const file of files) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      logMessage(`Attachment "${file.name}" exceeds 20MB limit and was skipped.`, "system")
      continue
    }
    try {
      const base64 = await fileToBase64(file)
      pendingAttachments.push({
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        base64,
        url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      })
    } catch (err) {
      Logger.error("Failed to read attachment:", err)
      logMessage(`Failed to read "${file.name}": ${err.message}`, "system")
    }
  }
  renderAttachmentChips()
}

attachButton?.addEventListener("click", () => attachInput?.click())
attachInput?.addEventListener("change", (e) => {
  handleAttachFiles(e.target.files)
})

// === Skills rail — true infinite loop ===
// Clone the chips multiple times and silently wrap the scroll position when
// the user gets near either end so they NEVER hit a boundary. This produces
// a seamless, endless horizontal scroll.
const SKILL_LOOP_COPIES = 4
document.querySelectorAll(".skills-row").forEach((row) => {
  const originals = Array.from(row.children)
  if (originals.length === 0) return
  for (let i = 0; i < SKILL_LOOP_COPIES - 1; i++) {
    originals.forEach((node) => row.appendChild(node.cloneNode(true)))
  }

  // One "copy" width = total scrollable / number of copies.
  const getCopyWidth = () => row.scrollWidth / SKILL_LOOP_COPIES

  // Park the scroll dead-center so the user has equal swipe room on both
  // sides — feels symmetric whether you flick left or right.
  requestAnimationFrame(() => {
    row.scrollLeft = (row.scrollWidth - row.clientWidth) / 2
  })

  // Silent wrap: when scroll drifts past the third copy, jump back by one
  // copy width; when it slips before the first, jump forward by one. The
  // visual content is identical at both positions so the user can't tell.
  let isWrapping = false
  row.addEventListener("scroll", () => {
    if (isWrapping) return
    const copy = getCopyWidth()
    if (!copy) return
    if (row.scrollLeft >= copy * (SKILL_LOOP_COPIES - 1)) {
      isWrapping = true
      row.scrollLeft -= copy
      requestAnimationFrame(() => { isWrapping = false })
    } else if (row.scrollLeft <= 0) {
      isWrapping = true
      row.scrollLeft += copy
      requestAnimationFrame(() => { isWrapping = false })
    }
  }, { passive: true })
})

// Event-delegated click handler so cloned chips work too.
// Every chip in the rail is intentionally backed by a real registered function tool.
document.querySelectorAll(".skills-row").forEach((row) => {
  row.addEventListener("click", async (e) => {
    const chip = e.target.closest(".skill-chip")
    if (!chip) return

    const action = chip.getAttribute("data-action")
    const prompt = chip.getAttribute("data-prompt")
    const toolName = chip.getAttribute("data-tool")

    if (action === "google-reauth") {
      chip.classList.add("is-running")
      chip.setAttribute("aria-busy", "true")
      try {
        await reauthenticateGoogleServices()
      } finally {
        chip.classList.remove("is-running")
        chip.removeAttribute("aria-busy")
      }
      return
    }

    if (!prompt || !toolName) return

    if (!isConnected) {
      logMessage("Not connected. Tap Connect first, then tap the shortcut again.", "system")
      return
    }

    chip.classList.add("is-running")
    chip.setAttribute("aria-busy", "true")
    window.setTimeout(() => {
      chip.classList.remove("is-running")
      chip.removeAttribute("aria-busy")
    }, 1800)

    await interruptForQuickTool(toolName)
    messageInput.value = `The user tapped the ${TOOL_LABELS[toolName] || toolName} command. Speak only through the Live Audio voice. Give a brief natural acknowledgement first, then execute the task immediately. ${prompt}`
    await handleSendMessage({ source: "quick-tool", toolName })
  })
})



taskStage?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-history-action]")
  if (!button) return
  event.preventDefault()
  event.stopPropagation()
  const action = button.getAttribute("data-history-action")
  if (action === "open-document") {
    const artifact = loadDocumentArtifact(button.getAttribute("data-artifact-id"))
    if (!artifact) {
      logMessage("That saved document could not be opened.", "system")
      return
    }
    showTaskStage({
      title: "Document history",
      subtitle: "Here is the saved document from your recent generated work.",
      state: "done",
      bodyHTML: renderDocumentArtifactHTML(artifact),
    })
  }
})

taskStage?.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-artifact-action]")
  if (!button) return
  event.preventDefault()
  event.stopPropagation()
  const artifact = loadDocumentArtifact(button.getAttribute("data-artifact-id"))
  if (!artifact) {
    logMessage("I can’t find that document anymore.", "system")
    return
  }
  const action = button.getAttribute("data-artifact-action")
  if (action === "pdf") return printDocumentArtifact(artifact)
  if (["html", "word", "csv", "ppt"].includes(action)) return downloadDocumentArtifact(artifact, action)
  if (action === "copy") return copyDocumentArtifact(artifact)
  if (action === "share") return shareDocumentArtifact(artifact)
  if (action === "gmail") return askGmailToSendArtifact(artifact)
})

taskStageClose?.addEventListener("click", hideTaskStage)

taskStage?.addEventListener("click", (event) => {
  if (event.target === taskStage) hideTaskStage()
})

// === Settings page ===
const settingsPanel = document.getElementById("settings-panel")
const settingsClose = document.getElementById("settings-close")
const settingsSave = document.getElementById("settings-save")
const settingUserName = document.getElementById("setting-user-name")
const settingAgentName = document.getElementById("setting-agent-name")
const settingPersona = document.getElementById("setting-persona")
const personaPresets = document.querySelectorAll(".persona-preset")
const kbUploadBtn = document.getElementById("kb-upload-btn")
const kbUploadInput = document.getElementById("kb-upload-input")
const kbList = document.getElementById("kb-list")

const PERSONA_PRESETS = {
  warm: "Warm, friendly, and encouraging. Speaks like a thoughtful close friend. Uses casual language with empathy. Keeps replies natural and conversational.",
  professional: "Professional, precise, and articulate. Maintains a formal but approachable tone. Focuses on clarity, accuracy, and structured answers.",
  playful: "Playful, witty, and a little cheeky. Light banter is fine. Quick on humor but never at the user's expense. Keeps energy high.",
  concise: "Concise and to the point. No filler, no preamble. Answers in the fewest words that fully address the question.",
}

const KB_STORAGE_KEY = "eburon_knowledge_base"
const SETTINGS_STORAGE_KEY = "eburon_settings"
let knowledgeBase = [] // [{ name, mimeType, size, base64, text }]

async function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      if (data.userName) settingUserName.value = data.userName
      if (data.agentName) settingAgentName.value = data.agentName
      if (data.persona) settingPersona.value = data.persona
    }
    
    // Load persona name and user name from localStorage with defaults
    const savedPersonaName = localStorage.getItem("persona_name")
    const savedUserName = localStorage.getItem("user_name")
    
    if (savedPersonaName && !settingAgentName.value) {
      settingAgentName.value = savedPersonaName
    } else if (!settingAgentName.value) {
      settingAgentName.value = CONFIG.PERSONA.DEFAULT_NAME
    }
    
    if (savedUserName && !settingUserName.value) {
      settingUserName.value = savedUserName
    } else if (!settingUserName.value) {
      settingUserName.value = CONFIG.PERSONA.DEFAULT_USER_NAME
    }
    
    const kbRaw = localStorage.getItem(KB_STORAGE_KEY)
    if (kbRaw) knowledgeBase = JSON.parse(kbRaw) || []
  } catch (err) {
    Logger.warn?.("Failed to load settings", err)
  }
  renderKbList()
}

function buildSystemInstruction() {
  const userName = settingUserName.value.trim() || localStorage.getItem("user_name") || CONFIG.PERSONA.DEFAULT_USER_NAME
  const agentName = settingAgentName.value.trim() || localStorage.getItem("persona_name") || CONFIG.PERSONA.DEFAULT_NAME
  const persona = settingPersona.value.trim()
  const parts = []
  if (agentName) parts.push(`Your name is ${agentName}.`)
  if (userName) parts.push(`The user prefers to be called ${userName}.`)
  if (persona) parts.push(`Behavior and tone: ${persona}`)
  
  // Add Google tools information
  if (CONFIG.GOOGLE_TOOLS?.ENABLED) {
    const toolDescriptions = CONFIG.GOOGLE_TOOLS.TOOLS.map(tool => 
      `- ${tool.name}: ${tool.description}`
    ).join("\n")
    parts.push(`You have access to the following function tools:\n\n${toolDescriptions}\n\nUse these tools when the user asks for help with emails, calendar, files, spreadsheets, presentations, tasks, location, Belgium business utilities, search, weather, or document artifacts. Some Google tools require Google OAuth; browser location requires permission; local Belgium and document tools do not require OAuth.`)
  }
  
  // Add conversation context from localStorage
  const history = getConversationHistory()
  if (history.length > 0) {
    const recentConversations = history.slice(-5).map(h => `User: ${h.user}\nAssistant: ${h.assistant}`).join("\n\n")
    parts.push(`Here are some recent conversations for context:\n\n${recentConversations}\n\nUse this context to provide more personalized and relevant responses.`)
  }
  
  if (knowledgeBase.length > 0) {
    const kbText = knowledgeBase
      .filter((f) => f.text)
      .map((f) => `--- ${f.name} ---\n${f.text}`)
      .join("\n\n")
    if (kbText) {
      parts.push(`You have the following knowledge base provided by the user. Reference it when relevant:\n\n${kbText}`)
    } else {
      parts.push(`The user uploaded these files as reference: ${knowledgeBase.map((f) => f.name).join(", ")}.`)
    }
  }
  // Preserve any base instruction the app already had
  const base = CONFIG.SYSTEM_INSTRUCTION.TEXT && !CONFIG.SYSTEM_INSTRUCTION.TEXT.startsWith("[USER_PERSONA]")
    ? CONFIG.SYSTEM_INSTRUCTION.TEXT
    : ""
  return [base, parts.length ? `[USER_PERSONA]\n${parts.join("\n\n")}` : ""].filter(Boolean).join("\n\n")
}

async function saveSettings() {
  const data = {
    userName: settingUserName.value.trim(),
    agentName: settingAgentName.value.trim(),
    persona: settingPersona.value.trim(),
  }
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(data))
  localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(knowledgeBase))
  
  // Save persona name and user name separately for easy access
  localStorage.setItem("persona_name", settingAgentName.value.trim() || CONFIG.PERSONA.DEFAULT_NAME)
  localStorage.setItem("user_name", settingUserName.value.trim() || CONFIG.PERSONA.DEFAULT_USER_NAME)

  // Push the composed instruction into the live config + the legacy textarea
  const composed = buildSystemInstruction()
  CONFIG.SYSTEM_INSTRUCTION.TEXT = composed
  systemInstructionInput.value = composed
  localStorage.setItem("gemini_system_instruction", composed)

  // Briefly flash the save button green
  settingsSave.classList.add("saved")
  settingsSave.textContent = "Saved"
  setTimeout(() => {
    settingsSave.classList.remove("saved")
    settingsSave.textContent = "Save"
  }, 1400)

  // If we're connected, reconnect to apply the new instruction
  if (isConnected) {
    logMessage("Applying new persona — reconnecting...", "system")
    await disconnectFromWebsocket()
    await connectToWebsocket()
  }
}

function openSettings() {
  settingsPanel.classList.add("open")
  settingsPanel.setAttribute("aria-hidden", "false")
}

function closeSettings() {
  settingsPanel.classList.remove("open")
  settingsPanel.setAttribute("aria-hidden", "true")
}

settingsClose?.addEventListener("click", closeSettings)
settingsSave?.addEventListener("click", saveSettings)

personaPresets.forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.getAttribute("data-persona")
    const preset = PERSONA_PRESETS[key]
    if (preset) {
      settingPersona.value = preset
      personaPresets.forEach((b) => b.classList.remove("active"))
      btn.classList.add("active")
    }
  })
})

// === Knowledge base upload ===
function renderKbList() {
  if (!kbList) return
  kbList.innerHTML = ""
  if (knowledgeBase.length === 0) {
    const empty = document.createElement("div")
    empty.className = "kb-empty"
    empty.textContent = "No files uploaded yet."
    kbList.appendChild(empty)
    return
  }
  knowledgeBase.forEach((file, idx) => {
    const item = document.createElement("div")
    item.className = "kb-item"
    item.innerHTML = `
      <span class="kb-item-icon"><i class="ph-fill ph-file-text"></i></span>
      <div class="kb-item-info">
        <span class="kb-item-name">${file.name}</span>
        <span class="kb-item-meta">${Math.round(file.size / 1024)} KB${file.text ? " · indexed" : ""}</span>
      </div>
      <button class="kb-item-remove" aria-label="Remove ${file.name}"><i class="ph ph-x"></i></button>
    `
    item.querySelector(".kb-item-remove").addEventListener("click", () => {
      knowledgeBase.splice(idx, 1)
      localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(knowledgeBase))
      renderKbList()
    })
    kbList.appendChild(item)
  })
}

const KB_MAX_BYTES = 10 * 1024 * 1024
const KB_TEXT_TYPES = /^(text\/|application\/json$|application\/x-yaml$)/

async function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

async function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || "")
      const comma = result.indexOf(",")
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

kbUploadBtn?.addEventListener("click", () => kbUploadInput?.click())
kbUploadInput?.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || [])
  for (const file of files) {
    if (file.size > KB_MAX_BYTES) {
      logMessage(`"${file.name}" exceeds 10MB limit and was skipped.`, "system")
      continue
    }
    const isText = KB_TEXT_TYPES.test(file.type) || /\.(txt|md|json|csv|yaml|yml)$/i.test(file.name)
    try {
      const entry = {
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        base64: await readFileAsBase64(file),
      }
      // For text-based formats, also extract content so it can be inlined
      // into the system instruction as actual referenceable knowledge.
      if (isText) entry.text = await readFileAsText(file)
      knowledgeBase.push(entry)
    } catch (err) {
      Logger.error("KB upload failed:", err)
    }
  }
  localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(knowledgeBase))
  renderKbList()
  e.target.value = ""
})

// Load on startup and rebuild instruction so persona is active even before
// the user opens settings on a returning session.
loadSettings()
{
  const composed = buildSystemInstruction()
  if (composed) {
    CONFIG.SYSTEM_INSTRUCTION.TEXT = composed
    systemInstructionInput.value = composed
  }
}

/**
 * Event listeners for sending messages.
 */
sendButton.addEventListener("click", async () => {
  await handleSendMessage()
})
messageInput.addEventListener("keypress", async (event) => {
  if (event.key === "Enter") {
    await handleSendMessage()
  }
})

client.on("toolcallstart", (toolCall) => {
  Logger.info("Tool call started", toolCall)
  startProcessFeedback(toolCall)
})

client.on("toolcallcomplete", ({ response, elapsedMs }) => {
  Logger.info("Tool call completed", { response, elapsedMs })
  const failed = response?.functionResponses?.some((item) => item?.response?.success === false || item?.response?.error)
  setTaskStageResult(response, { error: failed ? new Error("Tool response contained an error") : null })
  stopProcessFeedback({ error: failed ? new Error("Tool response contained an error") : null })
  const labels = response?.functionResponses?.map((item) => humanizeToolName(item?.name)).join(", ")
  const completionCue = failed
    ? `Boss, that task finished but something needs attention. I put the details on screen.`
    : `Done boss, ${labels || "the task"} is ready on screen now.`
  sendLiveTaskNarrationCue(completionCue, { final: true })
  saveTaskToHistory({ tool: labels || "Function tool", label: labels || "Function tool", status: failed ? "completed with error" : "completed" })
})

client.on("toolcallerror", ({ error, response }) => {
  Logger.error("Tool call error", error)
  setTaskStageResult(response, { error })
  stopProcessFeedback({ error })
  sendLiveTaskNarrationCue("Boss, that task hit a problem. I put the error on screen so you can see what happened.", { final: true })
  saveTaskToHistory({ tool: "Function tool", label: "Function tool", status: "error" })
})

client.on("toolcallcancellation", () => {
  Logger.info("Tool call cancelled")
  stopProcessFeedback({ error: new Error("Tool call cancelled") })
  showTaskStage({
    title: "Task paused",
    subtitle: "The active function call was cancelled because the conversation changed.",
    state: "error",
    bodyHTML: `<article class="task-result-card error"><div class="task-result-lines"><div>The previous tool call was cancelled.</div></div></article>`,
  })
})

/**
 * On turn completion, save the conversation turn (user and assistant messages) to Mem0.
 */
client.on("turncomplete", async () => {
  stopProcessFeedback()
  logMessage("Turn complete", "system")
  
  // Finalize the current streaming message
  if (currentStreamingMessage) {
    finalizeStreamingMessage(currentStreamingMessage)
    currentStreamingMessage = null
  }

  // Finalize user transcript bubble for this turn
  if (currentUserTranscript) {
    finalizeStreamingMessage(currentUserTranscript)
    if (userTranscriptText && !lastUserMessage) {
      lastUserMessage = userTranscriptText
    }
    currentUserTranscript = null
  }
  // Prefer the spoken AI transcript over the raw modelTurn text for memory,
  // so saved memories match what the user actually heard.
  if (outputTranscriptText) {
    lastAssistantMessage = outputTranscriptText
  }
  userTranscriptText = ""
  outputTranscriptText = ""

  // User messages are already rendered immediately when sent.
  if (lastUserMessage && lastAssistantMessage) {
    // Save to localStorage (edge storage)
    saveConversationToHistory(lastUserMessage, lastAssistantMessage)
    
    if (CONFIG.PERFORMANCE?.ENABLE_MEMORY === true) {
      const userMessageToSave = lastUserMessage
      const assistantMessageToSave = lastAssistantMessage
      addMemory("default", [
        { role: "user", content: userMessageToSave },
        { role: "assistant", content: assistantMessageToSave },
      ]).catch((error) => Logger.error("Error saving conversation to memory:", error))
    }
    lastUserMessage = ""
    lastAssistantMessage = ""
  }
})

/**
 * Accumulates assistant reply text and displays it in conversation.
 */
client.on("content", (data) => {
  if (data.modelTurn) {
    if (data.modelTurn.parts.some((part) => part.functionCall)) {
      isUsingTool = true
      Logger.info("Model is using a tool")
    } else if (data.modelTurn.parts.some((part) => part.functionResponse)) {
      isUsingTool = false
      Logger.info("Tool usage completed")
    }
    const rawText = data.modelTurn.parts.map((part) => part.text).join("")
    const cleanedText = cleanAIResponse(rawText)
    if (cleanedText) {
      // Keep the full structured text in the system log + memory pipeline,
      // but DO NOT render it into the chat bubble — the chat shows only what
      // the AI actually speaks aloud (driven by outputAudioTranscription).
      logMessage(cleanedText, "ai")
      lastAssistantMessage = cleanedText
    }
  }
})

// === Live transcription rendering ===
// User mic transcript -> a streaming user bubble.
// AI output transcript -> appended into the current AI streaming bubble (used as
// captions when responseModalities is "audio" only).
let currentUserTranscript = null
let userTranscriptText = ""
let outputTranscriptText = ""

client.on("inputtranscription", (payload) => {
  const delta = payload?.text || ""
  if (!delta) return
  userTranscriptText += delta
  if (!currentUserTranscript) {
    currentUserTranscript = addStreamingMessage("", "user")
  }
  updateStreamingMessage(currentUserTranscript, userTranscriptText)
})

client.on("outputtranscription", (payload) => {
  const delta = payload?.text || ""
  if (!delta) return
  outputTranscriptText += delta
  // The AI bubble shows ONLY what the model actually says out loud —
  // structured/wrapped text from modelTurn is intentionally ignored here.
  if (!currentStreamingMessage) {
    currentStreamingMessage = addStreamingMessage("")
  }
  updateStreamingMessage(currentStreamingMessage, outputTranscriptText)
})

client.on("open", () => {
  logMessage("WebSocket connection opened", "system")
})
client.on("log", (log) => {
  logMessage(`${log.type}: ${JSON.stringify(log.message)}`, "system")
})
client.on("close", (event) => {
  logMessage(`WebSocket connection closed (code ${event.code})`, "system")
})
client.on("audio", async (data) => {
  try {
    const streamer = await ensureAudioInitialized()
    streamer.addPCM16(new Uint8Array(data))
    // analyser-driven loop will animate the bars from the actual playback signal
  } catch (error) {
    logMessage(`Error processing audio: ${error.message}`, "system")
  }
})
client.on("interrupted", async () => {
  stopProcessFeedback()
  Logger.info("Model interrupted")
  logMessage("Model interrupted — audio faded, listening continues", "system")

  await smoothBreakAndListen()

  if (currentUserTranscript) {
    finalizeStreamingMessage(currentUserTranscript)
    currentUserTranscript = null
  }
  userTranscriptText = ""
  outputTranscriptText = ""
})
client.on("setupcomplete", () => {
  logMessage("Setup complete", "system")
})
client.on("error", (error) => {
  if (error instanceof ApplicationError) {
    Logger.error(`Application error: ${error.message}`, error)
  } else {
    Logger.error("Unexpected error", error)
  }
  logMessage(`Error: ${error.message}`, "system")
})
client.on("message", (message) => {
  if (message.error) {
    Logger.error("Server error:", message.error)
    logMessage(`Server error: ${message.error}`, "system")
  }
})

micButton.addEventListener("click", handleMicToggle)
connectButton.addEventListener("click", () => {
  if (isConnected) {
    disconnectFromWebsocket()
  } else {
    connectToWebsocket()
  }
})
messageInput.disabled = true
sendButton.disabled = true
micButton.disabled = true
setConnectButtonLabel("Connect", false)

/**
 * Handles the video toggle. Starts or stops video streaming.
 */
async function handleVideoToggle() {
  Logger.info("Video toggle clicked, current state:", { isVideoActive, isConnected })
  if (!isVideoActive) {
    try {
      Logger.info("Attempting to start video")
      if (isScreenSharing) stopScreenSharing()
      if (!videoManager) {
        videoManager = new VideoManager()
      }
      await videoManager.start((frameData) => {
        if (isConnected) {
          client.sendRealtimeInput([frameData])
        }
      })
      isVideoActive = true
      cameraIcon.className = "ph-fill ph-video-camera"
      cameraButton.classList.add("active-cam")
      screenButton.classList.remove("active-screen")
      setMediaLayerState("camera")
      pipWindow.style.display = "none"
      // Show flip camera button
      flipCameraButton.classList.remove("hidden")
      Logger.info("Camera started successfully")
      logMessage("Camera started", "system")
    } catch (error) {
      Logger.error("Camera error:", error)
      logMessage(`Error: ${error.message}`, "system")
      isVideoActive = false
      videoManager = null
      cameraIcon.className = "ph ph-video-camera"
      cameraButton.classList.remove("active-cam")
      setMediaLayerState(null)
    }
  } else {
    Logger.info("Stopping video")
    stopVideo()
  }
}

/**
 * Stops the video streaming.
 */
function stopVideo() {
  if (videoManager) {
    videoManager.stop()
    videoManager = null
  }
  isVideoActive = false
  cameraIcon.className = "ph ph-video-camera"
  cameraButton.classList.remove("active-cam")
  setMediaLayerState(isScreenSharing ? "screen" : null)
  // Hide flip camera button
  flipCameraButton.classList.add("hidden")
  logMessage("Camera stopped", "system")
}

/**
 * Handles flipping between front and back cameras.
 */
async function handleCameraFlip() {
  if (!videoManager || !isVideoActive) {
    Logger.warn("Cannot flip camera: video not active")
    return
  }

  try {
    Logger.info("Flipping camera")
    await videoManager.flipCamera()
    logMessage("Camera flipped", "system")
  } catch (error) {
    Logger.error("Camera flip error:", error)
    logMessage(`Error flipping camera: ${error.message}`, "system")
  }
}

cameraButton.addEventListener("click", handleVideoToggle)
flipCameraButton.addEventListener("click", handleCameraFlip)
stopVideoButton.addEventListener("click", stopVideo)
cameraButton.disabled = true

/**
 * Handles the screen share toggle. Starts or stops screen sharing.
 */
async function handleScreenShare() {
  if (!isScreenSharing) {
    try {
      if (isVideoActive) stopVideo()
      screenContainer.style.display = "block"
      screenRecorder = new ScreenRecorder()
      await screenRecorder.start(screenPreview, (frameData) => {
        if (isConnected) {
          client.sendRealtimeInput([
            {
              mimeType: "image/jpeg",
              data: frameData,
            },
          ])
        }
      })
      isScreenSharing = true
      screenIcon.className = "ph-fill ph-screencast"
      screenButton.classList.add("active-screen")
      cameraButton.classList.remove("active-cam")
      cameraIcon.className = "ph ph-video-camera"
      setMediaLayerState("screen")
      Logger.info("Screen sharing started")
      logMessage("Screen sharing started", "system")
    } catch (error) {
      Logger.error("Screen sharing error:", error)
      logMessage(`Error: ${error.message}`, "system")
      isScreenSharing = false
      screenIcon.className = "ph ph-screencast"
      screenButton.classList.remove("active-screen")
      setMediaLayerState(null)
      screenContainer.style.display = "none"
    }
  } else {
    stopScreenSharing()
  }
}

/**
 * Stops the screen sharing.
 */
function stopScreenSharing() {
  if (screenRecorder) {
    screenRecorder.stop()
    screenRecorder = null
  }
  isScreenSharing = false
  screenIcon.className = "ph ph-screencast"
  screenButton.classList.remove("active-screen")
  setMediaLayerState(isVideoActive ? "camera" : null)
  screenContainer.style.display = "none"
  logMessage("Screen sharing stopped", "system")
}

screenButton.addEventListener("click", handleScreenShare)
screenButton.disabled = true


// ============================================================
// === Authentication (Firebase) ==============================
// ============================================================
const authScreen = document.getElementById("auth-screen")
const authForm = document.getElementById("auth-form")
const authNameInput = document.getElementById("auth-name")
const authEmailInput = document.getElementById("auth-email")
const authPasswordInput = document.getElementById("auth-password")
const authSubmitBtn = document.getElementById("auth-submit")
const authSubmitText = authSubmitBtn?.querySelector(".auth-submit-text")
const authGoogleBtn = document.getElementById("auth-google")
const authGoogleText = authGoogleBtn?.querySelector(".auth-google-text")
const authToggleBtn = document.getElementById("auth-toggle-mode")
const authForgotBtn = document.getElementById("auth-forgot")
const authErrorEl = document.getElementById("auth-error")
const authSubtitle = document.getElementById("auth-subtitle")

let authMode = "signin" // or "signup"
let currentUser = null

const GOOGLE_PERMISSION_LABELS = {
  gmail: "Gmail",
  calendar: "Calendar",
  tasks: "Tasks",
  drive: "Drive",
  sheets: "Sheets",
  slides: "Slides",
}

function getSelectedGoogleServices() {
  const boxes = Array.from(document.querySelectorAll(".auth-permission-check"))
  const selected = boxes.filter((box) => box.checked).map((box) => box.value)
  return selected.length ? selected : Object.keys(GOOGLE_PERMISSION_LABELS)
}

function getSelectedGoogleServicesLabel() {
  return getSelectedGoogleServices().map((key) => GOOGLE_PERMISSION_LABELS[key] || key).join(", ")
}

function setAuthMode(mode) {
  authMode = mode
  if (mode === "signup") {
    authScreen.classList.add("signup-mode")
    authSubtitle.textContent = "Create your account"
    authSubmitText.textContent = "Sign up"
    authToggleBtn.innerHTML = `Already have an account? <strong>Sign in</strong>`
    authPasswordInput.setAttribute("autocomplete", "new-password")
  } else {
    authScreen.classList.remove("signup-mode")
    authSubtitle.textContent = "Sign in to start automating"
    authSubmitText.textContent = "Sign in"
    authToggleBtn.innerHTML = `Don't have an account? <strong>Sign up</strong>`
    authPasswordInput.setAttribute("autocomplete", "current-password")
  }
  setAuthError("")
}

function setAuthError(msg, success = false) {
  if (!authErrorEl) return
  authErrorEl.textContent = msg || ""
  authErrorEl.classList.toggle("success", !!success && !!msg)
}

function prettyAuthError(err) {
  const code = err?.code || ""
  const map = {
    "auth/invalid-email": "That email doesn't look right.",
    "auth/user-not-found": "No account found with that email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/email-already-in-use": "An account with that email already exists.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/popup-closed-by-user": "Sign-in cancelled.",
    "auth/network-request-failed": "Network error. Check your connection.",
  }
  return map[code] || err?.message || "Something went wrong. Try again."
}

async function reauthenticateGoogleServices() {
  const selectedServices = getSelectedGoogleServices()
  const selectedLabel = getSelectedGoogleServicesLabel()
  const previousGoogleText = authGoogleText?.textContent || "Authorize selected Google services"
  if (authGoogleBtn) authGoogleBtn.disabled = true
  if (authGoogleText) authGoogleText.textContent = "Authorizing selected services..."
  showTaskStage({
    title: "Authorizing Google",
    subtitle: `I’m requesting permission for ${selectedLabel}.`,
    state: "active",
    bodyHTML: `<div class="task-stage-loader"><span></span><span></span><span></span></div><div class="task-mini-grid"><div class="task-mini-card"><span>Google services</span><small>${escapeHTML(selectedLabel)}</small></div></div>`,
  })
  setAuthError?.("")
  try {
    const selectedProvider = createGoogleProviderForScopes(selectedServices)
    const cred = await signInWithPopup(auth, selectedProvider)
    const googleCredential = GoogleAuthProvider.credentialFromResult(cred)
    const token = googleCredential?.accessToken
    if (token && client?.setGoogleAccessToken) {
      client.setGoogleAccessToken(token)
    }
    const userRef = ref(db, `users/${cred.user.uid}`)
    const snap = await get(userRef)
    const profilePayload = {
      email: cred.user.email,
      displayName: cred.user.displayName || "",
      photoURL: cred.user.photoURL || "",
      updatedAt: Date.now(),
    }
    if (!snap.exists()) {
      await set(userRef, { ...profilePayload, createdAt: Date.now() })
    } else {
      await update(userRef, profilePayload)
    }
    showTaskStage({
      title: "Google authorized",
      subtitle: token ? `Selected Google tools are ready: ${selectedLabel}.` : "Sign-in completed, but Google did not return a tool access token.",
      state: token ? "done" : "error",
      bodyHTML: `<article class="task-result-card ${token ? "ok" : "error"}"><div class="task-result-head"><div><div class="task-result-tool">Google services</div><div class="task-result-meta">${token ? `Ready for: ${escapeHTML(selectedLabel)}.` : "Reconnect again and make sure Google permissions are accepted."}</div></div><span class="task-result-badge">${token ? "Ready" : "Check"}</span></div></article>`,
    })
  } catch (err) {
    const message = prettyAuthError(err)
    setAuthError?.(message)
    showTaskStage({
      title: "Google re-authentication failed",
      subtitle: message,
      state: "error",
      bodyHTML: `<article class="task-result-card error"><div class="task-result-lines"><div>${escapeHTML(message)}</div></div></article>`,
    })
  } finally {
    if (authGoogleBtn) authGoogleBtn.disabled = false
    if (authGoogleText) authGoogleText.textContent = previousGoogleText
  }
}

authToggleBtn?.addEventListener("click", () => {
  setAuthMode(authMode === "signin" ? "signup" : "signin")
})

authForm?.addEventListener("submit", async (e) => {
  e.preventDefault()
  const email = authEmailInput.value.trim()
  const password = authPasswordInput.value
  if (!email || !password) {
    setAuthError("Please enter your email and password.")
    return
  }
  authSubmitBtn.disabled = true
  setAuthError("")
  try {
    if (authMode === "signup") {
      const name = authNameInput.value.trim()
      const cred = await createUserWithEmailAndPassword(auth, email, password)
      if (name) await updateProfile(cred.user, { displayName: name })
      // Seed profile in DB
      await set(ref(db, `users/${cred.user.uid}`), {
        email: cred.user.email,
        displayName: name || "",
        createdAt: Date.now(),
      })
    } else {
      await signInWithEmailAndPassword(auth, email, password)
    }
  } catch (err) {
    setAuthError(prettyAuthError(err))
  } finally {
    authSubmitBtn.disabled = false
  }
})

authGoogleBtn?.addEventListener("click", async () => {
  await reauthenticateGoogleServices()
})

authForgotBtn?.addEventListener("click", async () => {
  const email = authEmailInput.value.trim()
  if (!email) {
    setAuthError("Enter your email above first.")
    return
  }
  try {
    await sendPasswordResetEmail(auth, email)
    setAuthError("Reset link sent. Check your inbox.", true)
  } catch (err) {
    setAuthError(prettyAuthError(err))
  }
})

// ============================================================
// === Profile Page ===========================================
// ============================================================
const profilePanel = document.getElementById("profile-panel")
const profileClose = document.getElementById("profile-close")
const profileSave = document.getElementById("profile-save")
const profileAvatar = document.getElementById("profile-avatar")
const profileAvatarEdit = document.getElementById("profile-avatar-edit")
const profileAvatarInput = document.getElementById("profile-avatar-input")
const profileDisplayNameLabel = document.getElementById("profile-display-name")
const profileEmailDisplay = document.getElementById("profile-email-display")
const profileNameInput = document.getElementById("profile-name")
const profileEmailInput = document.getElementById("profile-email")
const profileBirthdayInput = document.getElementById("profile-birthday")
const profileBioInput = document.getElementById("profile-bio")
const profileInterestInput = document.getElementById("profile-interest-input")
const profileInterestsContainer = document.getElementById("profile-interests")

let profileData = {
  displayName: "",
  email: "",
  birthday: "",
  bio: "",
  interests: [],
  photoURL: "",
}

const FALLBACK_AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 96'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' x2='1' y1='0' y2='1'%3E%3Cstop offset='0' stop-color='%236366F1'/%3E%3Cstop offset='1' stop-color='%238B5CF6'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='96' height='96' fill='url(%23g)'/%3E%3Ccircle cx='48' cy='38' r='16' fill='white' fill-opacity='0.85'/%3E%3Cpath d='M16 88 c0 -20 14 -32 32 -32 s32 12 32 32' fill='white' fill-opacity='0.85'/%3E%3C/svg%3E"

function renderInterests() {
  if (!profileInterestsContainer) return
  profileInterestsContainer.innerHTML = ""
  profileData.interests.forEach((interest, idx) => {
    const chip = document.createElement("span")
    chip.className = "interest-chip"
    chip.innerHTML = `${interest}<button aria-label="Remove ${interest}"><i class="ph ph-x"></i></button>`
    chip.querySelector("button").addEventListener("click", () => {
      profileData.interests.splice(idx, 1)
      renderInterests()
    })
    profileInterestsContainer.appendChild(chip)
  })
}

function fillProfileUI() {
  profileNameInput.value = profileData.displayName || ""
  profileEmailInput.value = profileData.email || ""
  profileBirthdayInput.value = profileData.birthday || ""
  profileBioInput.value = profileData.bio || ""
  profileAvatar.src = profileData.photoURL || FALLBACK_AVATAR
  profileDisplayNameLabel.textContent = profileData.displayName || "—"
  profileEmailDisplay.textContent = profileData.email || ""
  renderInterests()
}

async function loadProfile(user) {
  if (!user) return
  profileData.email = user.email || ""
  profileData.displayName = user.displayName || ""
  profileData.photoURL = user.photoURL || ""
  try {
    const snap = await get(ref(db, `users/${user.uid}`))
    if (snap.exists()) {
      const v = snap.val() || {}
      profileData = {
        displayName: v.displayName || profileData.displayName,
        email: v.email || profileData.email,
        birthday: v.birthday || "",
        bio: v.bio || "",
        interests: Array.isArray(v.interests) ? v.interests : [],
        photoURL: v.photoURL || profileData.photoURL,
      }
    }
  } catch (err) {
    Logger.warn?.("Failed to load profile", err)
  }
  fillProfileUI()
}

async function saveProfile() {
  if (!currentUser) return
  profileData.displayName = profileNameInput.value.trim()
  profileData.birthday = profileBirthdayInput.value
  profileData.bio = profileBioInput.value.trim()
  try {
    await update(ref(db, `users/${currentUser.uid}`), {
      displayName: profileData.displayName,
      birthday: profileData.birthday,
      bio: profileData.bio,
      interests: profileData.interests,
      photoURL: profileData.photoURL,
      email: profileData.email,
      updatedAt: Date.now(),
    })
    if (profileData.displayName !== currentUser.displayName) {
      await updateProfile(currentUser, { displayName: profileData.displayName })
    }
    profileSave.classList.add("saved")
    profileSave.textContent = "Saved"
    setTimeout(() => {
      profileSave.classList.remove("saved")
      profileSave.textContent = "Save"
    }, 1400)
    fillProfileUI()
  } catch (err) {
    Logger.error("Profile save failed", err)
    logMessage(`Profile save failed: ${err.message}`, "system")
  }
}

function openProfile() {
  profilePanel.classList.add("open")
  profilePanel.setAttribute("aria-hidden", "false")
}
function closeProfile() {
  profilePanel.classList.remove("open")
  profilePanel.setAttribute("aria-hidden", "true")
}

profileClose?.addEventListener("click", closeProfile)
profileSave?.addEventListener("click", saveProfile)

// Header icon buttons
const profileOpenBtn = document.getElementById("profile-open-btn")
const settingsOpenBtn = document.getElementById("settings-open-btn")
profileOpenBtn?.addEventListener("click", openProfile)
settingsOpenBtn?.addEventListener("click", openSettings)

// Avatar upload — store as base64 (downscaled) in Firebase RTDB
profileAvatarEdit?.addEventListener("click", () => profileAvatarInput?.click())
profileAvatarInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  
  // Validate file type
  if (!file.type.startsWith('image/')) {
    logMessage('Please select an image file', 'system')
    return
  }
  
  // Validate file size (max 5MB)
  if (file.size > 5 * 1024 * 1024) {
    logMessage('Image must be less than 5MB', 'system')
    return
  }
  
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
    // Downscale to 256px square to keep DB payload small
    const img = new Image()
    img.src = dataUrl
    await new Promise((res) => { img.onload = res })
    const size = 256
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext("2d")
    const scale = Math.max(size / img.width, size / img.height)
    const w = img.width * scale
    const h = img.height * scale
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
    profileData.photoURL = canvas.toDataURL("image/jpeg", 0.85)
    profileAvatar.src = profileData.photoURL
    logMessage('Avatar updated - click Save to save to Firebase RTDB', 'system')
  } catch (err) {
    Logger.error("Avatar processing failed", err)
    logMessage('Failed to process avatar image', 'system')
  }
  e.target.value = ""
})

// Add interests on Enter
profileInterestInput?.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return
  e.preventDefault()
  const value = profileInterestInput.value.trim()
  if (!value) return
  if (!profileData.interests.includes(value)) {
    profileData.interests.push(value)
    renderInterests()
  }
  profileInterestInput.value = ""
})

const profileLogoutBtn = document.getElementById("profile-logout-btn")
profileLogoutBtn?.addEventListener("click", async () => {
  try {
    await signOut(auth)
  } catch (err) {
    Logger.error("Logout failed", err)
  }
})

// ============================================================
// === PWA Install Banner =====================================
// ============================================================
let deferredPrompt = null
const pwaInstallBanner = document.getElementById('pwa-install-banner')
const pwaInstallDismiss = document.getElementById('pwa-install-dismiss')
const pwaInstallConfirm = document.getElementById('pwa-install-confirm')

// Check if user has already dismissed or installed
const pwaInstallDismissed = localStorage.getItem('pwa_install_dismissed')
const pwaInstalled = localStorage.getItem('pwa_installed')

// Register service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(registration => {
        Logger.info('Service Worker registered:', registration)
      })
      .catch(error => {
        Logger.error('Service Worker registration failed:', error)
      })
  })
}

// Listen for beforeinstallprompt event
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferredPrompt = e
  
  // Show banner if not dismissed and not installed
  if (!pwaInstallDismissed && !pwaInstalled && pwaInstallBanner) {
    pwaInstallBanner.classList.remove('hidden')
  }
})

// Handle install button click
pwaInstallConfirm?.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    deferredPrompt = null
    
    if (outcome === 'accepted') {
      localStorage.setItem('pwa_installed', 'true')
      Logger.info('PWA installed')
    }
  }
  
  if (pwaInstallBanner) {
    pwaInstallBanner.classList.add('hidden')
  }
})

// Handle dismiss button click
pwaInstallDismiss?.addEventListener('click', () => {
  localStorage.setItem('pwa_install_dismissed', 'true')
  if (pwaInstallBanner) {
    pwaInstallBanner.classList.add('hidden')
  }
})

// Listen for app installed event
window.addEventListener('appinstalled', () => {
  localStorage.setItem('pwa_installed', 'true')
  if (pwaInstallBanner) {
    pwaInstallBanner.classList.add('hidden')
  }
  Logger.info('PWA app installed')
})

// ============================================================
// === Auth state lifecycle ===================================
// ============================================================
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user
    authScreen.classList.add("hidden-screen")
    authScreen.setAttribute("aria-hidden", "true")
    await loadProfile(user)
    
    // Load persona names from localStorage or use defaults
    const savedPersonaName = localStorage.getItem("persona_name") || CONFIG.PERSONA.DEFAULT_NAME
    const savedUserName = localStorage.getItem("user_name") || CONFIG.PERSONA.DEFAULT_USER_NAME
    
    // Inject the user's name into the system instruction so the agent uses it
    if (profileData.displayName && !settingUserName.value) {
      settingUserName.value = profileData.displayName
      const composed = buildSystemInstruction()
      CONFIG.SYSTEM_INSTRUCTION.TEXT = composed
      systemInstructionInput.value = composed
    }
    
    // Display opening message based on conversation history
    const openingMessage = generateOpeningMessageFromHistory()
    addConversationMessage(openingMessage, "ai")
  } else {
    currentUser = null
    closeProfile()
    closeSettings()
    authScreen.classList.remove("hidden-screen")
    authScreen.setAttribute("aria-hidden", "false")
    setAuthMode("signin")
    // Clean up websocket if any
    if (isConnected) await disconnectFromWebsocket()
  }
})
